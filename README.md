# VS Cafe customer app

A responsive React storefront and cafe operations interface. Cafe identity and menu data come from the backend; customer order status and ready-time estimates are backend-owned and are refreshed over SignalR with a 30-second API polling fallback.

## Run locally

Requirements: Node.js 20 or newer and npm.

```powershell
cd "C:\VS-Cafe\vs-cafe-frontend"
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set `VITE_API_BASE_URL` in `.env.local` to the backend API origin plus `/api/v1`. The backend development origin is environment-specific; no host or port is assumed. Keep provider secrets, signing keys, and private credentials on the server; no payment secret belongs in this frontend.

| Variable | Purpose | Example |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Versioned REST API base URL | Set to the configured backend origin plus `/api/v1` |
| `VITE_DEFAULT_CAFE_SLUG` | Cafe slug for the landing page, unless a cafe QR route supplies it | Set the configured cafe slug |

Cafe name, description, promotional text, logo, cover image, menu, pricing, availability, and order data are loaded from the backend. No sample cafe, menu, image, price, or order data is bundled with the frontend. Missing data is shown as an empty/loading/error state rather than a local substitute.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Cafe landing page and featured menu |
| `/menu` | Live menu, category filters, and cart |
| `/order/:cafeSlug?table=:tableCode` | QR/table ordering; the table code is verified by the backend and preserved through checkout |
| `/checkout` | Guest details, order creation, and counter/Razorpay/Stripe choice |
| `/track/:orderId` | Customer order status, server ETA, and live updates |
| `/track` | Enter an order reference to open tracking |
| `/staff/login` | Backend-backed staff sign-in; routes Manager and Super Admin sessions to their workspaces |
| `/staff/signup` | Staff application with name, email, mobile, password confirmation, and selected cafe; approval required |
| `/manager` | Manager order queue/status/ETA and SQL-backed cafe table QR creation/printing |
| `/admin` | Super Admin cafe configuration, staff application approval, menu catalog, and table QR management |

The order guide loads published cafe FAQ answers from the backend. It is not a generative AI chatbot and does not invent cafe or order information.

## Backend contract (v1)

The frontend is wired to the backend contract below. API paths are relative to `/api/v1`; timestamps are UTC ISO-8601.

### Public cafe and ordering

- `GET /public/cafes/{cafeSlug}` → `{ id, cafeId, slug, name, currency, timeZone, description?, logoUrl?, coverImageUrl?, promotionalText? }`. Cafe-specific branding and imagery are SQL-backed and may be absent.
- `GET /public/cafes` → active-only `CafeSummary[]`; the frontend selects the only active cafe automatically or asks the customer to choose when multiple cafes are active. An empty response shows a setup state rather than a sample cafe.
- `GET /public/cafes/{cafeSlug}/menu` → `{ categories: [{ id, name, items: [{ id, name, description, price, imageUrl, isAvailable }] }] }`
- `GET /public/cafes/{cafeSlug}/tables` → active-only `{ code, number }[]`; shows which dine-in tables are currently available.
- `GET /public/cafes/{cafeSlug}/tables/{tableCode}` → `{ cafeId, cafeSlug, tableCode, tableNumber }`; scanned table codes are checked against the selected cafe before being added to an order.
- `GET /public/cafes/{cafeSlug}/help` → `{ cafeName, answers: [{ question, answer }] }`; the order guide uses only answers published for that cafe.
- `POST /cafes/{cafeSlug}/orders` (guest order; bearer optional), body `{ tableCode?, customerName, customerPhone?, items: [{ menuItemId, quantity }], notes? }` → order DTO. `tableCode` is optional: omit it for take-away orders (`tableId` is null, `tableNumber` is 0); when provided, it must match an active table of the cafe. For guest orders, the response additionally includes `{ guestAccessToken, guestTokenExpiresAt }`.
- `GET /orders/{orderId}` → order DTO, authorized by the backend for the owner/customer; guest tracking sends the order-scoped guest bearer token.
- `GET /me/orders` (bearer required) → signed-in customer's orders (not currently used by this UI)

The order DTO is `{ id, orderNumber, cafeId, tableNumber, status, subtotal, total, customerName, customerPhone, notes, estimatedReadyAt, createdAt, items: [{ menuItemId, name, quantity, unitPrice, lineTotal }] }`. The Manager queue displays the customer name, optional phone number, and order note from this DTO. Guest orders additionally return a guest JWT and its UTC expiry; claims are `sub=guest:{orderId}`, `role=Guest`, `cafeId`, and `orderId`. The backend defaults its lifetime to seven days and may configure it. The frontend stores this scoped token in the current browser session and sends it to order GET, payment-session POST, and SignalR. `estimatedReadyAt` may be `null`; the UI displays that no estimate has been provided instead of inventing a duration. Status values are `PendingPayment`, `Placed`, `Preparing`, `Ready`, `Completed`, `Cancelled`, and `PaymentFailed`.

### Payments

- `POST /orders/{orderId}/payments` (bearer required), body `{ provider: "Razorpay" | "Stripe" }`
- Response `{ provider, checkoutUrl?, sessionId, publicKey?, amount, currency }`; `amount` is an integer in the currency's smallest unit (for example, INR 100.00 is 10000 paise).

The backend creates the payment session. Stripe uses its HTTPS `checkoutUrl`; Razorpay opens its checkout SDK with the returned `publicKey`, `sessionId` as the Razorpay `order_id`, and the returned minor-unit amount/currency. Closing the Razorpay dialog leaves the order pending and lets the customer resume the same session. Payment confirmation is via provider-signed backend webhooks, not a browser callback. Never put Razorpay/Stripe secrets in frontend environment variables or source.

### Manager and platform configuration

- Staff sign-in: `POST /auth/login` body `{ email, password }` → `{ accessToken, expiresAt, role, cafeId?, displayName }`. The staff sign-in page stores the returned access token in session storage, clears it on sign-out, and uses the returned role/JWT role for navigation only. Server authorization remains mandatory.
- Manager (`role: Manager`, tenant claim `cafeId`): `GET /manager/orders?status={status}&date={YYYY-MM-DD}` → raw `OrderDto[]`; `PATCH /manager/orders/{orderId}/status` body `{ status, estimatedReadyAt? }` → updated order DTO. `GET /manager/tables` returns raw `CafeTableDto[]`; `POST /manager/tables` body `{ code, number }` creates one table.
- Super Admin (`role: SuperAdmin`): `GET /admin/cafes` → raw `CafeSummary[]`, each `{ cafeId, slug, name, currency, timeZone, isActive }`; `POST /admin/cafes` accepts `{ name, currency, timeZone }` and returns one `CafeSummary` (the server creates the ID and normalized slug); `GET /admin/cafes/{cafeId}/settings` returns the SQL-backed cafe settings including `isActive`; and `PUT /admin/cafes/{cafeId}/settings` accepts `{ name, currency, timeZone, isActive, description?, logoUrl?, coverImageUrl?, promotionalText? }`.
- Cafe table management: `GET /admin/cafes/{cafeId}/tables` returns the raw table array; `POST /admin/cafes/{cafeId}/tables` accepts `{ code, number }` and returns one table. `CafeTableDto` is `{ id, cafeId, code, number, isActive }`; inactive rows are included. `code` and integer `number` must each be unique per cafe, including inactive records. QR links are constructed from the frontend origin as `/order/{slug}?table={tableCode}` and generated from these API records; no local table samples are used.
- Customer registration: `POST /auth/register` accepts `{ email, displayName, password }` and returns the backend's login-token response shape. Customer/staff passwords must be at least 12 characters. Guest ordering remains available; customer registration is not currently exposed in this UI.
- Staff application: `POST /auth/staff-applications` accepts `{ cafeId, email, displayName, mobileNumber, password }` and returns an inactive Manager application. There is no role picker. Applications cannot sign in until a Super Admin approves and activates them. The first Super Admin is bootstrapped by the backend, never chosen through public signup.
- Super Admin staff management: `GET /admin/staff` and `GET /admin/staff/pending` return `StaffAccountDto[]` with `{ id, email, displayName, mobileNumber?, role, cafeId, isActive }`; `PATCH /admin/staff/{userId}` accepts `{ role, cafeId, isActive }`. The UI approves pending applications as Manager for a selected cafe and can activate/deactivate staff.
- Super Admin catalog management: `GET|POST /admin/cafes/{cafeId}/categories` use `{ name, sortOrder }` and return `{ id, name, sortOrder }`; `GET|POST /admin/cafes/{cafeId}/menu-items` use `{ categoryId, name, description, price, imageUrl, isAvailable }` and return the persisted menu item. Cafe-specific menu forms begin empty; customers see only data saved by an administrator.

The frontend checks the JWT's `role` claim to improve navigation only. It does not authorize requests or issue tokens. Every API endpoint must enforce authorization and cafe tenancy on the server.

### SignalR

- Hub URL: backend origin + `/hubs/orders` (outside the `/api/v1` REST prefix)
- Authenticate negotiation with bearer token. For browser WebSockets, the backend may receive `access_token` in the query string; restrict token extraction to this hub.
- Customer: invoke `JoinOrder(orderId)`. Manager: invoke `JoinCafe(cafeId)` after the backend validates the caller's cafe claim.
- Event: `OrderStatusChanged` payload `{ orderId, orderNumber, cafeId, tableNumber, status, estimatedReadyAt, updatedAt }`.

Customer tracking and the manager queue attempt SignalR and continue API polling every 30 seconds if realtime connection is unavailable. The UI does not claim that a disconnected stream is live.

Configure backend CORS for explicit frontend development/production origins, `Authorization` and `Content-Type`, and the required REST methods plus `OPTIONS`. Do not combine wildcard origins with credentials.

## Quality checks

```powershell
npm run build
```
