"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import {
  Avatar,
  ConfirmModal,
  Dropdown,
  Empty,
  Loading,
  Modal,
  PageHeader,
  StatusBadge,
  fmtDate,
  useToast,
} from "@/components/ui";
import UploadBox from "@/components/UploadBox";

type R = {
  id: string;
  fileName: string;
  candidateName: string | null;
  headline: string | null;
  skills: string[];
  status: string;
  error: string | null;
  createdAt: string;
  _count: { jobLinks: number };
};

export default function Resumes() {
  const toast = useToast();
  const { data } = useSession();
  const canEdit = data?.user?.role !== "HIRING_MANAGER";
  const [list, setList] = useState<R[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [upload, setUpload] = useState(false);
  const [del, setDel] = useState<R | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList((await api<{ resumes: R[] }>("/api/resumes")).resumes);
    } catch (e) {
      toast("danger", (e as Error).message);
    }
  }, [toast]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!list?.some((r) => r.status === "PENDING" || r.status === "PROCESSING"))
      return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [list, load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list || []).filter(
      (r) =>
        (!status || r.status === status) &&
        (!s ||
          `${r.candidateName} ${r.fileName} ${r.headline} ${r.skills.join(" ")}`
            .toLowerCase()
            .includes(s)),
    );
  }, [list, q, status]);

  async function confirmDelete() {
    if (!del) return;
    setDelBusy(true);
    try {
      await api(`/api/resumes/${del.id}`, { method: "DELETE" });
      toast("success", "Resume deleted");
      setDel(null);
      load();
    } catch (e) {
      toast("danger", (e as Error).message);
    }
    setDelBusy(false);
  }
  async function retry(id: string) {
    try {
      await api(`/api/resumes/${id}`, { method: "POST" });
      toast("info", "Re-processing started");
      load();
    } catch (e) {
      toast("danger", (e as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Resumes"
        subtitle="Your candidate library. Resumes are indexed automatically after upload."
        actions={
          canEdit && (
            <button className="btn btn-primary" onClick={() => setUpload(true)}>
              <i className="bi bi-upload me-2" />
              Upload resumes
            </button>
          )
        }
      />

      <div className="hl-card hl-card-pad">
        <div className="row g-2 mb-3">
          <div className="col-md-8">
            <div className="input-group">
              <span className="input-group-text bg-white">
                <i className="bi bi-search" />
              </span>
              <input
                className="form-control"
                placeholder="Search by name, headline or skill…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>
          <div className="col-md-4">
            <Dropdown
              ariaLabel="Filter by status"
              icon="bi-funnel"
              block
              value={status}
              onChange={setStatus}
              options={[
                { value: "", label: "All statuses" },
                { value: "READY", label: "Ready" },
                { value: "PROCESSING", label: "Processing" },
                { value: "PENDING", label: "Pending" },
                { value: "FAILED", label: "Failed" },
              ]}
            />
          </div>
        </div>

        {!list ? (
          <Loading />
        ) : shown.length === 0 ? (
          <Empty
            icon="bi-file-earmark-person"
            title={
              list.length ? "No resumes match your filters" : "No resumes yet"
            }
            text={
              list.length
                ? "Try a different search."
                : "Upload PDF, DOCX or TXT resumes to get started."
            }
            action={
              canEdit && !list.length ? (
                <button
                  className="btn btn-primary"
                  onClick={() => setUpload(true)}
                >
                  Upload resumes
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-responsive">
            <table className="table hl-table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Skills</th>
                  <th>Jobs</th>
                  <th>Status</th>
                  <th>Added</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        <Avatar
                          name={r.candidateName || r.fileName}
                          size={38}
                        />
                        <div>
                          <Link className="user-name" href={`/resumes/${r.id}`}>
                            {r.candidateName || r.fileName}
                          </Link>
                          <div className="small text-muted">
                            {r.headline || r.fileName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      {r.skills.slice(0, 4).map((s) => (
                        <span className="hl-skill" key={s}>
                          {s}
                        </span>
                      ))}
                      {r.skills.length > 4 && (
                        <span className="small text-muted">
                          +{r.skills.length - 4}
                        </span>
                      )}
                    </td>
                    <td>{r._count.jobLinks}</td>
                    <td>
                      <StatusBadge status={r.status} />
                      {r.error && (
                        <div
                          className="small text-danger mt-1"
                          style={{ maxWidth: 220 }}
                        >
                          {r.error}
                        </div>
                      )}
                    </td>
                    <td className="text-muted small">{fmtDate(r.createdAt)}</td>
                    <td className="text-end text-nowrap">
                      {canEdit && r.status === "FAILED" && (
                        <button
                          className="btn btn-sm btn-outline-primary me-1"
                          onClick={() => retry(r.id)}
                        >
                          Retry
                        </button>
                      )}
                      {canEdit && (
                        <button
                          className="btn btn-sm btn-light text-danger"
                          onClick={() => setDel(r)}
                          aria-label="Delete"
                        >
                          <i className="bi bi-trash" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={upload}
        title="Upload resumes"
        onClose={() => setUpload(false)}
      >
        <UploadBox
          url="/api/resumes"
          onDone={(n, failed) => {
            toast(
              "success",
              `${n} resume${n > 1 ? "s" : ""} uploaded — indexing in progress`,
            );
            load();
            if (!failed) setTimeout(() => setUpload(false), 900);
          }}
        />
      </Modal>
      <ConfirmModal
        open={!!del}
        title="Delete resume?"
        busy={delBusy}
        onClose={() => setDel(null)}
        onConfirm={confirmDelete}
        message={
          <>
            <p className="mb-1">
              You are about to permanently delete{" "}
              <strong>{del?.candidateName || del?.fileName}</strong>.
            </p>
            <p className="mb-0 text-muted small">
              It will also be removed from every job and ranking. This cannot be
              undone.
            </p>
          </>
        }
      />
    </>
  );
}
