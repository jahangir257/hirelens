"use client";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { FieldError } from "@/components/ui";

const DEMO_PASSWORD = "Test@123";
const DEMO_USERS = [
  { role: "Admin", email: "admin@hirelens.local", icon: "bi-shield-lock" },
  { role: "HR", email: "hr@hirelens.local", icon: "bi-people" },
  { role: "Manager", email: "manager@hirelens.local", icon: "bi-briefcase" },
];

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errs, setErrs] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setErrs({});
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errs = {};
    if (!email.trim()) next.email = "Email is required";
    else if (!/^\S+@\S+\.\S+$/.test(email)) next.email = "Enter a valid email address";
    if (!password) next.password = "Password is required";
    setErrs(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const r = await signIn("credentials", { email, password, redirect: false });
    setBusy(false);
    if (r?.error) setErrs({ form: "Incorrect email or password. Please try again." });
    else router.push("/");
  }

  return (
    <div className="hl-login">
      <div className="hl-login-art">
        <div className="flex-fill flex-column justify-content-center d-flex">
          <div className="hl-logo mb-4">
            <span className="hl-logo-mark">
              <i className="bi bi-bullseye" />
            </span>
            <div className="logotextouter">
              <span className="logotext">HireLens</span>
              <p>By Webguru Infosystems</p>
            </div>
          </div>
          <h1 className="mb-3">Hire with evidences,<br />decide with confidence.</h1>
          <ul className="p-0 mt-3">
            <li><i className="bi bi-check2-circle me-2" />Rank candidates against each job</li>
            <li><i className="bi bi-check2-circle me-2" />Every match backed by quotes from the resume</li>
            <li><i className="bi bi-check2-circle me-2" />Ask natural-language questions</li>
            <li><i className="bi bi-check2-circle me-2" />Humans decide — nobody is auto-rejected</li>
          </ul>
        </div>
        <div className="powered-by d-none">
          <span>Powered by - </span>
          <a href="https://www.webguru-india.com/" target="_blank" rel="noreferrer">Webguru Infosystems Pvt. Ltd.</a>
        </div>
      </div>
      <div className="hl-login-form">
        <form onSubmit={submit} noValidate style={{ width: "100%", maxWidth: 380 }}>
          <div className="hl-logo mb-3 d-flex d-lg-none">
            <span className="hl-logo-mark">
              <i className="bi bi-bullseye" />
            </span>
            <div className="logotextouter">
              <span className="logotext">HireLens</span>
              <p>By Webguru Infosystems</p>
            </div>
          </div>
          <h2 className="mb-1">Welcome back</h2>
          <p className="text-muted mb-2">Sign in to your workspace</p>
          <div className="mb-2">
            <p className="text-muted small mb-2">Demo logins (click to fill)</p>
              <div className="d-inline-flex demo-tabs">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.role}
                    type="button"
                    className={`btn btn-sm flex-fill ${email === u.email ? "btn-primary" : "btn-outline-secondary"}`}
                    onClick={() => fillDemo(u.email)}
                    disabled={busy}
                  >
                    <i className={`bi ${u.icon} me-1`} />
                    {u.role}
                  </button>
              ))}
            </div>
          </div>
          <div className="mb-3">
            <label className="form-label">Email</label>
            <input className={`form-control ${errs.email ? "is-invalid" : ""}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="username" />
            <FieldError msg={errs.email} />
          </div>
          <div className="mb-3">
            <label className="form-label">Password</label>
            <div className="input-group">
              <input className={`form-control ${errs.password ? "is-invalid" : ""}`} type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" className="btn btn-light" onClick={() => setShow(!show)} aria-label="Toggle password"><i className={`bi ${show ? "bi-eye-slash" : "bi-eye"}`} /></button>
            </div>
            <FieldError msg={errs.password} />
          </div>
          {errs.form && <div className="alert alert-danger py-2"><i className="bi bi-exclamation-triangle me-2" />{errs.form}</div>}
          <button className="btn btn-primary w-100 py-2" disabled={busy}>{busy ? <><span className="spinner-border spinner-border-sm me-2" />Signing in…</> : "Sign in"}</button>

          
        </form>
      </div>
    </div>
  );
}