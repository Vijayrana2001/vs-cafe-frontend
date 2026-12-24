import { RoleGuard } from "../common/RoleGuard";
import { AdminDashboard } from "./AdminDashboard";

export function AdminPage() {
  return (
    <RoleGuard role="SuperAdmin">
      <AdminDashboard />
    </RoleGuard>
  );
}
