import { ShieldCheck } from "lucide-react";
import { RoleGuard } from "../common/RoleGuard";
import { OrdersBoard } from "./OrdersBoard";

export function OrdersPage() {
  return (
    <RoleGuard role="Staff">
      <div className="dashboard-page section-wrap">
        <OrdersBoard eyebrow="Orders" title="The order" accent="board." subtitle="Latest orders appear first. Updates reach customers live." />
        <p className="dashboard-note"><ShieldCheck size={15} /> This tab is visible only to signed-in Managers and Super Admins. The API enforces the same roles.</p>
      </div>
    </RoleGuard>
  );
}
