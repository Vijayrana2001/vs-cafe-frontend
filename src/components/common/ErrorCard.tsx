import { CircleHelp, RefreshCw } from "lucide-react";

export function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="error-card" role="alert"><CircleHelp size={20} /><span>{message}</span><button onClick={onRetry}><RefreshCw size={14} /> Try again</button></div>;
}
