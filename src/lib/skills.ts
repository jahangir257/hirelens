/**
 * Deterministic skill + experience matching.
 * Everything here is pure (no DB / network) so results are reproducible and testable.
 */

/** A candidate is "matched" when they cover at least this share of the job's required skills. */
export const MATCH_MIN_COVERAGE = 0.5;

export type SkillReq = { name: string; aliases: string[] };
export type JobRequirements = { required: SkillReq[]; preferred: SkillReq[]; minYears: number | null };

/* ------------------------------------------------------------------ */
/* Skill dictionary: canonical name -> aliases (all lower-case)        */
/* ------------------------------------------------------------------ */
const DICT: Record<string, string[]> = {
  JavaScript: ["js", "ecmascript", "es6"],
  TypeScript: ["ts"],
  Python: [],
  Java: [],
  "C++": ["cpp"],
  "C#": ["csharp", "c sharp"],
  C: [],
  Go: ["golang"],
  Rust: [],
  PHP: [],
  Ruby: [],
  Swift: [],
  Kotlin: [],
  Scala: [],
  R: [],
  SQL: [],
  "HTML": ["html5"],
  "CSS": ["css3"],
  Sass: ["scss"],
  Tailwind: ["tailwind css", "tailwindcss"],
  Bootstrap: [],
  React: ["react.js", "reactjs"],
  "Next.js": ["nextjs", "next js"],
  Vue: ["vue.js", "vuejs"],
  Angular: ["angularjs"],
  Svelte: [],
  Redux: [],
  "Node.js": ["nodejs", "node js", "node"],
  Express: ["express.js", "expressjs"],
  NestJS: ["nest.js"],
  Django: [],
  Flask: [],
  FastAPI: [],
  "Spring Boot": ["springboot", "spring"],
  ".NET": ["dotnet", "asp.net"],
  Laravel: [],
  "Ruby on Rails": ["rails"],
  GraphQL: [],
  "REST API": ["rest", "restful", "rest apis", "restful api", "restful apis"],
  gRPC: [],
  PostgreSQL: ["postgres", "psql"],
  MySQL: [],
  MongoDB: ["mongo"],
  Redis: [],
  SQLite: [],
  "SQL Server": ["mssql", "ms sql"],
  Oracle: [],
  Elasticsearch: ["elastic search", "opensearch"],
  Kafka: ["apache kafka"],
  RabbitMQ: [],
  Prisma: [],
  Mongoose: [],
  Sequelize: [],
  pgvector: [],
  "Vector Search": ["vector database", "vector databases", "vector db", "semantic search", "embeddings"],
  RAG: ["retrieval augmented generation", "retrieval-augmented generation"],
  LLM: ["llms", "large language model", "large language models"],
  "Machine Learning": ["ml"],
  "Deep Learning": [],
  NLP: ["natural language processing"],
  "Computer Vision": [],
  TensorFlow: [],
  PyTorch: [],
  "scikit-learn": ["sklearn", "scikit learn"],
  Pandas: [],
  NumPy: [],
  Spark: ["pyspark", "apache spark"],
  Hadoop: [],
  Airflow: [],
  "Power BI": ["powerbi"],
  Tableau: [],
  Excel: [],
  AWS: ["amazon web services"],
  Azure: [],
  GCP: ["google cloud", "google cloud platform"],
  Docker: [],
  Kubernetes: ["k8s"],
  Terraform: [],
  Ansible: [],
  Jenkins: [],
  "CI/CD": ["cicd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment"],
  "GitHub Actions": [],
  Git: [],
  GitHub: [],
  Linux: [],
  Nginx: [],
  "Microservices": ["microservice"],
  Jest: [],
  Cypress: [],
  Selenium: [],
  Playwright: [],
  "Unit Testing": ["unit tests", "unit test"],
  Agile: [],
  Scrum: [],
  Jira: [],
  Figma: [],
  "React Native": [],
  Flutter: [],
  Android: [],
  iOS: [],
  Firebase: [],
  Supabase: [],
  Stripe: [],
  Razorpay: [],
  WebSockets: ["websocket", "socket.io"],
  OAuth: ["oauth2", "oauth 2.0"],
  JWT: [],
  SEO: [],
  "Salesforce": [],
  "SAP": [],
  "Communication": ["communication skills"],
  "Leadership": [],
  "Project Management": [],
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches `term` as a whole token (so "java" never matches "javascript", "c" never matches "cat"). */
function termRegex(term: string, flags = "i") {
  return new RegExp(`(?<![A-Za-z0-9+#]|[A-Za-z0-9]\\.)${esc(term).replace(/\s+/g, "\\s+")}(?![A-Za-z0-9]|\\+\\+|#)`, flags);
}

const LIST_BEFORE = /[,/|•·;:()]\s*$/;
const LIST_AFTER = /^\s*[,/|•·;()]/;

/**
 * Terms that are also ordinary words/letters need context:
 *  - "strict": Go / R / C must be capitalised AND sit in a skills-style list ("Python, Go, SQL") or be followed by "programming/language".
 *  - "cap": React / Excel / Express / Spark / Swift / Flask must be capitalised, or sit in a list.
 */
const STRICT = new Set(["go", "r", "c"]);
const CAP = new Set(["react", "excel", "express", "spark", "swift", "flask"]);

function contextIndex(text: string, term: string, strict: boolean): number {
  const re = termRegex(term, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const word = m[0];
    const capitalised = word[0] !== word[0].toLowerCase();
    const before = text.slice(Math.max(0, m.index - 4), m.index);
    const after = text.slice(m.index + word.length, m.index + word.length + 16);
    const inList = LIST_BEFORE.test(before) || LIST_AFTER.test(after) || /^\s+(?:programming|language|lang)\b/i.test(after);
    if (strict ? capitalised && inList : capitalised || inList) return m.index;
  }
  return -1;
}

/** Aliases that are common English words get extra context rules. */
function ambiguousAlias(text: string, t: string): number {
  if (t === "node") {
    // plain "Node" counts only when listed among skills / next to JS frameworks (not "data node", "node of a tree")
    const re = /(?<![A-Za-z0-9])Node(?![A-Za-z0-9.])/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 24), m.index);
      const after = text.slice(m.index + 4, m.index + 24);
      if (LIST_BEFORE.test(before.slice(-4)) || LIST_AFTER.test(after) || /(?:Express|React|Mongo\w*|JavaScript|TypeScript|npm|REST)\s*[,/&+]?\s*$/i.test(before) || /^\s*(?:\+|and|&)\s*(?:Express|React|Mongo)/i.test(after)) return m.index;
    }
    return -1;
  }
  if (t === "spring") return /Spring\s+(?:Boot|MVC|Framework|Cloud|Security|Data)/i.exec(text)?.index ?? -1;
  if (t === "rest") return /\bREST(?:ful)?\b/.exec(text)?.index ?? -1; // upper-case REST only
  if (t === "ml") return /\bML\b/.exec(text)?.index ?? -1;
  if (t === "rails") return /\b(?:Ruby\s+on\s+)?Rails\b/.exec(text)?.index ?? -1;
  return -1;
}

const ALIAS_RULES = new Set(["node", "spring", "rest", "ml", "rails"]);

/** Index of the first occurrence of the skill (name or any alias) in text, or -1. */
export function findSkill(text: string, skill: SkillReq): number {
  const terms = Array.from(new Set([skill.name, ...skill.aliases].map((t) => t.toLowerCase().trim()).filter(Boolean)));
  let best = -1;
  for (const t of terms) {
    const idx = ALIAS_RULES.has(t) ? ambiguousAlias(text, t)
      : STRICT.has(t) ? contextIndex(text, t, true)
      : CAP.has(t) ? contextIndex(text, t, false)
      : (() => { const m = termRegex(t).exec(text); return m ? m.index : -1; })();
    if (idx >= 0 && (best < 0 || idx < best)) best = idx;
  }
  return best;
}

/** Case-insensitive known-skill lookup: user/LLM text -> canonical dictionary entry. */
const DICT_LOOKUP = new Map<string, SkillReq>();
for (const [name, aliases] of Object.entries(DICT)) {
  const req = { name, aliases };
  DICT_LOOKUP.set(name.toLowerCase(), req);
  for (const a of aliases) if (!DICT_LOOKUP.has(a)) DICT_LOOKUP.set(a, req);
}
export const lookupSkill = (s: string) => DICT_LOOKUP.get(s.toLowerCase().trim());

/** Fallback / validator: skills from the dictionary that literally appear in the job text. */
export function skillsFromDictionary(jdText: string): SkillReq[] {
  return Object.entries(DICT)
    .map(([name, aliases]) => ({ name, aliases }))
    .filter((s) => findSkill(jdText, s) >= 0);
}

/* ------------------------------------------------------------------ */
/* Job requirements                                                    */
/* ------------------------------------------------------------------ */

/** "3+ years", "minimum of 5 years", "2-4 years", "at least 3 yrs" -> the minimum (lower bound). */
export function parseMinYears(jd: string): number | null {
  const text = jd.replace(/–|—/g, "-");
  const cands: number[] = [];
  const re = /(\d{1,2}(?:\.\d)?)\s*(?:\+|plus)?\s*(?:-\s*(\d{1,2}(?:\.\d)?)\s*)?(?:years?|yrs?)\b(?:\s*(?:of|')?\s*(?:[a-z.+#/ -]{0,40}?)\s*(?:experience|exp\b))?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const ctx = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 60).toLowerCase();
    if (!/experience|exp\b|worked|working|background|track record|minimum|at least|required|requirement/.test(ctx)) continue;
    if (/years? old|year-old|per year|a year|yearly|annual|since \d/.test(ctx) && !/experience/.test(ctx)) continue;
    const lo = Number(m[1]);
    if (lo > 0 && lo <= 40) cands.push(lo);
  }
  if (!cands.length) {
    // "fresher", "entry level", "no experience required"
    return /fresher|entry[- ]level|no (?:prior )?experience/i.test(jd) ? 0 : null;
  }
  // Overall requirement is usually the largest "X years of experience" figure stated without a specific skill; take the max.
  return Math.max(...cands);
}

const NICE = /nice[\s-]*to[\s-]*have|good[\s-]*to[\s-]*have|preferred|bonus|a\s+plus|optional|desirable|added\s+advantage|would\s+be\s+(?:a\s+)?(?:plus|great|an advantage)/i;
const MUST_HEAD = /^\s*(?:#+\s*)?(?:requirements?|must[\s-]*have|qualifications?|required|responsibilities|what\s+you(?:'|’)ll\s+(?:do|need)|about|skills\s+required|key\s+skills)\b/i;

/** Splits the job text into the "must" part and the "nice to have" part (a paragraph/section that starts with a nice-to-have marker). */
export function splitPreferred(jd: string): { must: string; nice: string } {
  const must: string[] = [];
  const nice: string[] = [];
  let inNice = false;
  for (const line of jd.replace(/\r/g, "").split("\n")) {
    const l = line.trim();
    if (!l) { inNice = false; must.push(line); continue; }
    if (MUST_HEAD.test(l) && !NICE.test(l)) inNice = false;
    if (NICE.test(l) && (l.length < 60 || /^\s*(?:[-*•]\s*)?(?:nice|good|preferred|bonus|optional|desirable)/i.test(l))) inNice = true;
    (inNice ? nice : must).push(line);
  }
  return { must: must.join("\n"), nice: nice.join("\n") };
}

type LLMReqs = { required?: unknown; preferred?: unknown; minYears?: unknown };

function cleanReqs(list: unknown, jd: string): SkillReq[] {
  if (!Array.isArray(list)) return [];
  const out: SkillReq[] = [];
  const seen = new Set<string>();
  for (const item of list.slice(0, 40)) {
    const o = (typeof item === "string" ? { name: item } : item) as { name?: unknown; aliases?: unknown };
    const name = String(o?.name ?? "").trim();
    if (!name || name.length > 40) continue;
    const known = lookupSkill(name);
    const aliases = Array.from(new Set([
      ...(known?.aliases ?? []),
      ...(known && known.name.toLowerCase() !== name.toLowerCase() ? [known.name.toLowerCase()] : []),
      ...(Array.isArray(o?.aliases) ? (o.aliases as unknown[]).map((a) => String(a).trim().toLowerCase()).filter((a) => a && a.length <= 40) : []),
    ])).filter((a) => a !== name.toLowerCase());
    const req: SkillReq = { name: known?.name ?? name, aliases };
    // validation: the skill (or an alias) must really be written in the job text -> no hallucinated requirements
    if (findSkill(jd, req) < 0) continue;
    const key = req.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(req);
  }
  return out;
}

/**
 * Builds the requirement set. `llm` is the (optional) JSON from the model; every item is validated
 * against the job text, and the dictionary scan is used when the model is unavailable.
 */
export function buildRequirements(jobText: string, llm: LLMReqs | null): JobRequirements {
  let required = cleanReqs(llm?.required, jobText);
  let preferred = cleanReqs(llm?.preferred, jobText).filter((p) => !required.some((r) => r.name === p.name));
  if (!required.length) {
    const dict = skillsFromDictionary(jobText);
    required = dict.filter((d) => !preferred.some((p) => p.name === d.name));
  }
  // a skill that is only ever mentioned under a "nice to have / preferred / bonus" heading is not mandatory
  const { must, nice } = splitPreferred(jobText);
  if (nice) {
    const demote = required.filter((r) => findSkill(nice, r) >= 0 && findSkill(must, r) < 0);
    if (demote.length && demote.length < required.length) {
      required = required.filter((r) => !demote.includes(r));
      preferred = [...preferred, ...demote.filter((d) => !preferred.some((p) => p.name === d.name))];
    }
  }
  let minYears = parseMinYears(jobText);
  const llmYears = Number(llm?.minYears);
  // trust the model's number only when that exact figure is written in the job text
  if (minYears === null && Number.isFinite(llmYears) && llmYears > 0 && llmYears <= 40 && new RegExp(`\\b${llmYears}\\b`).test(jobText)) minYears = llmYears;
  return { required, preferred, minYears };
}

/* ------------------------------------------------------------------ */
/* Experience                                                          */
/* ------------------------------------------------------------------ */
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MON = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE = `(?:${MON}\\.?,?\\s*(?:'|’)?\\d{2,4}|\\d{1,2}\\s*[/.-]\\s*(?:19|20)\\d{2}|(?:19|20)\\d{2})`;
const PRESENT = "(?:present|current|currently|now|till\\s*date|to\\s*date|ongoing|today)";
const RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|until|till)\\s*(${DATE}|${PRESENT})`, "gi");

type Pt = { y: number; m: number | null };
function parseDate(s: string, now: Date): Pt | "present" | null {
  const t = s.trim().toLowerCase();
  if (new RegExp(`^${PRESENT}$`).test(t)) return "present";
  let m = /^([a-z]+)\.?,?\s*(?:'|’)?(\d{2,4})$/.exec(t);
  if (m) {
    const mon = MONTHS[m[1].slice(0, 4) === "sept" ? "sept" : m[1].slice(0, 3)];
    let y = Number(m[2]);
    if (y < 100) y += y > (now.getFullYear() % 100) + 1 ? 1900 : 2000;
    return mon ? { y, m: mon } : null;
  }
  m = /^(\d{1,2})\s*[/.-]\s*((?:19|20)\d{2})$/.exec(t);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? { y: Number(m[2]), m: Number(m[1]) } : null;
  m = /^((?:19|20)\d{2})$/.exec(t);
  return m ? { y: Number(m[1]), m: null } : null;
}

const HEAD_EXP = /^\s*(?:(?:professional|work|relevant|industry|employment|internship)s?\s+)*(?:experience|history|employment)(?:\s+(?:history|summary))?\s*:?\s*$|^\s*(?:work\s+history|employment\s+history|career\s+(?:history|summary)|internships?)\s*:?\s*$/i;
const HEAD_OTHER = /^\s*(?:education(?:al)?(?:\s+(?:background|qualifications?))?|academic(?:s| background| qualifications?)?|projects?|personal projects|academic projects|skills|technical skills|key skills|core competencies|certifications?|courses|awards?|achievements?|publications?|languages|interests|hobbies|references|summary|profile|objective|about(?: me)?|declaration|training)\s*:?\s*$/i;

/** Text of the experience section(s); falls back to the whole resume minus education/projects blocks. */
export function experienceSection(raw: string): string {
  const lines = raw.replace(/\r/g, "").split("\n");
  const keep: string[] = [];
  let inExp = false;
  let sawExp = false;
  for (const line of lines) {
    const l = line.trim();
    if (l.length < 45 && HEAD_EXP.test(l)) { inExp = true; sawExp = true; continue; }
    if (l.length < 45 && HEAD_OTHER.test(l)) { inExp = false; continue; }
    if (inExp) keep.push(line);
  }
  if (sawExp) return keep.join("\n");
  // no explicit heading: drop education / projects blocks and use the rest
  const rest: string[] = [];
  let skip = false;
  for (const line of lines) {
    const l = line.trim();
    if (l.length < 45 && /^(?:education|academic|projects?|certifications?|courses|training)/i.test(l) && HEAD_OTHER.test(l)) { skip = true; continue; }
    if (l.length < 45 && /^(?:skills|technical skills|summary|profile|objective|experience)/i.test(l)) skip = false;
    if (!skip) rest.push(line);
  }
  return rest.join("\n");
}

/** Total months of work covered by date ranges (overlaps merged). */
export function monthsFromRanges(section: string, now = new Date()): number {
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const spans: [number, number][] = [];
  RANGE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RANGE.exec(section))) {
    const a = parseDate(m[1], now);
    const b = parseDate(m[2], now);
    if (!a || a === "present") continue;
    let sm = a.m, em: number | null = null, ey: number;
    if (b === "present") { ey = now.getFullYear(); em = now.getMonth() + 1; }
    else if (b) { ey = b.y; em = b.m; }
    else continue;
    // both months written -> the end month is worked in full ("Jan 2020 - Dec 2021" = 24 months)
    const inclusive = sm !== null && em !== null ? 1 : 0;
    // a year-only side borrows the month of the other side (so "Mar 2019 - 2022" = 3 yrs); otherwise January
    if (sm === null) sm = em ?? 1;
    if (em === null) em = a.m ?? 1;
    const s = a.y * 12 + (sm - 1);
    const e = ey * 12 + (em - 1) + inclusive;
    if (e < s || a.y < 1970 || s > nowIdx + 1 || e - s > 12 * 45) continue;
    spans.push([s, Math.min(e, nowIdx)]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const sp of spans) {
    if (!cur) cur = [...sp];
    else if (sp[0] <= cur[1]) cur[1] = Math.max(cur[1], sp[1]);
    else { total += cur[1] - cur[0]; cur = [...sp]; }
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

/** "5+ years of experience", "over 7 years' experience" written by the candidate. */
export function statedYears(raw: string): number {
  let best = 0;
  const re = /(?:over|more than|around|about|nearly|almost|total of|with)?\s*(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)(?:['’]s?)?\s*(?:of\s+)?(?:(?:professional|relevant|total|work|industry|hands-on|overall|software|development|it)\s+){0,3}experience/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const v = Number(m[1]);
    if (v > 0 && v <= 45) best = Math.max(best, v);
  }
  return best;
}

/** Years of professional experience, 1 decimal. Date ranges are authoritative; a stated figure can only raise it. */
export function experienceYears(raw: string, now = new Date()): number {
  const dated = monthsFromRanges(experienceSection(raw), now) / 12;
  return Math.round(Math.max(dated, statedYears(raw)) * 10) / 10;
}

/* ------------------------------------------------------------------ */
/* Candidate evaluation                                                */
/* ------------------------------------------------------------------ */
export type Evidence = { requirement: string; quote: string; verified: boolean };
export type Evaluation = {
  matchedSkills: string[];
  missingSkills: string[];
  preferredMatched: string[];
  coverage: number; // 0..1 of required skills present
  years: number;
  requiredYears: number | null;
  meetsExperience: boolean | null;
  skillScore: number; // 0..100
  score: number; // 0..100 final
  matched: boolean; // coverage >= MATCH_MIN_COVERAGE
  evidence: Evidence[];
  summary: string;
};

/** The sentence/line around an index, verbatim from the resume. */
function snippet(raw: string, idx: number): string {
  const start = Math.max(raw.lastIndexOf("\n", idx), raw.lastIndexOf(". ", idx) + 1, 0);
  let end = raw.indexOf("\n", idx);
  if (end < 0) end = raw.length;
  let q = raw.slice(start, end).trim();
  if (q.length > 220) {
    const rel = idx - start;
    const from = Math.max(0, rel - 90);
    q = raw.slice(start + from, start + from + 220).trim();
  }
  return q;
}

export function evaluateCandidate(raw: string, req: JobRequirements, now = new Date()): Evaluation {
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  const evidence: Evidence[] = [];
  for (const s of req.required) {
    const idx = findSkill(raw, s);
    if (idx >= 0) {
      matchedSkills.push(s.name);
      if (evidence.length < 8) evidence.push({ requirement: s.name, quote: snippet(raw, idx), verified: true });
    } else missingSkills.push(s.name);
  }
  const preferredMatched = req.preferred.filter((s) => findSkill(raw, s) >= 0).map((s) => s.name);
  const total = req.required.length;
  const coverage = total ? matchedSkills.length / total : 0;
  const skillScore = Math.round(coverage * 100);

  const years = experienceYears(raw, now);
  const requiredYears = req.minYears;
  const meetsExperience = requiredYears === null ? null : years >= requiredYears;
  // experience fit: full credit when the requirement is met, proportional otherwise
  const expFit = requiredYears === null || requiredYears === 0 ? 1 : Math.min(1, years / requiredYears);
  const score = requiredYears === null || requiredYears === 0 ? skillScore : Math.round(0.7 * skillScore + 0.3 * expFit * 100);

  const matched = coverage >= MATCH_MIN_COVERAGE;
  const yrs = `${years} yr${years === 1 ? "" : "s"}`;
  const parts = [`Matches ${matchedSkills.length} of ${total} required skills${matchedSkills.length ? ` (${matchedSkills.join(", ")})` : ""}.`];
  if (missingSkills.length) parts.push(`Missing: ${missingSkills.join(", ")}.`);
  parts.push(requiredYears === null ? `Experience: ${yrs}.` : `Experience: ${yrs} vs ${requiredYears}+ required — ${meetsExperience ? "meets" : "below"} the requirement.`);
  return { matchedSkills, missingSkills, preferredMatched, coverage, years, requiredYears, meetsExperience, skillScore, score, matched, evidence, summary: parts.join(" ") };
}
