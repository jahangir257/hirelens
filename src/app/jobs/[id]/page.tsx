"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { api, firstErrors, json } from "@/lib/client";
import { decisionSchema } from "@/lib/schemas";
import { Avatar, ConfirmModal, DECISION, DecisionBadge, Dropdown, Empty, FieldError, Loading, Modal, ScoreRing, StatusBadge, fmtDate, useToast } from "@/components/ui";
import UploadBox from "@/components/UploadBox";
import EditJobModal from "@/components/EditJobModal";

type Dec = "SHORTLISTED" | "ON_HOLD" | "NOT_PROCEEDING";
type Resume = { id: string; candidateName: string | null; fileName: string; headline: string | null; skills: string[]; status: string };
type Ev = { requirement: string; quote: string; verified: boolean };
type Match = {
  id: string; resumeId: string; score: number; retrievalScore: number; summary: string; evidence: Ev[]; gaps: string[]; applicant: boolean;
  matchedSkills: string[]; missingSkills: string[]; preferredMatched: string[]; skillScore: number; experienceYears: number | null; meetsExperience: boolean | null; skillsMatched: boolean;
  decision: Dec | null; decisionNote: string | null; decidedByName: string | null; decidedAt: string | null; resume: Resume;
};
type Applicant = { id: string; resumeId: string; addedAt: string; resume: Resume };
type Job = { id: string; title: string; description: string; createdAt: string; requiredSkills: string[]; preferredSkills: string[]; minYears: number | null; matches: Match[]; applicants: Applicant[] };
const nameOf = (r: Resume) => r.candidateName || r.fileName;

export default function JobPage({ params }: { params: { id: string } }) {
  const toast = useToast();
  const { data } = useSession();
  const canEdit = data?.user?.role !== "HIRING_MANAGER";
  const [job, setJob] = useState<Job | null>(null);
  const [tab, setTab] = useState<"ranking" | "applicants" | "shortlist" | "description">("ranking");
  const [ranking, setRanking] = useState<"" | "applicants" | "all">("");
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [decide, setDecide] = useState<{ match: Match; decision: Dec } | null>(null);
  const [remove, setRemove] = useState<Applicant | null>(null);
  const [removing, setRemoving] = useState(false);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<"score" | "experience">("score");
  const [open, setOpen] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try { setJob((await api<{ job: Job }>(`/api/jobs/${params.id}`)).job); } catch (e) { toast("danger", (e as Error).message); }
  }, [params.id, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!job?.applicants.some((a) => a.resume.status === "PENDING" || a.resume.status === "PROCESSING")) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [job, load]);

  const shortlisted = useMemo(() => (job?.matches || []).filter((m) => m.decision === "SHORTLISTED"), [job]);
  // Matched = covers enough of the job's required skills; ordered by the chosen sort. Not matched = the rest.
  const { matchedList, notMatchedList } = useMemo(() => {
    const all = (job?.matches || []).filter((m) => !filter || (filter === "NONE" ? !m.decision : m.decision === filter));
    const yrs = (m: Match) => m.experienceYears ?? 0;
    const bySort = (a: Match, b: Match) => (sort === "experience" ? yrs(b) - yrs(a) || b.score - a.score : b.score - a.score || yrs(b) - yrs(a));
    return {
      matchedList: all.filter((m) => m.skillsMatched).sort(bySort),
      notMatchedList: all.filter((m) => !m.skillsMatched).sort((a, b) => b.skillScore - a.skillScore || yrs(b) - yrs(a)),
    };
  }, [job, filter, sort]);

  if (!job) return <Loading />;
  const readyApplicants = job.applicants.filter((a) => a.resume.status === "READY").length;
  const rankedIds = new Set(job.matches.map((m) => m.resumeId));

  async function rank(scope: "applicants" | "all") {
    setRanking(scope);
    try {
      const r = await api<{ ranked: number; matched: number; notMatched: number }>(`/api/jobs/${params.id}/rank`, json({ scope }));
      toast("success", `Ranked ${r.ranked} candidate${r.ranked === 1 ? "" : "s"}: ${r.matched} matched, ${r.notMatched} not matched`);
      setTab("ranking"); await load();
    } catch (e) { toast("danger", (e as Error).message); }
    setRanking("");
  }
  async function removeApplicant() {
    if (!remove) return;
    setRemoving(true);
    try { await api(`/api/jobs/${params.id}/applicants?resumeId=${remove.resumeId}`, { method: "DELETE" }); toast("success", "Applicant removed from this job"); setRemove(null); load(); }
    catch (e) { toast("danger", (e as Error).message); }
    setRemoving(false);
  }
  function exportCsv() {
    const rows = [["Candidate", "Email/Headline", "Score", "Reason", "Decided by", "Date"], ...shortlisted.map((m) => [nameOf(m.resume), m.resume.headline || "", String(Math.round(m.score)), m.decisionNote || "", m.decidedByName || "", m.decidedAt ? fmtDate(m.decidedAt) : ""])];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${job!.title.replace(/\W+/g, "_")}_shortlist.csv`;
    a.click();
  }

  function matchCard(m: Match, rank?: number) {
    return (
      <div className={`hl-card hl-match ${rank ? "" : "hl-notmatched"}`} key={m.id}>
        <div className="d-flex align-items-center gap-3 flex-wrap">
          {rank && <div className="hl-rank-no" title={`Rank #${rank}`}>#{rank}</div>}
          <ScoreRing score={m.score} />
          <div className="flex-grow-1" style={{ minWidth: 200 }}>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <h5 className="mb-0"><Link href={`/resumes/${m.resume.id}`}>{nameOf(m.resume)}</Link></h5>
              {m.decision && <DecisionBadge decision={m.decision} />}
              {!m.applicant && <span className="hl-chip" title="Ranked from the full library, not added to this job">not an applicant</span>}
            </div>
            <div className="text-muted small">{m.resume.headline}</div>
          </div>
          <div className="text-end small" style={{ minWidth: 150 }}>
            <div className="text-muted">Experience</div>
            <strong>{m.experienceYears ?? 0} yr{m.experienceYears === 1 ? "" : "s"}</strong>
            {m.meetsExperience !== null && <span className={`badge ms-2 text-bg-${m.meetsExperience ? "success" : "warning"}`}>{m.meetsExperience ? "meets" : "below"} {job!.minYears}+</span>}
          </div>
          <div className="text-end small text-muted" style={{ minWidth: 120 }}>Skills {m.matchedSkills.length}/{m.matchedSkills.length + m.missingSkills.length}<div className="hl-meter mt-1"><span style={{ width: `${m.skillScore}%` }} /></div></div>
        </div>
        <div className="mt-3">
          {m.matchedSkills.map((k) => <span className="hl-skill ok" key={k}><i className="bi bi-check2 me-1" />{k}</span>)}
          {m.missingSkills.map((k) => <span className="hl-skill miss" key={k} title="No evidence in the resume"><i className="bi bi-x me-1" />{k}</span>)}
        </div>
        <p className="mt-2 mb-2 small text-muted">{m.summary}</p>
        {m.evidence.length > 0 && (
          <button className="btn btn-sm btn-link p-0 mb-2" onClick={() => setOpen((s) => { const n = new Set(s); n.has(m.id) ? n.delete(m.id) : n.add(m.id); return n; })}>
            <i className={`bi ${open.has(m.id) ? "bi-chevron-up" : "bi-chevron-down"} me-1`} />{open.has(m.id) ? "Hide" : "Show"} evidence ({m.evidence.length})</button>
        )}
        {open.has(m.id) && m.evidence.map((e, k) => (
          <div className="mb-2" key={k}>
            <div className="small"><strong>{e.requirement}</strong> {!e.verified && <span className="badge text-bg-warning">unverified quote</span>}</div>
            <div className="hl-quote">“{e.quote}”</div>
          </div>
        ))}
        {m.decision && m.decisionNote && (
          <div className={`hl-reason mb-2 ${m.decision === "SHORTLISTED" ? "ok" : ""}`}><i className="bi bi-chat-left-text me-2" /><strong>Reason:</strong> {m.decisionNote} <span className="text-muted">— {m.decidedByName}</span></div>
        )}
        <div className="d-flex gap-2 flex-wrap align-items-center pt-2 border-top">
          <small className="text-muted me-1">Your decision:</small>
          {(Object.keys(DECISION) as Dec[]).map((d) => (
            <button key={d} className={`btn btn-sm btn-${m.decision === d ? DECISION[d].color : `outline-${DECISION[d].color}`}`} onClick={() => setDecide({ match: m, decision: d })}><i className={`bi ${DECISION[d].icon} me-1`} />{DECISION[d].label}</button>
          ))}
          {m.decision && <button className="btn btn-sm btn-link text-muted" onClick={() => api(`/api/matches/${m.id}`, json({ decision: null }, "PATCH")).then(() => { toast("info", "Decision cleared"); load(); })}>Clear</button>}
        </div>
      </div>
    );
  }

  const tabs = [
    { k: "ranking", label: "Ranking", n: job.matches.length },
    { k: "applicants", label: "Applicants", n: job.applicants.length },
    { k: "shortlist", label: "Shortlisted", n: shortlisted.length },
    { k: "description", label: "Description" },
  ] as const;

  return (
    <>
      <Link href="/jobs" className="text-muted"><i className="bi bi-arrow-left me-1" />Jobs</Link>
      <div className="hl-page-head mt-2">
        <div><h1>{job.title}</h1><p>Created {fmtDate(job.createdAt)} · {job.applicants.length} applicants · {shortlisted.length} shortlisted</p></div>
        <div className="d-flex gap-2 flex-wrap">
          {canEdit && <button className="btn btn-light" onClick={() => setEditOpen(true)}><i className="bi bi-pencil me-2" />Edit job</button>}
          {canEdit && <button className="btn btn-light" onClick={() => setAddOpen(true)}><i className="bi bi-person-plus me-2" />Add resumes</button>}
          <button className="btn btn-primary" onClick={() => rank("applicants")} disabled={!!ranking || readyApplicants === 0} title={readyApplicants === 0 ? "Add resumes to this job first" : ""}>
            {ranking === "applicants" ? <><span className="spinner-border spinner-border-sm me-2" />Ranking…</> : <><i className="bi bi-bar-chart-line me-2" />Rank applicants ({readyApplicants})</>}
          </button>
          <button className="btn btn-outline-primary" onClick={() => rank("all")} disabled={!!ranking}>
            {ranking === "all" ? <><span className="spinner-border spinner-border-sm me-2" />Ranking…</> : <><i className="bi bi-collection me-2" />Rank all resumes</>}
          </button>
        </div>
      </div>
      {ranking && <div className="alert alert-info"><i className="bi bi-hourglass-split me-2" />Reading the job requirements and checking every resume for skills and years of experience…</div>}
      <p className="small text-muted"><i className="bi bi-info-circle me-1" />Scores support your decision — they never reject anyone. Score = required-skill coverage (70%) + experience fit (30%). Every shortlist, hold or not-proceeding choice is made by a person, with a reason.</p>

      <div className="hl-tabs">
        {tabs.map((t) => <button key={t.k} className={`hl-tab ${tab === t.k ? "active" : ""}`} onClick={() => setTab(t.k)}>{t.label}{"n" in t && <span className="badge rounded-pill">{t.n}</span>}</button>)}
      </div>

      {/* RANKING */}
      {tab === "ranking" && (job.matches.length === 0 ? (
        <div className="hl-card"><Empty icon="bi-bar-chart-line" title="No ranking yet" text={job.applicants.length ? "Click “Rank applicants” to score the resumes added to this job." : "Add resumes to this job, or rank all resumes in your library."} /></div>
      ) : (
        <>
          <div className="hl-card hl-card-pad mb-3">
            <div className="small text-muted mb-1">Required skills from the job description{job.minYears ? ` · minimum ${job.minYears} year${job.minYears === 1 ? "" : "s"} experience` : " · no minimum experience stated"}</div>
            <div>{job.requiredSkills.map((k) => <span className="hl-skill" key={k}>{k}</span>)}</div>
            {job.preferredSkills.length > 0 && <div className="mt-1"><span className="small text-muted me-2">Nice to have (not counted):</span>{job.preferredSkills.map((k) => <span className="hl-skill extra" key={k}>{k}</span>)}</div>}
            <div className="small text-muted mt-2">A candidate is <strong>matched</strong> when their resume shows at least half of the required skills; everyone else is listed under <strong>Not matched</strong>.</div>
          </div>
          <div className="d-flex justify-content-end gap-2 flex-wrap mb-2">
            <Dropdown ariaLabel="Sort candidates" icon="bi-sort-down" value={sort} onChange={(v) => setSort(v as "score" | "experience")}
              options={[{ value: "score", label: "Best match first", hint: "Skills + experience score" }, { value: "experience", label: "Most experience first", hint: "Years of experience, then score" }]} />
            <Dropdown ariaLabel="Filter by decision" icon="bi-funnel" value={filter} onChange={setFilter}
              options={[{ value: "", label: "All candidates" }, { value: "NONE", label: "Undecided" }, { value: "SHORTLISTED", label: "Shortlisted" }, { value: "ON_HOLD", label: "On hold" }, { value: "NOT_PROCEEDING", label: "Not proceeding" }]} />
          </div>

          <div className="hl-section-title"><i className="bi bi-patch-check-fill text-success" /><h5>Ranked candidates</h5><span className="hl-chip">{matchedList.length} matched</span></div>
          {matchedList.length === 0 && <div className="hl-card"><Empty icon="bi-funnel" title={filter ? "No matched candidates in this filter" : "No candidate matches this job’s required skills"} text={filter ? undefined : "See the “Not matched” list below for what each candidate is missing."} /></div>}
          {matchedList.map((m, i) => matchCard(m, i + 1))}

          <div className="hl-section-title"><i className="bi bi-x-octagon-fill text-danger" /><h5>Not matched with the job description</h5><span className="hl-chip">{notMatchedList.length}</span></div>
          {notMatchedList.length === 0 && <div className="hl-card"><Empty icon="bi-emoji-smile" title={filter ? "None in this filter" : "Every ranked candidate matches the required skills"} /></div>}
          {notMatchedList.map((m) => matchCard(m))}
        </>
      ))}

      {/* APPLICANTS */}
      {tab === "applicants" && (
        <div className="hl-card hl-card-pad">
          {job.applicants.length === 0 ? (
            <Empty icon="bi-people" title="No applicants yet" text="Add existing resumes or upload new ones directly to this job." action={canEdit ? <button className="btn btn-primary" onClick={() => setAddOpen(true)}>Add resumes</button> : undefined} />
          ) : (
            <div className="table-responsive"><table className="table hl-table">
              <thead><tr><th>Candidate</th><th>Skills</th><th>Status</th><th>Ranking</th><th>Added</th><th /></tr></thead>
              <tbody>{job.applicants.map((a) => {
                const m = job.matches.find((x) => x.resumeId === a.resumeId);
                return (
                  <tr key={a.id}>
                    <td><div className="d-flex align-items-center gap-3"><Avatar name={nameOf(a.resume)} size={36} /><div><Link href={`/resumes/${a.resume.id}`}>{nameOf(a.resume)}</Link><div className="small text-muted">{a.resume.headline}</div></div></div></td>
                    <td style={{ maxWidth: 240 }}>{a.resume.skills.slice(0, 4).map((s) => <span className="hl-skill" key={s}>{s}</span>)}</td>
                    <td><StatusBadge status={a.resume.status} /></td>
                    <td>{m ? <span className="d-flex gap-2 align-items-center"><span className="hl-chip">{Math.round(m.score)}</span>{m.decision && <DecisionBadge decision={m.decision} />}</span> : <span className="text-muted small">{rankedIds.size ? "Not ranked yet" : "—"}</span>}</td>
                    <td className="text-muted small">{fmtDate(a.addedAt)}</td>
                    <td className="text-end">{canEdit && <button className="btn btn-sm btn-light text-danger" onClick={() => setRemove(a)} aria-label="Remove"><i className="bi bi-person-dash" /></button>}</td>
                  </tr>
                );
              })}</tbody></table></div>
          )}
        </div>
      )}

      {/* SHORTLIST */}
      {tab === "shortlist" && (shortlisted.length === 0 ? (
        <div className="hl-card"><Empty icon="bi-star" title="No shortlisted candidates yet" text="Use “Shortlist” on a ranked candidate to see them here." /></div>
      ) : (
        <>
          <div className="d-flex justify-content-end mb-2"><button className="btn btn-light" onClick={exportCsv}><i className="bi bi-download me-2" />Export CSV</button></div>
          <div className="row g-3">{shortlisted.map((m) => (
            <div className="col-md-6" key={m.id}>
              <div className="hl-card hl-card-pad h-100">
                <div className="d-flex align-items-center gap-3">
                  <ScoreRing score={m.score} size={56} />
                  <div className="flex-grow-1"><h5 className="mb-0"><Link href={`/resumes/${m.resume.id}`}>{nameOf(m.resume)}</Link></h5><div className="text-muted small">{m.resume.headline}</div></div>
                </div>
                <div className="hl-reason ok mt-3"><strong>Reason:</strong> {m.decisionNote || "No reason recorded"}<div className="small text-muted mt-1">Shortlisted by {m.decidedByName} {m.decidedAt && `on ${fmtDate(m.decidedAt)}`}</div></div>
                <div className="mt-2 text-end"><button className="btn btn-sm btn-light" onClick={() => setDecide({ match: m, decision: "SHORTLISTED" })}>Change decision</button></div>
              </div>
            </div>
          ))}</div>
        </>
      ))}

      {tab === "description" && <div className="hl-card hl-card-pad"><pre className="mb-0" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{job.description}</pre></div>}

      {/* MODALS */}
      {decide && <DecisionModal key={decide.match.id + decide.decision} match={decide.match} initial={decide.decision} onClose={() => setDecide(null)} onSaved={() => { setDecide(null); toast("success", "Decision saved"); load(); }} />}
      {editOpen && <EditJobModal job={job} onClose={() => setEditOpen(false)} onSaved={load} />}
      {addOpen && <AddResumesModal jobId={job.id} existing={new Set(job.applicants.map((a) => a.resumeId))} onClose={() => setAddOpen(false)} onChanged={load} />}
      <ConfirmModal open={!!remove} title="Remove applicant?" confirmLabel="Remove" busy={removing} onClose={() => setRemove(null)} onConfirm={removeApplicant}
        message={<><p className="mb-1">Remove <strong>{remove && nameOf(remove.resume)}</strong> from this job?</p><p className="mb-0 text-muted small">Their ranking and decision for this job will be deleted. The resume stays in your library.</p></>} />
    </>
  );
}

/* ---------------- Decision modal with reason ---------------- */
function DecisionModal({ match, initial, onClose, onSaved }: { match: Match; initial: Dec; onClose: () => void; onSaved: () => void }) {
  const [decision, setDecision] = useState<Dec | null>(initial);
  const [reason, setReason] = useState(match.decision === initial ? match.decisionNote || "" : "");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const required = decision === "ON_HOLD" || decision === "NOT_PROCEEDING";

  async function save() {
    if (!decision && !match.decision) return setErrs({ form: "Choose a decision, or cancel to leave this candidate undecided" });
    const v = decisionSchema.safeParse({ decision, reason: decision ? reason : "" });
    if (!v.success) return setErrs(firstErrors(v.error.flatten().fieldErrors));
    setErrs({}); setBusy(true);
    try { await api(`/api/matches/${match.id}`, json(v.data, "PATCH")); onSaved(); }
    catch (e) { setErrs({ form: (e as Error).message }); }
    setBusy(false);
  }

  return (
    <Modal open title={`Decision — ${nameOf(match.resume)}`} onClose={onClose}
      footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}{decision ? "Save decision" : match.decision ? "Clear decision" : "Save"}</button></>}>
      <div className="d-flex gap-2 flex-wrap mb-1">
        {(Object.keys(DECISION) as Dec[]).map((d) => (
          <button key={d} type="button" aria-pressed={decision === d} className={`btn btn-${decision === d ? DECISION[d].color : `outline-${DECISION[d].color}`} flex-fill`} onClick={() => { setDecision(decision === d ? null : d); setErrs({}); }}><i className={`bi ${DECISION[d].icon} me-1`} />{DECISION[d].label}</button>
        ))}
      </div>
      <div className="small text-muted mb-3">{decision ? "Click the selected option again to unselect it." : "No decision selected — this candidate stays undecided."}</div>
      <label className="form-label d-flex justify-content-between"><span>Reason {required ? <span className="text-danger">*</span> : <small className="text-muted">(optional)</small>}</span><small className="text-muted">{reason.length}/500</small></label>
      <textarea className={`form-control ${errs.reason ? "is-invalid" : ""}`} rows={4} value={reason} disabled={!decision} onChange={(e) => setReason(e.target.value)}
        placeholder={!decision ? "Select a decision to add a reason" : decision === "SHORTLISTED" ? "Why is this candidate a good fit? (e.g. strong Prisma + Next.js experience)" : decision === "ON_HOLD" ? "What are you waiting for? (e.g. need portfolio review)" : "Why are we not proceeding? Be specific and job-related."} />
      <FieldError msg={errs.reason} />
      <FieldError msg={errs.form} />
      <p className="small text-muted mt-3 mb-0"><i className="bi bi-shield-check me-1" />Decisions are recorded with your name and date. HireLens never makes them automatically.</p>
    </Modal>
  );
}

/* ---------------- Add resumes modal ---------------- */
function AddResumesModal({ jobId, existing, onClose, onChanged }: { jobId: string; existing: Set<string>; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<"existing" | "upload">("existing");
  const [all, setAll] = useState<Resume[] | null>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<{ resumes: Resume[] }>("/api/resumes").then((r) => setAll(r.resumes)).catch((e) => setErr(e.message)); }, []);
  const avail = useMemo(() => (all || []).filter((r) => r.status === "READY" && !existing.has(r.id) && (!q || `${nameOf(r)} ${r.headline} ${r.skills.join(" ")}`.toLowerCase().includes(q.toLowerCase()))), [all, existing, q]);

  async function add() {
    if (!sel.size) return setErr("Select at least one resume");
    setBusy(true); setErr("");
    try { const r = await api<{ added: number }>(`/api/jobs/${jobId}/applicants`, json({ resumeIds: Array.from(sel) })); toast("success", `${r.added} resume${r.added === 1 ? "" : "s"} added to this job`); onChanged(); onClose(); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <Modal open size="lg" title="Add resumes to this job" onClose={onClose}
      footer={mode === "existing" ? <><button className="btn btn-light" onClick={onClose}>Close</button><button className="btn btn-primary" onClick={add} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Add {sel.size || ""} selected</button></> : <button className="btn btn-light" onClick={onClose}>Close</button>}>
      <div className="hl-tabs">
        <button className={`hl-tab ${mode === "existing" ? "active" : ""}`} onClick={() => setMode("existing")}>Choose from library</button>
        <button className={`hl-tab ${mode === "upload" ? "active" : ""}`} onClick={() => setMode("upload")}>Upload new</button>
      </div>
      {mode === "upload" ? (
        <UploadBox url={`/api/jobs/${jobId}/applicants`} hint="Files are uploaded to your library and added to this job automatically" onDone={(n, failed) => { toast("success", `${n} resume${n > 1 ? "s" : ""} added — indexing in progress`); onChanged(); if (!failed) setTimeout(onClose, 900); }} />
      ) : (
        <>
          <input className="form-control mb-3" placeholder="Search by name or skill…" value={q} onChange={(e) => setQ(e.target.value)} />
          {!all ? <Loading /> : avail.length === 0 ? <Empty icon="bi-inbox" title="No resumes available" text="All READY resumes are already on this job. Upload new ones from the other tab." /> : (
            <>
              <div className="d-flex justify-content-between mb-2"><small className="text-muted">{avail.length} available</small>
                <button className="btn btn-sm btn-link p-0" onClick={() => setSel(sel.size === avail.length ? new Set() : new Set(avail.map((r) => r.id)))}>{sel.size === avail.length ? "Clear selection" : "Select all"}</button></div>
              <div style={{ maxHeight: 340, overflowY: "auto" }}>
                {avail.map((r) => (
                  <label key={r.id} className="d-flex align-items-center gap-3 p-2 border rounded-3 mb-2" style={{ cursor: "pointer", background: sel.has(r.id) ? "#e6f6fd" : "#fff" }}>
                    <input type="checkbox" className="form-check-input mt-0" checked={sel.has(r.id)} onChange={() => setSel((s) => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} />
                    <Avatar name={nameOf(r)} size={34} />
                    <div className="flex-grow-1 text-truncate"><div>{nameOf(r)}</div><small className="text-muted">{r.headline || r.skills.slice(0, 4).join(", ")}</small></div>
                  </label>
                ))}
              </div>
            </>
          )}
          <FieldError msg={err} />
        </>
      )}
    </Modal>
  );
}
