// THE DAEMON APPS, stage 2 (DAEMONS spec 2026-12-14-daemon-apps-suite-design.md, section 8; plan stage 2): who a daemon
// may work for. MANIFOLD is the company (card A, the user 2026-12-14); CALLOW SCHOOL is the second employer, with its own
// staff and lane daemons taking a second job there (card E). Every name and rung is DRAFT.

export const EMPLOYERS = {
  manifold: { name: "MANIFOLD", work: "the lanes: tickets, reviews, releases" },
  callow: { name: "CALLOW SCHOOL", work: "teaching and marking" },
} as const;
export type Employer = keyof typeof EMPLOYERS;
/** the company every row belongs to when it names none: so every row written before stage 2 still reads */
export const DEFAULT_EMPLOYER: Employer = "manifold";
export const isEmployer = (v: unknown): v is Employer => typeof v === "string" && Object.hasOwn(EMPLOYERS, v);
/** the employer a row of the company log belongs to */
export const employerOf = (fields: Record<string, unknown>): Employer => (isEmployer(fields.employer) ? fields.employer : DEFAULT_EMPLOYER);

/** CALLOW SCHOOL's posts and its ladder, lowest first: earned by evidence (plan stages 3 and 4), granted by the user for now */
export const TEACHING_LADDER = ["student-teacher", "teacher", "head-of-floor"] as const;
export const POSTS = ["teacher", "marker"] as const;
export type Post = (typeof POSTS)[number];

/** a school day's name, Monday first (as a SHIFT's `days` holds them) */
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
