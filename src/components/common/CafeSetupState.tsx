import { Link } from "react-router-dom";
import { ArrowRight, Coffee } from "lucide-react";


export function CafeSetupState() {
  return (
    <div className="empty-state section-wrap cafe-setup-state">
      <span className="empty-state-mark"><Coffee size={25} /></span>
      <div className="eyebrow"><span className="eyebrow-line" /> Cafe setup</div>
      <h1>No active <em>cafes yet.</em></h1>
      <p>A Super Admin needs to sign in and create or activate a cafe before its menu can be shown here.</p>
      <Link className="button button-dark" to="/staff/login">Super Admin sign in <ArrowRight size={15} /></Link>
    </div>
  );
}
