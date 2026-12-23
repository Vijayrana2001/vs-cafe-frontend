export type OrderStatus =
  | "PendingPayment"
  | "Placed"
  | "Preparing"
  | "Ready"
  | "Completed"
  | "Cancelled"
  | "PaymentFailed";

export type PaymentProvider = "Razorpay" | "Stripe";
export type PaymentMethod = "Cash" | "Upi";

export interface UpiPaymentIntent {
  vpa: string;
  payeeName: string;
  upiUri: string;
  amount: number;
  currency: string;
  orderNumber: string;
}

export interface Cafe {
  id: string;
  cafeId: string;
  slug: string;
  name: string;
  currency: string;
  timeZone: string;
  description?: string | null;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  promotionalText?: string | null;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl?: string | null;
  isAvailable: boolean;
}

export interface AdminMenuItem extends MenuItem {
  categoryId: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  items: MenuItem[];
}

export interface MenuResponse {
  categories: MenuCategory[];
}

export interface PublicTable {
  code: string;
  number: number;
}

export interface CafeTableContext {
  cafeId: string;
  cafeSlug: string;
  tableCode: string;
  tableNumber: string | number;
}

export interface CafeTable {
  id: string;
  cafeId: string;
  code: string;
  number: number;
  isActive: boolean;
}

export interface StaffLoginResponse {
  accessToken: string;
  expiresAt: string;
  role: "Customer" | "Manager" | "SuperAdmin";
  cafeId?: string | null;
  displayName: string;
}

export interface CafeHelpResponse {
  cafeName: string;
  answers: { question: string; answer: string }[];
}

export interface OrderLine {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  cafeId: string;
  tableNumber?: string | number | null;
  status: OrderStatus;
  subtotal: number;
  total: number;
  customerName: string;
  customerPhone?: string | null;
  notes?: string | null;
  estimatedReadyAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  guestAccessToken?: string;
  guestTokenExpiresAt?: string;
  items: OrderLine[];
}

export interface CreateOrderRequest {
  tableCode?: string;
  customerName: string;
  customerPhone?: string;
  items: { menuItemId: string; quantity: number }[];
  notes?: string;
}

export interface PaymentSession {
  provider: PaymentProvider;
  checkoutUrl?: string | null;
  sessionId: string;
  publicKey?: string | null;
  amount: number;
  currency: string;
}

export interface OrderStatusChanged {
  orderId: string;
  orderNumber: string;
  cafeId: string;
  tableNumber?: string | number | null;
  status: OrderStatus;
  estimatedReadyAt?: string | null;
  updatedAt: string;
}

export interface CafeSettings {
  name: string;
  currency: string;
  timeZone: string;
  isActive: boolean;
  description?: string | null;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  promotionalText?: string | null;
}

export interface CafeSummary {
  cafeId: string;
  slug: string;
  name: string;
  currency: string;
  timeZone: string;
  isActive: boolean;
}

export interface StaffAccount {
  id: string;
  email: string;
  displayName: string;
  role: "Manager" | "SuperAdmin";
  cafeId: string | null;
  isActive: boolean;
  mobileNumber?: string | null;
}

export interface StaffApplicationResult {
  id: string;
  email: string;
  displayName: string;
  role: "Manager";
  cafeId: string;
  isActive: false;
  mobileNumber?: string | null;
}

export interface AuthClaims {
  subject: string;
  role: string;
  cafeId?: string;
}
