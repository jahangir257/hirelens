"use client";
import { useState } from "react";
import { api, firstErrors, json } from "@/lib/client";
import { jobSchema } from "@/lib/schemas";
import { FieldError, Modal, useToast } from "./ui";

/** Edit a job's title and description. `onSaved` runs after a successful save. */
export default function EditJobModal({ job, onClose, onSaved }: { job: { id: string; title: string; description: string }; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ title: job.title, description: job.description });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const changed = f.title.trim() !== job.title || f.description.trim() !== job.description;

  async function save() {
    const v = jobSchema.safeParse(f);
    if (!v.success) return setErrs(firstErrors(v.error.flatten().fieldErrors));
    setErrs({}); setBusy(true);
    try {
      await api(`/api/jobs/${job.id}`, json(v.data, "PATCH"));
      toast("success", v.data.description !== job.description ? "Job updated — re-rank to refresh the results against the new description" : "Job updated");
      onSaved(); onClose();
    } catch (e) { setErrs(firstErrors(e)); toast("danger", (e as Error).message); }
    setBusy(false);
  }

  return (
    <Modal open title="Edit job" size="lg" onClose={onClose}
      footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy || !changed}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Save changes</button></>}>
      <div className="mb-3">
        <label className="form-label">Job title</label>
        <input className={`form-control ${errs.title ? "is-invalid" : ""}`} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <FieldError msg={errs.title} />
      </div>
      <div>
        <label className="form-label d-flex justify-content-between"><span>Job description</span><small className="text-muted">{f.description.trim().length} / 15000</small></label>
        <textarea className={`form-control ${errs.description ? "is-invalid" : ""}`} rows={12} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <FieldError msg={errs.description} />
        <div className="form-text">Saved rankings and your decisions are kept. Click Rank again to re-score everyone against the new description.</div>
      </div>
    </Modal>
  );
}
