import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Check, RotateCcw, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage, isAccountNotSetUp } from "../../services/api";
import { authService } from "../../services/authService";
import { homePathFor } from "../../lib/labels";
import { Button, Field, Notice, TextInput } from "../../components/ui/controls";
import { AiBadge, HumanBadge, PriorityBadge } from "../../components/ui/badges";
import DeskMark from "../../components/brand/DeskMark";
import usePageTitle from "../../hooks/usePageTitle";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// An example of the one thing the app does, to press through before signing in. The values are
// the help desk's own categories and departments; the ticket itself is made up.
const SAMPLE = [
  ["Category", "Power outage"],
  ["Department", "Electrical"],
  ["Owner", "An Electrical agent on shift"],
];

function SampleTicket() {
  const [decision, setDecision] = useState(null);
  const decided = Boolean(decision);
  return (
    <figure
      className={`draft max-w-[40rem] p-5 sm:p-6 ${decision === "approved" ? "just-approved" : decision === "rejected" ? "just-rejected" : ""}`}
      data-decided={decision || undefined}
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-cell text-ink-2">An example ticket</span>
        <span key={decision || "ai"} className="fade-in">
          {decided ? <HumanBadge>{decision === "approved" ? "Approved by you" : "Rejected by you"}</HumanBadge> : <AiBadge />}
        </span>
      </figcaption>
      <p className="mt-3 text-section font-semibold text-ink">Corridor lights out on the second floor of a hostel</p>
      <dl className="mt-4 flex flex-wrap gap-2">
        {SAMPLE.map(([term, value]) => (
          <div key={term} className="rounded-ctl bg-paper-2 px-3 py-1.5">
            <dt className="text-meta text-ink-2">{term}</dt>
            <dd className={decided ? "prov-human font-semibold text-ink" : "prov-ai font-semibold text-ink"}>{value}</dd>
          </div>
        ))}
        <div className="rounded-ctl bg-paper-2 px-3 py-1.5">
          <dt className="text-meta text-ink-2">Priority</dt>
          <dd className="pt-0.5"><PriorityBadge priority="High" /></dd>
        </div>
      </dl>
      <div className="mt-5 flex min-h-11 flex-wrap items-center gap-3" aria-live="polite">
        {decided ? (
          <>
            <p className="text-body text-ink">
              {decision === "approved"
                ? "The dashed marks are now solid: a person decided. In the app, only this lets it reach HubSpot."
                : "Rejected: nothing goes to HubSpot, and the ticket waits for a person."}
            </p>
            <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => setDecision(null)}>Try it again</Button>
          </>
        ) : (
          <>
            <Button variant="approve" icon={Check} onClick={() => setDecision("approved")}>Approve</Button>
            <Button icon={X} onClick={() => setDecision("rejected")}>Reject</Button>
            <span className="text-cell text-ink-2">Press one: this is what a Team Lead does all day.</span>
          </>
        )}
      </div>
    </figure>
  );
}

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [locked, setLocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { user, signInWithPassword, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  usePageTitle("Sign in");

  if (user) return <Navigate to={homePathFor(user)} replace />;

  const finish = (profile) => navigate(location.state?.from?.pathname || homePathFor(profile), { replace: true });

  const fail = (err) => {
    if (isAccountNotSetUp(err)) {
      navigate("/not-set-up", { replace: true });
      return;
    }
    // Errors from the sign-in service already read as plain sentences; backend errors come from `detail`.
    const message = err.isAxiosError ? getApiErrorMessage(err) : err.message;
    setLocked((err.status ?? err.response?.status) === 429);
    setFormError(message);
  };

  const run = async (action) => {
    setFormError("");
    setLocked(false);
    setSubmitting(true);
    try {
      finish(await action());
    } catch (err) {
      fail(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePassword = (event) => {
    event.preventDefault();
    const next = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = "Enter a valid email address, for example name@example.com.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => signInWithPassword(email.trim(), password));
  };

  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-[minmax(0,1.25fr)_minmax(26rem,1fr)]">
      {/* The paper side: the product's one rule, set large, and an example to press through. */}
      <section className="order-2 flex flex-col gap-10 px-5 py-10 sm:px-10 lg:order-1 lg:justify-between lg:px-14 lg:py-12">
        <p className="hidden items-center gap-3 lg:flex">
          <DeskMark className="h-11 w-11" />
          <span className="leading-none">
            <span className="block text-section font-semibold tracking-[-0.02em] text-ink">Help Desk</span>
            <span className="mt-1 block text-cell text-mute">NIT Calicut</span>
          </span>
        </p>
        <div className="max-w-xl">
          <h1 className="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.03em] text-ink lg:text-hero lg:leading-[1.05]">
            AI suggests.
            <br />
            People decide.
          </h1>
          <p className="mt-4 max-w-[34rem] text-body text-ink-2">
            The help desk drafts who should take each ticket. Nothing reaches HubSpot until a person says yes.
          </p>
        </div>
        <SampleTicket />
      </section>

      {/* The working side: a sheet on a second neutral, with the pear rule along its top. */}
      <section aria-labelledby="sign-in-title" className="order-1 flex items-center justify-center bg-paper-2 px-4 py-10 sm:px-8 lg:order-2">
        <div className="w-full max-w-sm">
          <p className="mb-6 flex items-center gap-3 lg:hidden">
            <DeskMark className="h-10 w-10" />
            <span className="leading-none">
              <span className="block text-section font-semibold tracking-[-0.02em] text-ink">Help Desk</span>
              <span className="mt-1 block text-cell text-mute">NIT Calicut</span>
            </span>
          </p>
          <div className="neatline rounded-[var(--radius-card)] bg-card p-6 sm:p-8">
            <h2 id="sign-in-title" className="text-title font-semibold tracking-[-0.03em] text-ink">Sign in</h2>

            <div className="mt-4 space-y-3 empty:hidden">
              {sessionExpired && <Notice tone="warn" title="Your session has ended">Sign in again to carry on.</Notice>}
              {formError && (
                <div role="alert">
                  <Notice tone="danger" title={locked ? "Too many attempts" : "Could not sign in"}>{formError}</Notice>
                </div>
              )}
            </div>

            <form onSubmit={handlePassword} noValidate className="mt-5 space-y-4">
              <Field label="Email" error={errors.email} required>
                <TextInput type="email" autoComplete="username" className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Password" error={errors.password} required>
                <TextInput type="password" autoComplete="current-password" className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
                {submitting ? "Signing in" : "Sign in"}
              </Button>
            </form>

            <p className="mt-5 text-cell text-ink-2">
              Accounts are created by an Administrator. There is no public sign-up. Forgot your password? Ask your Administrator to set a new one.
            </p>
            {!authService.configured && (
              <Notice tone="warn" className="mt-3">
                Sign-in is not set up for this site yet: VITE_NEON_AUTH_URL is missing from its settings.
              </Notice>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
