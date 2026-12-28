# InternRadar

[Live dashboard](https://intern-radar-yz.blueblanket16.chatgpt.site)

Discover US internships open to PhD students in data science, biostatistics and AI/ML. Compare published pay and degree requirements, follow the original application links, and track progress from saved roles to interviews and offers.

![Guest dashboard with internship listings, compensation and filters](docs/Home.jpg)

[Job details and application tracking](docs/Detail.jpg) · [Screening logic](pipeline/scan.py) · [Test cases](pipeline/test_scan.py)

## Ask InternRadar

Open **Ask InternRadar** on the [dashboard](https://intern-radar-yz.blueblanket16.chatgpt.site) to try three workflows without signing in.

1. **Ask the catalog** — try “Data science roles with pay”. Check the interpreted filters and follow a result to its employer. The assistant supports one field at a time plus remote, pay and degree filters.
2. **Screen duties** — compare a clinical trial simulation project with a PK/PD modeling role. The assistant proposes a label. A separate [publication policy](app/role.ts) keeps eligibility and role evidence distinct.
3. **Evaluation** — inspect all 30 recorded predictions, including mistakes. Compare a small language model with deterministic rules and inspect per-class precision, recall and F1.

[Prompt and retrieval code](app/radar.mjs) · [Interface](app/RadarLab.tsx) · [Reproduce the evaluation](evaluation/README.md) · [Case-level results](evaluation/model.json)

### What the model adds

A constrained prompt returns a single label. The app validates that label, applies explicit filters and retrieves rows from the public feed. Job links, counts and pay come directly from those rows. The model has no write access or access to application history. On devices with an available browser LanguageModel, the interface uses on-device inference. Other devices show **Rules only** and can still inspect the offline model run.

| Development set | Rules | Qwen2.5 0.5B + rules |
| --- | ---: | ---: |
| Duty labels correct | 15/18 | 15/18 |
| Macro F1 | 0.831 | 0.831 |
| Exact query answers | 11/12 | 12/12 |

The model recognized a language-model search that the baseline missed. It added no net classification accuracy. Its raw role predictions were correct on only 7 of 18 examples, so explicit exclusions and review remain essential. These are synthetic development cases used during iteration. Performance on real postings and other models is unknown.

## How a listing reaches the dashboard

```mermaid
flowchart TD
  A[Employer boards and listing indexes] --> B[Python discovery and deduplication]
  B --> C[Check role, location, season and degree]
  C --> D[Verify employer listing]
  D --> E[Public catalog]
  E --> F[React and TypeScript dashboard]
  F --> G[Guest records in browser]
  F --> H[Signed-in records via Worker and D1]
```

A job that accepts a biostatistics degree can still be a poor match for a biostatistics search. The screening code checks titles and duties separately from degree eligibility. Pay ranges retain their published units, and the interface flags ambiguous pay periods.

## Using the dashboard

1. Choose a season and open a category to see all matching internships.
2. Click a title to review responsibilities and pay details. **Apply** opens the employer’s website.
3. Click **Applied** after submitting an application. Use **Undo** to reverse an accidental change.
4. Track progress in **My applications**. Guest records stay in the browser. Signed-in users can sync their own records across devices.

## Try it locally

Use Node.js 22.13+ and Python 3.11+. From a new checkout, initialize the local manifest and database once.

```sh
npm ci
node -e "require('fs').copyFileSync('.openai/hosting.example.json','.openai/hosting.json',1)"
npm run build
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_records.sql
npm run dev
```

To test the eligibility rules independently, run the following from the repository root.

```sh
python -B pipeline/test_scan.py
```

## Architecture

React and TypeScript on Vinext with a Cloudflare Worker and D1. Browser guests use localStorage. Production account records use the trusted identity injected by Sites, keyed by the site-specific ID with optimistic version checks. Never expose the Worker directly with client-supplied identity headers. A private deployment can curate the public job catalog. Only public job fields cross the boundary.

## Development

Use Node 22 and Python 3.11+. Run npm ci and npm run dev. For local development create .openai/hosting.json with a new Sites project_id and d1 set to DB, build, then run the local D1 migration from drizzle/0000_records.sql with Wrangler. Set app/config.ts to your own public origin and replace private.example.com in app/api/feed/route.ts with your private origin. Deploy personal=true ONLY behind owner-only Sites authentication. Use the same randomly generated FEED_KEY in the two hosted secret stores. Never commit credentials. Hosted identity and feed writes require configured services. Offline guest testing uses the bundled catalog.

## Discovery and quality

Run python3 pipeline/test_scan.py and python3 pipeline/scan.py 2027. The scanner produces a proposed catalog and a separate review queue. Some companies change board identifiers or use a different ATS. Consult stderr and check each job directly. Listings are snapshots and may close at any time. Company marks belong to their owners.

## Scheduled catalog update

The linked Sites task can read the current public /api/feed JSON. Validate additions on official company pages, including Workday canApply or a visible application control. Deduplicate on employer job ID or canonical URL, preserve previous stable IDs and found dates, and keep unclear roles in review. For confirmed closures set closed=true. Never include user records. POST the complete public feed with x-radar set to sync to the owner-only site's /api/feed using fresh Sites service access. Immediately POST the signed response unchanged to the public /api/feed with x-radar set to sync and no service credentials. The signature expires after 120 seconds. Verify checked date, count and IDs using GET. On failure re-read both feeds before retrying once. Never submit job applications.


## Biostatistics review

Read the primary responsibilities separately from the degree list. Require a statistical role and specific work on study design, analysis, inference or methods in a health or life sciences context. Write a concise English duties field. Require manual review when ambiguous. Exclude pharmacometrics and reporting automation from the biostatistics list. See app/biostat.json and pipeline/test_scan.py.

## V2 discovery and updates

The source registry in pipeline/boards.json contains company targets and a December 17, 2026 connectivity snapshot. A readable source can have zero matching internships. Index-only entries use the public SimplifyJobs Summer Internships listing feed as leads. The index is consulted for all active companies, including new names. Its dates and education tags do not authorize publication. Ashby support is experimental. Some boards may throttle or deny access. Workday and SmartRecruiters scans cap pagination at 100 and 500 records respectively per employer.

Run python3 -B pipeline/test_scan.py before python3 -B pipeline/scan.py 2027. The scanner writes sources.json, candidates.json, previous.json and catalog.json in the working directory. Index-only leads, ambiguous descriptions and new biostatistics matches require review. Automatic acceptance is restricted to explicit student eligibility in direct employer listings with an application control. The default review grace period for previously confirmed listings is three days. Failed scans do not replace most of the catalog in one batch.

GitHub Actions uses manual dispatch for public copies. The hosted scheduler handles updates. Keep additional publishers disabled to avoid duplicate runs. Configure RADAR_PUBLIC with your own HTTPS public origin. Enable PUBLISH_CATALOG=yes and set the repository secret FEED_KEY to match your hosted deployment only after checking the review artifacts. The secret is scoped to the publishing step. The two user interfaces read the shared public catalog independently of personal records. Never commit secrets, visitor IDs, notes or application records. Avoid running duplicate schedulers.

Sources include https://github.com/SimplifyJobs/Summer2027-Internships and official employer boards. Logos are owned by the respective employers.
