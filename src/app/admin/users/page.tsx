"use client";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { api, firstErrors, json } from "@/lib/client";
import { userSchema } from "@/lib/schemas";
import {
  ConfirmModal,
  Dropdown,
  Empty,
  FieldError,
  Loading,
  Modal,
  PageHeader,
  fmtDate,
  useToast,
} from "@/components/ui";

type U = {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
};
const blank = { name: "", email: "", password: "", role: "HR" };

export default function Users() {
  const toast = useToast();
  const { data } = useSession();
  const [users, setUsers] = useState<U[] | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<U | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers((await api<{ users: U[] }>("/api/users")).users);
    } catch (e) {
      toast("danger", (e as Error).message);
      setUsers([]);
    }
  }, [toast]);
  useEffect(() => {
    load();
  }, [load]);

  if (data && data.user.role !== "ADMIN")
    return (
      <div className="alert alert-warning">
        This page is for administrators only.
      </div>
    );

  async function create() {
    const v = userSchema.safeParse(f);
    if (!v.success) return setErrs(firstErrors(v.error.flatten().fieldErrors));
    setErrs({});
    setBusy(true);
    try {
      await api("/api/users", json(v.data));
      toast("success", "User created");
      setOpen(false);
      setF(blank);
      load();
    } catch (e) {
      setErrs(firstErrors(e));
      toast("danger", (e as Error).message);
    }
    setBusy(false);
  }
  async function remove() {
    if (!del) return;
    setBusy(true);
    try {
      await api(`/api/users?id=${del.id}`, { method: "DELETE" });
      toast("success", "User deleted");
      setDel(null);
      load();
    } catch (e) {
      toast("danger", (e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Manage who can access HireLens and what they can do."
        actions={
          <button
            className="btn btn-primary"
            onClick={() => {
              setErrs({});
              setOpen(true);
            }}
          >
            <i className="bi bi-person-plus me-2" />
            Add user
          </button>
        }
      />
      <div className="hl-card hl-card-pad">
        {!users ? (
          <Loading />
        ) : users.length === 0 ? (
          <Empty icon="bi-people" title="No users" />
        ) : (
          <div className="table-responsive">
            <table className="table hl-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <span className="hl-chip">
                        {u.role.replace("_", " ")}
                      </span>
                    </td>
                    <td className="text-muted small">{fmtDate(u.createdAt)}</td>
                    <td className="text-end">
                      {u.id !== data?.user.id && (
                        <button
                          className="btn btn-sm btn-light text-danger"
                          onClick={() => setDel(u)}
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
        open={open}
        title="Add user"
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn btn-light" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={create}
              disabled={busy}
            >
              {busy && (
                <span className="spinner-border spinner-border-sm me-2" />
              )}
              Create user
            </button>
          </>
        }
      >
        {(["name", "email", "password"] as const).map((k) => (
          <div className="mb-3" key={k}>
            <label className="form-label text-capitalize">{k}</label>
            <input
              className={`form-control ${errs[k] ? "is-invalid" : ""}`}
              type={
                k === "password" ? "password" : k === "email" ? "email" : "text"
              }
              value={f[k]}
              onChange={(e) => setF({ ...f, [k]: e.target.value })}
            />
            <FieldError msg={errs[k]} />
          </div>
        ))}
        <label className="form-label">Role</label>
        <Dropdown
          ariaLabel="Role"
          block
          value={f.role}
          onChange={(v) => setF({ ...f, role: v })}
          invalid={!!errs.role}
          options={[
            { value: "ADMIN", label: "Admin", hint: "Everything" },
            { value: "HR", label: "HR", hint: "Upload, create jobs, rank, decide" },
            { value: "HIRING_MANAGER", label: "Hiring Manager", hint: "View, rank, decide" },
          ]}
        />
        <FieldError msg={errs.role} />
      </Modal>
      <ConfirmModal
        open={!!del}
        title="Delete user?"
        busy={busy}
        onClose={() => setDel(null)}
        onConfirm={remove}
        message={
          <>
            Delete <strong>{del?.name}</strong> ({del?.email})? They will no
            longer be able to sign in.
          </>
        }
      />
    </>
  );
}
