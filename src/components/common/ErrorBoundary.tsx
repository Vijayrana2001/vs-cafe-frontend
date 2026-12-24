import { Component, type ReactNode } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="empty-state access-state section-wrap">
          <span className="empty-state-mark"><ShieldCheck size={25} /></span>
          <div className="eyebrow"><span className="eyebrow-line" /> Something went wrong</div>
          <h1>Let’s <em>refresh.</em></h1>
          <p>This view hit an unexpected error. Your order data is safe.</p>
          <p className="guard-note">{this.state.error.message}</p>
          <button className="button button-dark" onClick={() => window.location.reload()}>Reload page <ArrowRight size={15} /></button>
        </div>
      );
    }
    return this.props.children;
  }
}
