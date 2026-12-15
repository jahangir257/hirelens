"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";

/* ---------- Toasts ---------- */
type ToastType = "success" | "danger" | "info";
type Toast = { id: number; type: ToastType; msg: string };
const ToastCtx = createContext<(type: ToastType, msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((type: ToastType, msg: string) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, type, msg }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4500);
  }, []);
  const icon = { success: "bi-check-circle-fill", danger: "bi-exclamation-triangle-fill", info: "bi-info-circle-fill" };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="hl-toasts" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`hl-toast hl-toast-${t.type}`}><i className={`bi ${icon[t.type]}`} /> <span>{t.msg}</span></div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, title, onClose, children, footer, size = "md" }: {
  open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; size?: "sm" | "md" | "lg";
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="hl-modal-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`hl-modal hl-modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="hl-modal-head"><h5 className="mb-0">{title}</h5><button className="btn-close" onClick={onClose} aria-label="Close" /></div>
        <div className="hl-modal-body">{children}</div>
        {footer && <div className="hl-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = "Delete", busy, onConfirm, onClose }: {
  open: boolean; title: string; message: React.ReactNode; confirmLabel?: string; busy?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onClose} size="sm"
      footer={<>
        <button className="btn btn-light" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn btn-danger" onClick={onConfirm} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}{confirmLabel}</button>
      </>}>
      <div className="d-flex gap-3"><div className="hl-warn-icon"><i className="bi bi-exclamation-triangle" /></div><div>{message}</div></div>
    </Modal>
  );
}

/* ---------- Custom dropdown (replaces the native <select>) ---------- */
export type DropdownOption = { value: string; label: string; hint?: string; icon?: string };

export function Dropdown({ value, options, onChange, ariaLabel, placeholder = "Select…", icon, className = "", disabled, invalid, block }: {
  value: string; options: DropdownOption[]; onChange: (v: string) => void; ariaLabel: string; placeholder?: string; icon?: string;
  className?: string; disabled?: boolean; invalid?: boolean; block?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.findIndex((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);
  useEffect(() => { if (open) (list.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" }); }, [open, active]);

  const openMenu = () => { if (disabled) return; setActive(Math.max(0, selected)); setOpen(true); };
  const pick = (i: number) => { const o = options[i]; if (o) onChange(o.value); setOpen(false); (root.current?.querySelector("button.hl-dd-btn") as HTMLElement | null)?.focus(); };

  function onKey(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) { const i = options.findIndex((o, k) => k > active && o.label.toLowerCase().startsWith(e.key.toLowerCase())); const j = i >= 0 ? i : options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase())); if (j >= 0) setActive(j); }
  }

  const cur = options[selected];
  return (
    <div ref={root} className={`hl-dd ${block ? "hl-dd-block" : ""} ${className}`} onKeyDown={onKey}>
      <button type="button" className={`hl-dd-btn ${open ? "open" : ""} ${invalid ? "is-invalid" : ""}`} disabled={disabled} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} onClick={() => (open ? setOpen(false) : openMenu())}>
        {(cur?.icon || icon) && <i className={`bi ${cur?.icon || icon} hl-dd-ico`} />}
        <span className={`hl-dd-label ${cur ? "" : "placeholder"}`}>{cur ? cur.label : placeholder}</span>
        <i className={`bi bi-chevron-${open ? "up" : "down"} hl-dd-caret`} />
      </button>
      {open && (
        <ul ref={list} id={`${id}-list`} className="hl-dd-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} className={`hl-dd-item ${i === active ? "active" : ""} ${o.value === value ? "selected" : ""}`} onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i)}>
              {o.icon && <i className={`bi ${o.icon} hl-dd-ico`} />}
              <span className="flex-grow-1"><span className="d-block">{o.label}</span>{o.hint && <small className="text-muted">{o.hint}</small>}</span>
              {o.value === value && <i className="bi bi-check2 hl-dd-check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Small pieces ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="hl-page-head">
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {actions && <div className="d-flex gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return <div className="hl-avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials}</div>;
}

export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const color = score >= 75 ? "#1fa971" : score >= 50 ? "#00ABE4" : "#f0a020";
  return (
    <div className="hl-ring" style={{ width: size, height: size, ["--p" as string]: score, ["--c" as string]: color } as React.CSSProperties}>
      <span style={{ fontSize: size * 0.3 }}>{Math.round(score)}</span>
    </div>
  );
}

const STATUS: Record<string, [string, string]> = {
  READY: ["success", "Ready"], PENDING: ["secondary", "Pending"], PROCESSING: ["info", "Processing"], FAILED: ["danger", "Failed"],
};
export function StatusBadge({ status }: { status: string }) {
  const [c, label] = STATUS[status] || ["secondary", status];
  return <span className={`badge rounded-pill text-bg-${c}`}>{status === "PROCESSING" && <span className="spinner-border spinner-border-sm me-1" style={{ width: 10, height: 10 }} />}{label}</span>;
}

export const DECISION: Record<string, { label: string; color: string; icon: string }> = {
  SHORTLISTED: { label: "Shortlisted", color: "success", icon: "bi-star-fill" },
  ON_HOLD: { label: "On hold", color: "warning", icon: "bi-pause-circle-fill" },
  NOT_PROCEEDING: { label: "Not proceeding", color: "secondary", icon: "bi-dash-circle-fill" },
};
export function DecisionBadge({ decision }: { decision: string }) {
  const d = DECISION[decision];
  return <span className={`badge rounded-pill text-bg-${d.color}`}><i className={`bi ${d.icon} me-1`} />{d.label}</span>;
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="hl-empty"><i className={`bi ${icon}`} /><h5>{title}</h5>{text && <p>{text}</p>}{action}</div>
  );
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return <div className="hl-empty"><div className="spinner-border primary-loader" /><p className="mt-3 mb-0">{text}</p></div>;
}

export function FieldError({ msg }: { msg?: string }) {
  return msg ? <div className="hl-field-error"><i className="bi bi-exclamation-circle me-1" />{msg}</div> : null;
}

export { fmtDate } from "@/lib/format";
