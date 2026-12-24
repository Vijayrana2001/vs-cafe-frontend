import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, LoaderCircle, ShieldCheck } from "lucide-react";
import { api } from "../../services/api";
import { useSite } from "../../contexts/SiteContext";
import { CafeSetupState } from "../common/CafeSetupState";
import { LoadingCard } from "../common/LoadingCard";
import { ErrorCard } from "../common/ErrorCard";


export function StaffSignupPage() {
  const { cafes, discoveryLoading, discoveryError } = useSite();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [cafeId, setCafeId] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!cafeId && cafes.length === 1) setCafeId(cafes[0].cafeId);
  }, [cafeId, cafes]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (!cafeId) {
      setError("Select the cafe you are applying to join.");
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const application = await api.submitStaffApplication({
        cafeId,
        email: email.trim(),
        displayName: displayName.trim(),
        mobileNumber: mobileNumber.trim(),
        password,
      });
      if (application.role !== "Manager" || application.isActive || application.cafeId !== cafeId) {
        throw new Error("The server did not confirm a pending Manager application for the selected cafe.");
      }
      setPassword("");
      setConfirmPassword("");
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit the staff application.");
    } finally {
      setWorking(false);
    }
  }

  if (discoveryLoading) {
    return <div className="section-wrap discovery-state"><LoadingCard label="Loading active cafes" /></div>;
  }
  if (discoveryError) {
    return <div className="section-wrap discovery-state"><ErrorCard message={discoveryError} onRetry={() => window.location.reload()} /></div>;
  }
  if (!cafes.length) return <CafeSetupState />;

  if (submitted) {
    return (
      <div className="empty-state section-wrap cafe-setup-state">
        <span className="empty-state-mark"><CheckCircle2 size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Application received</div>
        <h1>Thanks for <em>applying.</em></h1>
        <p>Your staff application is pending Super Admin approval. It will not be able to sign in until approved.</p>
        <Link className="button button-dark" to="/staff/login">Staff sign in <ArrowRight size={15} /></Link>
      </div>
    );
  }

  return (
    <div className="staff-login-page section-wrap">
      <form className="staff-login-card staff-signup-card" onSubmit={submit}>
        <span className="empty-state-mark"><ShieldCheck size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Staff access request</div>
        <h1>Apply to <em>join.</em></h1>
        <p>Applications are reviewed by a Super Admin. Cafe access is assigned only after approval.</p>
        <label className="field-label">Full Name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={120} autoComplete="name" /></label>
        <label className="field-label">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} autoComplete="email" /></label>
        <label className="field-label">Mobile Number<input type="tel" value={mobileNumber} onChange={(event) => setMobileNumber(event.target.value)} required maxLength={32} autoComplete="tel" /></label>
        <label className="field-label">Cafe to join
          <select value={cafeId} onChange={(event) => setCafeId(event.target.value)} required>
            <option value="">Select cafe</option>
            {cafes.map((cafe) => <option value={cafe.cafeId} key={cafe.cafeId}>{cafe.name}</option>)}
          </select>
        </label>
        <label className="field-label">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label>
        <label className="field-label">Confirm Password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-dark" disabled={working}>
          {working ? <><LoaderCircle className="spin" size={16} /> Submitting…</> : <>Submit staff application <ArrowRight size={15} /></>}
        </button>
        <Link className="text-link" to="/staff/login">Already approved? Sign in</Link>
        <small>Applications are always pending and cannot choose their own role or access level.</small>
      </form>
    </div>
  );
}
