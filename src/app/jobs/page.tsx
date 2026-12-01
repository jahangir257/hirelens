"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { api, firstErrors, json } from "@/lib/client";
import { jobSchema } from "@/lib/schemas";
import EditJobModal from "@/components/EditJobModal";
import { ConfirmModal, Empty, FieldError, Loading, Modal, PageHeader, fmtDate, useToast } from "@/components/ui";

type J = { id: string; title: string; description: string; createdAt: string; applicantCount: number; rankedCount: number; shortlistedCount: number };

export default function Jobs() {
  const toast = useToast();
  const { data } = useSession();
  const canEdit = data?.user?.role !== "HIRING_MANAGER";
  const [jobs, setJobs] = useState<J[] | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", description: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<J | null>(null);
  const [edit, setEdit] = useState<J | null>(null);

  const load = useCallback(async () => {
    try { setJobs((await api<{ jobs: J[] }>("/api/jobs")).jobs); } catch (e) { toast("danger", (e as Error).message); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  async function create() {
    const v = jobSchema.safeParse(f);
    if (!v.success) return setErrs(firstErrors(v.error.flatten().fieldErrors));
    setErrs({}); setBusy(true);
    try {
      await api("/api/jobs", json(v.data));
      toast("success", "Job created"); setOpen(false); setF({ title: "", description: "" }); load();
    } catch (e) { setErrs(firstErrors(e)); toast("danger", (e as Error).message); }
    setBusy(false);
  }
  async function remove() {
    if (!del) return;
    setBusy(true);
    try { await api(`/api/jobs/${del.id}`, { method: "DELETE" }); toast("success", "Job deleted"); setDel(null); load(); }
    catch (e) { toast("danger", (e as Error).message); }
    setBusy(false);
  }

  return (
    <>
      <PageHeader title="Jobs" subtitle="Create a job, add applicants, then rank them against the description."
        actions={canEdit && <button className="btn btn-primary" onClick={() => { setErrs({}); setOpen(true); }}><i className="bi bi-plus-lg me-2" />New job</button>} />

      {!jobs ? <Loading /> : jobs.length === 0 ? (
        <div className="hl-card"><Empty icon="bi-briefcase" title="No jobs yet" text="Create your first job to start matching candidates." action={canEdit ? <button className="btn btn-primary" onClick={() => setOpen(true)}>New job</button> : undefined} /></div>
      ) : (
        <div className="row g-3">
          {jobs.map((j) => (
            <div className="col-md-6 col-xl-4" key={j.id}>
              <div className="hl-card position-relative h-100">
                <Link href={`/jobs/${j.id}`} className="hl-job-card">
                  <h5 style={{ paddingRight: 76 }}>{j.title}</h5>
                  <p className="text-muted small" style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{j.description}</p>
                  <div className="d-flex gap-2 flex-wrap mb-2">
                    <span className="hl-chip"><i className="bi bi-people" />{j.applicantCount} applicants</span>
                    <span className="hl-chip"><i className="bi bi-bar-chart" />{j.rankedCount} ranked</span>
                    <span className="hl-chip"><i className="bi bi-star" />{j.shortlistedCount} shortlisted</span>
                  </div>
                  <small className="text-muted">Created {fmtDate(j.createdAt)}</small>
                </Link>
                {canEdit && (
                  <div className="position-absolute d-flex gap-1" style={{ top: 10, right: 10 }}>
                    <button className="btn btn-sm btn-light" onClick={() => setEdit(j)} aria-label="Edit job" title="Edit job"><i className="bi bi-pencil" /></button>
                    <button className="btn btn-sm btn-light text-danger" onClick={() => setDel(j)} aria-label="Delete job" title="Delete job"><i className="bi bi-trash" /></button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} title="New job" size="lg" onClose={() => setOpen(false)}
        footer={<><button className="btn btn-light" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" onClick={create} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Create job</button></>}>
        <div className="mb-3">
          <label className="form-label">Job title</label>
          <input className={`form-control ${errs.title ? "is-invalid" : ""}`} placeholder="e.g. Full-Stack Engineer (Next.js)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <FieldError msg={errs.title} />
        </div>
        <div>
          <label className="form-label d-flex justify-content-between"><span>Job description</span><small className="text-muted">{f.description.trim().length} / 15000</small></label>
          <textarea className={`form-control ${errs.description ? "is-invalid" : ""}`} rows={10} placeholder="Responsibilities, requirements, nice-to-haves…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <FieldError msg={errs.description} />
        </div>
      </Modal>
      {edit && <EditJobModal key={edit.id} job={edit} onClose={() => setEdit(null)} onSaved={load} />}
      <ConfirmModal open={!!del} title="Delete job?" busy={busy} onClose={() => setDel(null)} onConfirm={remove}
        message={<><p className="mb-1">Delete <strong>{del?.title}</strong>?</p><p className="mb-0 text-muted small">Its applicants list, rankings and decisions will be removed. Resumes themselves are kept.</p></>} />
    </>
  );
}
