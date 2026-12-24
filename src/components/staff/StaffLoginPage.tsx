import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { api } from "../../services/api";
import { setAccessToken, getAuthClaims } from "../../services/auth";


export function StaffLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const session = await api.login(email.trim(), password);
      if (!session.accessToken) {
        throw new Error("The sign-in response did not include an access token.");
      }
      if (session.role !== "Manager" && session.role !== "SuperAdmin") {
        throw new Error("This sign-in is for cafe staff and Super Admins only.");
      }
      setAccessToken(session.accessToken);
      const claims = getAuthClaims();
      if (claims?.role.toLowerCase() !== session.role.toLowerCase()) {
        setAccessToken(null);
        throw new Error("The access token role did not match the sign-in response. Please contact an administrator.");
      }
      setPassword("");
      navigate(session.role === "Manager" ? "/manager" : "/admin", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Check your details and try again.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="staff-login-page section-wrap">
      <form className="staff-login-card" onSubmit={submit}>
        <span className="empty-state-mark"><ShieldCheck size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Cafe team</div>
        <h1>Staff <em>sign in.</em></h1>
        <p>Use your cafe account to open the order queue or platform settings.</p>
        <label className="field-label">Email
          <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
        </label>
        <label className="field-label">Password
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-dark" disabled={working}>
          {working ? <><LoaderCircle className="spin" size={16} /> Signing in…</> : <>Sign in securely <ArrowRight size={15} /></>}
        </button>
        <Link className="text-link" to="/staff/signup">Need staff access? Apply here</Link>
        <Link className="text-link" to="/">Back to the cafe</Link>
        <small>Access is validated by the backend. This page only routes the signed-in role to its workspace.</small>
      </form>
    </div>
  );
}
