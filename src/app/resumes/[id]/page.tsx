import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Avatar, DecisionBadge, StatusBadge } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ResumeView({ params }: { params: { id: string } }) {
  const r = await prisma.resume.findUnique({
    where: { id: params.id },
    include: { jobLinks: { include: { job: { select: { id: true, title: true } } } }, matches: { include: { job: { select: { id: true, title: true } } } } },
  });
  if (!r) notFound();
  const name = r.candidateName || r.fileName;
  return (
    <>
      <Link href="/resumes" className="text-muted"><i className="bi bi-arrow-left me-1" />Resumes</Link>
      <div className="row g-3 mt-1">
        <div className="col-lg-8">
          <div className="hl-card hl-card-pad">
            <div className="d-flex align-items-center gap-3 mb-3"><Avatar name={name} size={56} />
              <div><h2 className="mb-0">{name}</h2><div className="text-muted">{r.headline} {r.email && `· ${r.email}`}</div></div></div>
            <div className="mb-3">{r.skills.map((s) => <span key={s} className="hl-skill">{s}</span>)}</div>
            <hr />
            <pre className="mb-0" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{r.rawText}</pre>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="hl-card hl-card-pad mb-3">
            <h5>Details</h5>
            <div className="d-flex justify-content-between"><span className="text-muted">Status</span><StatusBadge status={r.status} /></div>
            <div className="d-flex justify-content-between mt-2"><span className="text-muted">File</span><span className="text-truncate ms-3">{r.fileName}</span></div>
            <div className="d-flex justify-content-between mt-2"><span className="text-muted">Added</span><span>{fmtDate(r.createdAt)}</span></div>
          </div>
          <div className="hl-card hl-card-pad">
            <h5>Jobs</h5>
            {r.jobLinks.length === 0 && <p className="text-muted mb-0">Not added to any job.</p>}
            {r.jobLinks.map((l) => {
              const m = r.matches.find((x) => x.jobId === l.jobId);
              return (
                <Link key={l.id} href={`/jobs/${l.job.id}`} className="d-flex justify-content-between align-items-center py-2 border-top text-reset">
                  <span>{l.job.title}</span>
                  <span className="d-flex gap-2 align-items-center">{m && <span className="hl-chip">{Math.round(m.score)}</span>}{m?.decision && <DecisionBadge decision={m.decision} />}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
