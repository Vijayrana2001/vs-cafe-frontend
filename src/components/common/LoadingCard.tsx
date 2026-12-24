import { LoaderCircle } from "lucide-react";

export function LoadingCard({ label }: { label: string }) {
  return <div className="loading-card"><LoaderCircle className="spin" size={22} /><span>{label}…</span></div>;
}
