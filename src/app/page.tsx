import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Avatar, ScoreRing } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getServerSession(authOptions);
  const [resumes, ready, jobs, shortlisted, recentJobs, recentShort] = await Promise.all([
    prisma.resume.count(),
    prisma.resume.count({ where: { status: "READY" } }),
    prisma.job.count(),
    prisma.match.count({ where: { decision: "SHORTLISTED" } }),
    prisma.job.findMany({ take: 5, orderBy: { createdAt: "desc" }, select: { id: true, title: true, createdAt: true, _count: { select: { applicants: true, matches: true } } } }),
    prisma.match.findMany({
      where: { decision: "SHORTLISTED" }, take: 6, orderBy: { decidedAt: "desc" },
      select: { id: true, score: true, decidedByName: true, job: { select: { id: true, title: true } }, resume: { select: { id: true, candidateName: true, fileName: true } } },
    }),
  ]);
  const stats = [
    { label: "Resumes", n: resumes, icon: "bi-file-earmark-person" },
    { label: "Indexed & ready", n: ready, icon: "bi-check2-circle" },
    { label: "Jobs", n: jobs, icon: "bi-briefcase" },
    { label: "Shortlisted", n: shortlisted, icon: "bi-star" },
  ];
  return (
    <>
      <div className="hl-hero mb-4">
        <h1 className="mb-1" style={{ fontSize: "1.9rem" }}>Welcome back, {session?.user?.name?.split(" ")[0]}</h1>
        <p className="mb-3 opacity-75">Add resumes to a job, rank them with cited evidence, and record your decisions.</p>
        <div className="d-flex gap-2 flex-wrap">
          <Link href="/jobs" className="btn btn-light"><i className="bi bi-briefcase me-2" />Open jobs</Link>
          <Link href="/resumes" className="btn btn-outline-light"><i className="bi bi-upload me-2" />Upload resumes</Link>
          <Link href="/ask" className="btn btn-outline-light"><i className="bi bi-chat-dots me-2" />Ask AI</Link>
        </div>
      </div>

      <div className="row g-3 mb-4">
        {stats.map((s) => (
          <div className="col-6 col-lg-3" key={s.label}>
            <div className="hl-card hl-stat"><div className="ico"><i className={`bi ${s.icon}`} /></div><div><div className="num">{s.n}</div><div className="text-muted">{s.label}</div></div></div>
          </div>
        ))}
      </div>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="hl-card hl-card-pad h-100">
            <div className="d-flex justify-content-between mb-2"><h5 className="mb-0">Recent jobs</h5><Link className="btn-link" href="/jobs">View all</Link></div>
            {recentJobs.length === 0 && <p className="text-muted mb-0">No jobs yet.</p>}
            {recentJobs.map((j) => (
              <Link key={j.id} href={`/jobs/${j.id}`} className="d-flex justify-content-between align-items-center py-2 border-top text-reset">
                <div><div>{j.title}</div><small className="text-muted">{fmtDate(j.createdAt)}</small></div>
                <div className="d-flex gap-2"><span className="hl-chip"><i className="bi bi-people" />{j._count.applicants}</span><span className="hl-chip"><i className="bi bi-bar-chart" />{j._count.matches}</span></div>
              </Link>
            ))}
          </div>
        </div>
        <div className="col-lg-6">
          <div className="hl-card hl-card-pad h-100">
            <h5 className="mb-2">Recently shortlisted</h5>
            {recentShort.length === 0 && <p className="text-muted mb-0">Nobody shortlisted yet. Rank a job and review candidates.</p>}
            {recentShort.map((m) => (
              <Link key={m.id} href={`/jobs/${m.job.id}`} className="d-flex align-items-center gap-3 py-2 border-top text-reset">
                <Avatar name={m.resume.candidateName || m.resume.fileName} size={36} />
                <div className="flex-grow-1"><div>{m.resume.candidateName || m.resume.fileName}</div><small className="text-muted">{m.job.title}</small></div>
                <ScoreRing score={m.score} size={40} />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
