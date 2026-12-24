import { Link } from "react-router-dom";
import { ArrowRight, CircleHelp } from "lucide-react";

export function NotFoundPage() {
  return <div className="empty-state section-wrap"><span className="empty-state-mark"><CircleHelp size={25} /></span><div className="eyebrow"><span className="eyebrow-line" /> Not on the menu</div><h1>Page not <em>found.</em></h1><p>Let’s get you back to something good.</p><Link className="button button-dark" to="/">Back home <ArrowRight size={15} /></Link></div>;
}
