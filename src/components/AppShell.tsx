"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { Avatar } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", icon: "bi-grid-1x2" },
  { href: "/jobs", label: "Jobs", icon: "bi-briefcase" },
  { href: "/resumes", label: "Resumes", icon: "bi-file-earmark-person" },
  { href: "/ask", label: "Ask AI", icon: "bi-chat-dots" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data } = useSession();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  if (path === "/login") return <>{children}</>;

  const items = data?.user?.role === "ADMIN" ? [...NAV, { href: "/admin/users", label: "Users", icon: "bi-people" }] : NAV;
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

  return (
    <div className="hl-shell">
      <aside className={`hl-sidebar ${open ? "open" : ""}`}>
        <Link href="/" className="hl-logo">
          <span className="hl-logo-mark">
            <i className="bi bi-bullseye" />
          </span>
          <div className="logotextouter">
            <span className="logotext">HireLens</span>
            <p>By Webguru Infosystems</p>
          </div>
        </Link>
        <nav className="hl-nav-list">
          {items.map((n) => (
            <Link key={n.href} href={n.href} className={`hl-nav-item ${active(n.href) ? "active" : ""}`}>
              <i className={`bi ${n.icon}`} /> {n.label}
            </Link>
          ))}
        </nav>
        {data?.user && (
          <div className="hl-user">
            <Avatar name={data.user.name || "U"} size={36} />
            <div className="flex-grow-1 text-truncate">
              <div className="fw-semibold text-truncate">{data.user.name}</div>
              <small className="text-muted">{data.user.role.replace("_", " ").toLowerCase()}</small>
            </div>
            <button className="btn btn-sm btn-light" title="Sign out" onClick={() => signOut({ callbackUrl: "/login" })}><i className="bi bi-box-arrow-right" /></button>
          </div>
        )}
      </aside>
      {open && <div className="hl-scrim" onClick={() => setOpen(false)} />}
      <div className="hl-main">
        <header className="hl-topbar">
          <button className="btn btn-light" onClick={() => setOpen(true)} aria-label="Menu"><i className="bi bi-list" /></button>
          <span className="hl-logo ms-2">HireLens</span>
        </header>
        <div className="hl-content">{children}</div>
      </div>
    </div>
  );
}
