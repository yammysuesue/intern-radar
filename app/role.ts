import rules from "./biostat.json";
export function acceptsRole(job: {
  cat: number;
  title: string;
  duties?: string;
  url: string;
}) {
  if (job.cat !== 1) return true;
  const duty = job.duties || "";
  const matches = (pattern: string, s: string) =>
    new RegExp(pattern, "i").test(s);
  return (
    !job.url.includes("3743990016994841") &&
    matches(rules.title, job.title) &&
    !matches(rules.adjacent, job.title + " " + duty) &&
    matches(rules.work, duty) &&
    matches(rules.subject, duty)
  );
}
