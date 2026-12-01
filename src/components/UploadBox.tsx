"use client";
import { useRef, useState } from "react";
import { fileError, MAX_FILE_MB } from "@/lib/schemas";
import { api } from "@/lib/client";
import { FieldError } from "./ui";

type Result = { fileName: string; ok: boolean; error?: string; duplicate?: boolean };

export default function UploadBox({ url, onDone, hint }: { url: string; onDone: (okCount: number, failCount: number) => void; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [results, setResults] = useState<Result[]>([]);

  function add(list: FileList | null) {
    if (!list || list.length === 0) return;
    const picked = Array.from(list); // copy now: the input is cleared right after onChange
    setResults([]); setErr("");
    setFiles((prev) => {
      const names = new Set(prev.map((f) => f.name + f.size));
      return [...prev, ...picked.filter((f) => !names.has(f.name + f.size))];
    });
  }

  async function submit() {
    if (!files.length) return setErr("Choose at least one file to upload");
    const bad = files.filter((f) => fileError(f.name, f.size));
    if (bad.length) return setErr("Remove the files marked in red before uploading");
    setBusy(true); setErr("");
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      const r = await api<{ results: Result[] }>(url, { method: "POST", body: fd });
      setResults(r.results);
      setFiles([]);
      const ok = r.results.filter((x) => x.ok).length;
      if (ok) onDone(ok, r.results.length - ok);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <div>
      <div
        className={`hl-drop ${drag ? "drag" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
      >
        <i className="bi bi-cloud-arrow-up" />
        <div><strong>Click to browse</strong> or drag &amp; drop resumes</div>
        <small className="text-muted">{hint || `PDF, DOCX or TXT · up to ${MAX_FILE_MB} MB each`}</small>
        <input ref={input} type="file" hidden multiple accept=".pdf,.docx,.txt" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>

      {files.length > 0 && (
        <ul className="hl-filelist">
          {files.map((f, i) => {
            const e = fileError(f.name, f.size);
            return (
              <li key={f.name + i} className={e ? "bad" : ""}>
                <i className={`bi ${e ? "bi-x-circle-fill text-danger" : "bi-file-earmark-text text-primary"}`} />
                <span className="flex-grow-1 text-truncate">{f.name}</span>
                <small className={e ? "text-danger" : "text-muted"}>{e || `${(f.size / 1024).toFixed(0)} KB`}</small>
                <button className="btn btn-sm btn-link text-muted p-0" onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label="Remove"><i className="bi bi-x-lg" /></button>
              </li>
            );
          })}
        </ul>
      )}

      {results.length > 0 && (
        <ul className="hl-filelist">
          {results.map((r, i) => (
            <li key={i} className={r.ok ? "" : "bad"}>
              <i className={`bi ${r.ok ? "bi-check-circle-fill text-success" : "bi-x-circle-fill text-danger"}`} />
              <span className="flex-grow-1 text-truncate">{r.fileName}</span>
              <small className={r.ok ? "text-muted" : "text-danger"}>{r.ok ? (r.duplicate ? "Already uploaded — reused" : "Uploaded — indexing") : r.error}</small>
            </li>
          ))}
        </ul>
      )}

      <FieldError msg={err} />
      <div className="mt-3 d-flex justify-content-end">
        <button className="btn btn-primary" onClick={submit} disabled={busy}>
          {busy ? <><span className="spinner-border spinner-border-sm me-2" />Uploading…</> : <><i className="bi bi-upload me-2" />Upload {files.length > 0 ? `${files.length} file${files.length > 1 ? "s" : ""}` : ""}</>}
        </button>
      </div>
    </div>
  );
}
