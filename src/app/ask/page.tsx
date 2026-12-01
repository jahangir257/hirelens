"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { api, json } from "@/lib/client";
import { askSchema } from "@/lib/schemas";
import { ConfirmModal, Dropdown, FieldError, PageHeader } from "@/components/ui";

type Cand = { resume: string; reason: string; quote: string; resumeId: string | null; verified: boolean | null };
type Msg = { role: "user" | "bot"; text: string; candidates?: Cand[]; off?: boolean };
type Job = { id: string; title: string };

const SUGGEST = [
  "Who has Next.js and Prisma experience?",
  "How many resumes are indexed?",
  "Who has worked with vector search or LLMs?",
  "Who is shortlisted, and why?",
  "Compare my top two candidates",
];

const MAX_SAVED = 40;

export default function Ask() {
  const { data: session } = useSession();
  const uid = session?.user?.id;
  const storeKey = uid ? `hirelens:ask-chat:${uid}` : null; // per user, so a shared computer never shows someone else's chat
  const loaded = useRef(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const reqId = useRef(0); // bumped on every send / clear so a late reply can never reappear after "Clear chat"

  // restore the chat after navigating away and back (or reloading)
  useEffect(() => {
    if (!storeKey || loaded.current) return;
    loaded.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || "null") as { msgs?: Msg[]; jobId?: string } | null;
      if (saved?.msgs?.length) {
        const m = saved.msgs;
        // a question whose answer never arrived (page was left while loading) gets a note instead of hanging
        setMsgs(m[m.length - 1].role === "user" ? [...m, { role: "bot", text: "That answer was interrupted when you left the page — please ask again.", off: true }] : m);
        setJobId(saved.jobId || "");
      }
    } catch { /* storage unavailable or corrupt: start empty */ }
  }, [storeKey]);
  // save on every change; an empty chat removes the entry, so "Clear chat" really clears it
  useEffect(() => {
    if (!storeKey || !loaded.current) return;
    try {
      if (msgs.length === 0) localStorage.removeItem(storeKey);
      else localStorage.setItem(storeKey, JSON.stringify({ msgs: msgs.slice(-MAX_SAVED), jobId }));
    } catch { /* ignore quota / private mode */ }
  }, [msgs, jobId, storeKey]);

  useEffect(() => { api<{ jobs: Job[] }>("/api/jobs").then((r) => setJobs(r.jobs)).catch(() => {}); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function send(text: string) {
    const v = askSchema.safeParse({ question: text });
    if (!v.success) return setErr(v.error.issues[0].message);
    setErr(""); setQ("");
    const history = msgs.reduce<{ q: string; a: string }[]>((acc, m, i) => (m.role === "bot" && msgs[i - 1] ? [...acc, { q: msgs[i - 1].text.slice(0, 500), a: m.text.slice(0, 1500) }] : acc), []).slice(-3);
    setMsgs((m) => [...m, { role: "user", text: v.data.question }]);
    setBusy(true);
    const mine = ++reqId.current;
    try {
      const r = await api<{ inScope: boolean; answer: string; candidates: Cand[] }>("/api/ask", json({ question: v.data.question, jobId: jobId || null, history }));
      if (mine === reqId.current) setMsgs((m) => [...m, { role: "bot", text: r.answer, candidates: r.candidates, off: !r.inScope }]);
    } catch (e) { if (mine === reqId.current) setMsgs((m) => [...m, { role: "bot", text: `Sorry — ${(e as Error).message}`, off: true }]); }
    if (mine === reqId.current) setBusy(false);
  }

  function clearChat() {
    reqId.current++; // ignore any answer that is still on its way
    if (storeKey) try { localStorage.removeItem(storeKey); } catch { /* ignore */ }
    setMsgs([]); setQ(""); setErr(""); setBusy(false); setConfirmClear(false);
  }

  return (
    <div className="hl-ask">
      <PageHeader title="Ask AI" subtitle="Ask about your resumes, jobs, rankings and shortlist decisions. Answers come only from your own data."
        actions={<>
          <Dropdown ariaLabel="Scope" icon="bi-funnel" value={jobId} onChange={(v) => { if (v !== jobId) { setJobId(v); } }}
            options={[{ value: "", label: "All resumes", hint: "Search every indexed resume" }, ...jobs.map((j) => ({ value: j.id, label: `Only: ${j.title}`, hint: "Applicants of this job" }))]} />
          <button className="btn btn-light" onClick={() => setConfirmClear(true)} disabled={msgs.length === 0 && !busy} title="Delete this conversation"><i className="bi bi-trash3 me-2" />Clear chat</button>
        </>} />
      <div className="hl-card hl-chat">
        <div className="hl-chat-scroll">
          {msgs.length === 0 && (
            <div className="hl-empty my-auto"><i className="bi bi-chat-dots" /><h5>What would you like to know?</h5>
              <div className="d-flex gap-2 flex-wrap justify-content-center mt-3">{SUGGEST.map((s) => <button key={s} className="btn btn-sm btn-outline-primary" onClick={() => send(s)}>{s}</button>)}</div></div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`hl-bubble ${m.role} ${m.off ? "off" : ""}`}>
              {m.off && <div className="small text-muted mb-1"><i className="bi bi-info-circle me-1" />Outside what I can help with</div>}
              {m.text}
              {m.candidates?.map((c, k) => (
                <div key={k} className="mt-3 pt-2 border-top bg-transparent">
                  <strong>{c.resumeId ? <Link href={`/resumes/${c.resumeId}`}>{c.resume}</Link> : c.resume}</strong>
                  <div className="small">{c.reason}</div>
                  {c.quote && <div className="hl-quote mt-1 small bg-white">“{c.quote}” {c.verified === false && <span className="badge text-bg-warning">unverified</span>}</div>}
                </div>
              ))}
            </div>
          ))}
          {busy && <div className="hl-bubble bot"><span className="spinner-border spinner-border-sm me-2" />Searching your resumes…</div>}
          <div ref={end} />
        </div>
        <form className="hl-chat-input" onSubmit={(e) => { e.preventDefault(); if (!busy) send(q); }}>
          <div className="input-group">
            <input className={`form-control ${err ? "is-invalid" : ""}`} placeholder="e.g. Who has Next.js and Prisma experience?" value={q} onChange={(e) => { setQ(e.target.value); setErr(""); }} maxLength={500} />
            <button className="btn btn-primary" disabled={busy}><i className="bi bi-send me-2" />Ask</button>
          </div>
          <FieldError msg={err} />
        </form>
      </div>
      <ConfirmModal open={confirmClear} title="Clear chat?" confirmLabel="Clear chat" onClose={() => setConfirmClear(false)} onConfirm={clearChat}
        message={<><p className="mb-1">This deletes the whole conversation on this page.</p><p className="mb-0 text-muted small">The AI will also forget it — follow-up questions start fresh.</p></>} />
    </div>
  );
}
