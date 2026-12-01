"use client";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

export default function Navbar() {
  const { data } = useSession();
  const role = data?.user?.role;
  return (
    <nav className="navbar navbar-expand-md hl-nav">
      <div className="container">
        <Link href="/" className="navbar-brand hl-brand">◎ HireLens</Link>
        {data?.user && (
          <>
            <div className="navbar-nav me-auto gap-2">
              <Link className="nav-link" href="/jobs">Jobs</Link>
              <Link className="nav-link" href="/resumes">Resumes</Link>
              <Link className="nav-link" href="/ask">Ask</Link>
              {role === "ADMIN" && <Link className="nav-link" href="/admin/users">Users</Link>}
            </div>
            <span className="me-3 small text-muted">{data.user.name} · {role?.replace("_", " ")}</span>
            <button className="btn btn-sm btn-outline-primary" onClick={() => signOut({ callbackUrl: "/login" })}>Sign out</button>
          </>
        )}
      </div>
    </nav>
  );
}
