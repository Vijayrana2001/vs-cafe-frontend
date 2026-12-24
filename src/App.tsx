import { useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import { SiteProvider, useSite } from "./contexts/SiteContext";
import { CartProvider } from "./contexts/CartContext";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { Header } from "./components/layout/Header";
import { Footer } from "./components/layout/Footer";
import { HelpWidget } from "./components/layout/HelpWidget";
import { NotFoundPage } from "./components/common/NotFoundPage";
import { HomePage } from "./components/home/HomePage";
import { MenuPage } from "./components/menu/MenuPage";
import { CheckoutPage } from "./components/checkout/CheckoutPage";
import { OrderTrackingPage } from "./components/orders/OrderTrackingPage";
import { ManagerPage } from "./components/orders/ManagerPage";
import { OrdersPage } from "./components/orders/OrdersPage";
import { AdminPage } from "./components/admin/AdminPage";
import { StaffSignupPage } from "./components/staff/StaffSignupPage";
import { StaffLoginPage } from "./components/staff/StaffLoginPage";


export function App() {
  return (
    <SiteProvider>
      <CartProvider>
        <AppFrame />
      </CartProvider>
    </SiteProvider>
  );
}

export function AppFrame() {
  const { cafe } = useSite();
  useEffect(() => {
    document.title = cafe?.name ? `${cafe.name} — Cafe ordering` : "Cafe ordering";
  }, [cafe?.name]);
  return (
    <ErrorBoundary>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route path="/order/:cafeSlug" element={<MenuPage scanMode />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/track/:orderId?" element={<OrderTrackingPage />} />
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route path="/staff/signup" element={<StaffSignupPage />} />
          <Route path="/manager" element={<ManagerPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer cafe={cafe} />
      <HelpWidget />
    </ErrorBoundary>
  );
}

export default App;
