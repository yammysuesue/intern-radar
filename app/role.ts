import rules from "./biostat.json";
export function acceptsRole(job: {
  info?: string;
  reason?: string;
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
    !matches(rules.excluded, [job.info, job.reason, duty].join(" ")) &&
    matches(rules.title, job.title) &&
    !matches(rules.adjacent, job.title + " " + duty) &&
    matches(rules.work, duty) &&
    matches(rules.subject, duty)
  );
}

type Listing = Parameters<typeof acceptsRole>[0] & {
  review?: boolean;
  unverifiedSince?: string;
};

// Review of the link or work authorization is separate from subject fit.
export function showListing(job: Listing) {
  return acceptsRole(job) && (!job.review || job.cat === 1);
}

export function reviewLabel(job: Listing) {
  if (!acceptsRole(job)) return "Check role or eligibility";
  if (!job.review) return "";
  if (/404|expired link|page unavailable/i.test(job.reason || "")) return "Check opening";
  if (/CPT|OPT\b|authorization|visa|sponsor/i.test(job.reason || "")) return "Check eligibility";
  return "Needs review";
}
