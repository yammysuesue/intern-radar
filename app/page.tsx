"use client";
import RadarLab from "./RadarLab";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Search,
  Plus,
  MapPin,
  GraduationCap,
  ChartNoAxesColumn,
  BrainCircuit,
  Dna,
  BriefcaseBusiness,
  Send,
  CalendarDays,
  SlidersHorizontal,
  X,
  Settings2,
  RefreshCw,
  ChevronDown,
  Check,
  Building2,
  Clock3,
  Menu,
  Download,
  Upload,
  UserRound,
  Trash2,
} from "lucide-react";
import seed from "./jobs.json";
import { personal, originURL } from "./config";
import { acceptsRole, showListing, reviewLabel } from "./role";
type Job = Omit<
  (typeof seed.jobs)[number],
  "review" | "duties" | "pay" | "payNote"
> & {
  closed?: boolean;
  review?: boolean;
  reason?: string;
  unverifiedSince?: string;
  duties?: string;
  pay?: string;
  payNote?: string;
};
type Entry = {
  job?: Job;
  snapshot?: Job;
  saved?: boolean;
  status?: string;
  notes?: string;
  applied?: string;
  next?: string;
  cv?: string;
  contact?: string;
  hidden?: boolean;
};
type State = {
  items?: Record<string, Entry>;
  seasons?: string[];
  grad?: string;
  watch?: string;
};
const cats = ["Data Science", "Biostatistics", "AI / ML"],
  icons = [ChartNoAxesColumn, Dna, BrainCircuit],
  statuses = [
    "Not applied",
    "Preparing",
    "Applied",
    "OA",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn",
  ];
const brands: Record<string, string> = {
  "C3 AI": "c3.ai",
  "Scale AI": "scale.com",
  "Sigma Computing": "sigmacomputing.com",
};
const day = (s: string) =>
  s
    ? new Date(s + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "—";
const now = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
function Logo({ name }: { name: string }) {
  const [fail, set] = useState(false);
  return (
    <span className="logo">
      {fail ? (
        name[0]
      ) : (
        <img
          alt=""
          onError={() => set(true)}
          src={
            "/logos/" +
            encodeURIComponent(brands[name] || name.toLowerCase() + ".com") +
            ".png"
          }
        />
      )}
    </span>
  );
}
function valid(j: Job) {
  return (
    j &&
    typeof j.company === "string" &&
    typeof j.title === "string" &&
    /^https:\/\//i.test(j.url) &&
    cats[j.cat] &&
    j.season
  );
}
const key = "radar.guest.v1";
export default function Home() {
  const [db, D] = useState<State>({}),
    [feed, F] = useState<{ jobs: Job[]; checked: string }>(seed),
    [page, P] = useState("Home"),
    [q, Q] = useState(""),
    [season, S] = useState("Summer 2027"),
    [cat, C] = useState(-1),
    [status, T] = useState(""),
    [degree, G] = useState(""),
    [remote, R] = useState(false),
    [hide, H] = useState(false),
    [order, O] = useState("Latest"),
    [modal, M] = useState(""),
    [job, J] = useState<Job>(),
    [user, U] = useState(""),
    [filters, B] = useState(false),
    [ready, W] = useState(false),
    [message, A] = useState(""),
    [today, Y] = useState("2026-12-17"),
    [layout, L] = useState("List"),
    [busy, Z] = useState(false),
    [menu, N] = useState(false);
  const rev = useRef(0),
    queue = useRef(Promise.resolve()),
    failed = useRef(false),
    dialog = useRef<HTMLDialogElement>(null);
  async function sharedCatalog() {
    return fetch((personal ? originURL : "") + "/api/feed", {
      cache: "no-store",
      credentials: "omit",
    });
  }
  async function refresh() {
    Z(true);
    try {
      const r = await sharedCatalog().catch(() =>
        fetch("/api/feed", { cache: "no-store" }),
      );
      if (!r.ok) throw Error();
      F(await r.json());
    } catch {
      A("Could not refresh. Showing the last available catalog.");
    } finally {
      Z(false);
    }
  }
  useEffect(() => {
    Y(now());
    refresh();
    (async () => {
      try {
        const r = await fetch("/api/me", { cache: "no-store" });
        if (!r.ok) throw Error();
        const u: any = await r.json();
        if (u.guest) {
          D(JSON.parse(localStorage.getItem(key) || "{}"));
        } else {
          U(u.name);
          rev.current = u.rev;
          D(u.data);
          if (localStorage.getItem(key)) M("Import guest records");
        }
        W(true);
      } catch {
        A("Could not load your records. Reload before making changes.");
      }
    })();
  }, []);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  function save(v: State) {
    if (!ready || failed.current) return;
    D(v);
    if (!user) {
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        A("Browser storage full. Export a backup.");
      }
      return;
    }
    queue.current = queue.current
      .then(async () => {
        if (failed.current) return;
        const r = await fetch("/api/me", {
          method: "POST",
          headers: { "content-type": "application/json", "x-radar": "1" },
          body: JSON.stringify({ data: v, rev: rev.current }),
        });
        if (!r.ok) throw Error();
        rev.current = ((await r.json()) as any).rev;
      })
      .catch(() => {
        failed.current = true;
        A(
          "Cloud save failed or another tab changed this list. Export a backup, then reload.",
        );
      });
  }
  const items = db.items || {},
    entry = (j: Job) => items[j.id] || {},
    phase = (j: Job) => entry(j).status || statuses[0],
    applied = (j: Job) => statuses.indexOf(phase(j)) >= 2;
  function update(j: Job, v: Entry) {
    save({
      ...db,
      items: { ...items, [j.id]: { ...entry(j), snapshot: j, ...v } },
    });
  }
  const [undo, setUndo] = useState<{
    j: Job;
    before: Entry;
    after: string;
  } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  function quickApply(j: Job) {
    if (statuses.indexOf(phase(j)) > 2) {
      show(j);
      return;
    }
    const before = { status: phase(j), applied: entry(j).applied };
    const after = applied(j) ? statuses[0] : "Applied";
    stage(j, after);
    setUndo({ j, before, after });
  }
  function stage(j: Job, s: string) {
    update(j, {
      status: s,
      applied: statuses.indexOf(s) >= 2 ? entry(j).applied || today : "",
    });
  }
  function reset() {
    Q("");
    C(-1);
    T("");
    G("");
    R(false);
    H(false);
    O("Latest");
    B(false);
  }
  function go(p: string, c = -1) {
    reset();
    P(p);
    C(c);
    M("");
    N(false);
    window.scrollTo(0, 0);
  }
  function show(j: Job, m = "Details") {
    J(j);
    M(m);
  }
  const seasons = Array.from(
    new Set([
      "Summer 2027",
      "Fall 2027",
      "Spring 2028",
      "Summer 2028",
      ...(db.seasons || []),
      ...feed.jobs.map((j) => j.season),
      ...(Object.values(items)
        .map((x) => x.job?.season)
        .filter(Boolean) as string[]),
    ]),
  );
  const catalog = new Map(feed.jobs.map((j) => [j.id, j]));
  for (const [id, v] of Object.entries(items)) {
    if (v.job)
      catalog.set(id, {
        ...catalog.get(id),
        ...v.job,
        closed: catalog.get(id)?.closed ?? v.job.closed,
      });
    else if (!catalog.has(id) && v.snapshot)
      catalog.set(id, { ...v.snapshot, closed: true });
  }
  const all = [...catalog.values()].filter(
      (j) => valid(j) && j.season === season,
    ),
    closed = (j: Job) => !!(j.closed || (j.deadline && j.deadline < today)),
    listed = all.filter(
      (j) => !closed(j) && !entry(j).hidden && showListing(j),
    );
  const tracking = all.filter((j) => phase(j) !== statuses[0]),
    saved = all.filter((j) => entry(j).saved),
    open = listed.filter(j => !j.review),
    companies = Array.from(new Set(listed.map((j) => j.company))).sort();
  const base =
    page === "My applications"
      ? tracking
      : page === "Saved"
        ? saved
        : page === "Archive"
          ? all.filter((j) => closed(j) || entry(j).hidden)
          : page === "Needs review"
            ? all.filter((j) => !closed(j) && !entry(j).hidden && (j.review || !acceptsRole(j)))
            : listed;
  const list = base
    .filter(
      (j) =>
        (cat < 0 || cat === j.cat) &&
        (!degree || degree === j.degree) &&
        (!remote || /remote/i.test(j.loc)) &&
        (!hide || !applied(j)) &&
        (!status || phase(j) === status) &&
        [j.company, j.title, j.loc, j.info, j.url]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "Company"
        ? a.company.localeCompare(b.company)
        : order === "Deadline"
          ? (a.deadline || "z").localeCompare(b.deadline || "z")
          : (b.date || b.found).localeCompare(a.date || a.found),
    );
  const pendingCount = list.filter(j => j.review).length;
  const home = page === "Home",
    apps = page === "My applications",
    e = job ? entry(job) : {};
  const nav = ["Home", "Explore", "Companies", "My applications", "Saved"];
  function company(s: string) {
    go("Explore");
    Q(s);
  }
  async function publish(j: Job, closed = false) {
    if (
      !personal ||
      !confirm(
        closed
          ? "Archive this role for all visitors?"
          : "Publish these job details to everyone? Personal tracking fields stay private.",
      )
    )
      return;
    const {
      id,
      company,
      title,
      url,
      cat,
      season,
      loc,
      date,
      degree,
      info,
      deadline,
      found,
    } = j;
    const row = {
      id,
      company,
      title,
      url,
      cat,
      season,
      loc,
      date,
      degree,
      info,
      deadline,
      found,
      pay: j.pay,
      payNote: j.payNote,
      duties: j.duties,
      review: !!j.review || !acceptsRole(j),
      reason: j.reason,
      unverifiedSince: j.unverifiedSince,
      closed,
    };
    const fresh = (await sharedCatalog().then((r) => r.json())) as typeof feed;
    const next = {
      ...fresh,
      jobs: [...fresh.jobs.filter((t) => t.id !== id && t.url !== url), row],
    };
    const r = await fetch("/api/feed", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-radar": "sync" },
      body: JSON.stringify(next),
    });
    if (!r.ok) throw Error();
    const result = await fetch(originURL + "/api/feed", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-radar": "sync" },
      body: JSON.stringify(await r.json()),
      credentials: "omit",
      redirect: "error",
    });
    if (!result.ok) throw Error();
    F(next);
    M("");
    A(closed ? "Archived in public catalog." : "Published to public catalog.");
  }
  function exportData() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(db, null, 2)], { type: "application/json" }),
    );
    a.download = "internradar-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function merge(d: State) {
    if (
      !d ||
      typeof d !== "object" ||
      Object.values(d.items || {}).some((v) => !valid((v.job || v.snapshot)!))
    )
      return A("Invalid backup.");
    save({ ...d, ...db, items: { ...d.items, ...items } });
    M("");
  }
  function rows(js: Job[]) {
    return !js.length ? (
      <p className="empty">
        No matching internships. Try another season or adjust your filters.
      </p>
    ) : (
      <div className="table">
        <div className="row labels">
          <span>Company</span>
          <span>Position &amp; pay</span>
          <span>Location</span>
          <span>Degree</span>
          <span>{apps ? "Status" : "Posted"}</span>
          <span>Actions</span>
        </div>
        {js.map((j) => (
          <div key={j.id} className="row">
            <button className="company" onClick={() => company(j.company)}>
              <Logo name={j.company} />
              {j.company}
            </button>
            <button className="title" onClick={() => show(j)}>
              <span>
                {j.title}
                {closed(j) ? (
                  <small>Closed</small>
                ) : j.cat === 1 && reviewLabel(j) && !apps ? (
                  <small>{reviewLabel(j)}</small>
                ) : phase(j) !== statuses[0] &&
                  phase(j) !== "Applied" &&
                  !apps ? (
                  <small>{phase(j)}</small>
                ) : j.date === today ? (
                  <small>New</small>
                ) : null}
              </span>
              <span className={j.pay ? "pay" : "pay unknown"} title={j.payNote}>
                {j.pay || "Pay not listed"}
                {j.payNote && <span aria-hidden="true"> ⓘ</span>}
              </span>
            </button>
            <span className="muted place">
              <MapPin size={15} />
              {j.loc}
            </span>
            <span>
              <em>{j.degree}</em>
            </span>
            {apps ? (
              <select
                aria-label="Application status"
                value={phase(j)}
                onChange={(x) => stage(j, x.target.value)}
              >
                {statuses.slice(1).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ) : (
              <span className="muted date">
                {j.date ? day(j.date) : "Seen " + day(j.found)}
              </span>
            )}
            <div className="actions">
              <button
                disabled={!ready}
                className={entry(j).saved ? "blue" : ""}
                title={entry(j).saved ? "Unsave" : "Save"}
                onClick={() => update(j, { saved: !entry(j).saved })}
              >
                <Bookmark
                  size={18}
                  fill={entry(j).saved ? "currentColor" : "none"}
                />
              </button>
              <button
                type="button"
                disabled={!ready}
                className="mark"
                aria-pressed={applied(j)}
                aria-label={
                  (statuses.indexOf(phase(j)) > 2
                    ? "View application for "
                    : applied(j)
                      ? "Unmark applied for "
                      : "Mark applied for ") +
                  j.company +
                  " " +
                  j.title
                }
                title={
                  statuses.indexOf(phase(j)) > 2
                    ? "View " + phase(j)
                    : applied(j)
                      ? "Undo applied"
                      : "Mark as applied"
                }
                onClick={() => quickApply(j)}
              >
                <span className="tick">
                  {applied(j) && <Check size={13} />}
                </span>
                Applied
              </button>
              {closed(j) ? (
                <button onClick={() => show(j)}>Details</button>
              ) : (
                <a href={j.url} target="_blank" rel="noopener noreferrer">
                  {reviewLabel(j) ? "Check" : "Apply"} <ArrowUpRight size={15} />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => go("Home")}>
            <img src="/favicon.svg" alt="" />
            InternRadar{personal && <small>Personal</small>}
          </button>
          <nav className={menu ? "on" : ""}>
            {nav.map((p) => (
              <button
                key={p}
                className={page === p ? "active" : ""}
                onClick={() => go(p)}
              >
                {p}
              </button>
            ))}
          </nav>
          <div className="right">
            <button title="Settings" onClick={() => M("Settings")}>
              <Settings2 size={20} />
            </button>
            {user ? (
              <button className="avatar" onClick={() => M("Settings")}>
                {user[0].toUpperCase()}
              </button>
            ) : (
              <a
                className="signin"
                target="_top"
                href="/signin-with-chatgpt?return_to=/"
              >
                <UserRound size={16} />
                Sign in
              </a>
            )}
            <button className="hamb" onClick={() => N(!menu)}>
              <Menu />
            </button>
          </div>
        </div>
      </header>
      {undo && phase(undo.j) === undo.after && (
        <div className="undo" role="status">
          <span>
            {undo.j.company} ·{" "}
            {undo.after === "Applied"
              ? "Marked applied"
              : "Application unmarked"}
          </span>
          <button
            onClick={() => {
              update(undo.j, undo.before);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      <main className="wrap">
        {message && (
          <p role="alert">
            {message}
            <button onClick={() => A("")}>
              <X size={16} />
            </button>
          </p>
        )}
        <div className="lead">
          <div>
            <h1>
              {home
                ? "Internship dashboard"
                : page === "Explore" && cat >= 0
                  ? cats[cat]
                  : page}
            </h1>
            <div className="sub">
              <span className="dot" />
              Updated {day(feed.checked)}, {feed.checked.slice(0, 4)}
              <button title="Reload latest catalog" onClick={refresh}>
                <RefreshCw size={14} className={busy ? "spin" : ""} />
              </button>
              <i /> <GraduationCap size={17} />
              PhD eligible
              <i />
              <MapPin size={16} />
              United States
            </div>
          </div>
          <div className="tools">
            <label className="season">
              <CalendarDays size={17} />
              {season}
              <ChevronDown size={16} />
              <select
                aria-label="Season"
                value={season}
                onChange={(a) => S(a.target.value)}
              >
                {seasons.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button
              className="primary"
              disabled={!ready}
              onClick={() => {
                J(undefined);
                M("Add internship");
              }}
            >
              <Plus size={18} />
              Add job
            </button>
          </div>
        </div>
        {home && (
          <div className="metrics">
            {["Open roles", "Companies", "Saved", "Applied"].map((s, i) => {
              const Icon = [BriefcaseBusiness, Building2, Bookmark, Send][i];
              return (
                <button
                  key={s}
                  className={"c" + i}
                  onClick={() =>
                    go(["Explore", "Companies", "Saved", "My applications"][i])
                  }
                >
                  <b>
                    <Icon size={22} />
                  </b>
                  <div>
                    {s}
                    <strong>
                      {
                        [
                          open.length,
                          companies.length,
                          saved.length,
                          tracking.filter(applied).length,
                        ][i]
                      }
                    </strong>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {home && (
          <RadarLab
            key={season + feed.checked + today}
            season={season}
            today={today}
            jobs={feed.jobs.filter((j) => valid(j) && acceptsRole(j))}
          />
        )}
        <div className="toolbar">
          <label className="search">
            <Search size={19} />
            <input
              placeholder="Search by company, role, or keyword"
              value={q}
              onChange={(a) => Q(a.target.value)}
            />
            {q && (
              <button onClick={() => Q("")}>
                <X size={16} />
              </button>
            )}
          </label>
          {page !== "Companies" && (
            <>
              <button
                className={"control " + (filters ? "blue" : "")}
                onClick={() => B(!filters)}
              >
                <SlidersHorizontal size={17} />
                Filters
              </button>
              <label className="control sort">
                {order === "Latest" ? "Newest first" : order}
                <ChevronDown size={16} />
                <select
                  aria-label="Sort by"
                  value={order}
                  onChange={(a) => O(a.target.value)}
                >
                  {["Latest", "Deadline", "Company"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
        {filters && (
          <div className="filters">
            <select value={cat} onChange={(a) => C(+a.target.value)}>
              <option value={-1}>All categories</option>
              {cats.map((s, i) => (
                <option key={s} value={i}>
                  {s}
                </option>
              ))}
            </select>
            <select value={degree} onChange={(a) => G(a.target.value)}>
              <option value="">All degrees</option>
              {Array.from(new Set(all.map((j) => j.degree))).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select value={status} onChange={(a) => T(a.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={remote}
                onChange={() => R(!remote)}
              />
              Remote only
            </label>
            <label>
              <input type="checkbox" checked={hide} onChange={() => H(!hide)} />
              Hide applied
            </label>
            <button onClick={reset}>Reset</button>
          </div>
        )}
        {home ? (
          cats.map((s, i) => {
            const Icon = icons[i],
              js = list.filter((j) => j.cat === i);
            return cat >= 0 && cat !== i ? null : (
              <section key={s} className={"c" + i}>
                <div className="heading">
                  <h2>
                    <b>
                      <Icon size={20} />
                    </b>
                    {s} <small>{js.length}</small>
                    {i === 1 && js.some(j => j.review) && (
                      <small>{js.filter(j => j.review).length} to check</small>
                    )}
                  </h2>
                  <button
                    className="link"
                    onClick={() => {
                      P("Explore");
                      C(i);
                      window.scrollTo(0, 0);
                    }}
                  >
                    View all <ArrowRight size={16} />
                  </button>
                </div>
                {rows(js.slice(0, 5))}
              </section>
            );
          })
        ) : page === "Companies" ? (
          <div className="grid">
            {companies
              .filter((s) => s.toLowerCase().includes(q.toLowerCase()))
              .map((s) => (
                <button key={s} onClick={() => company(s)}>
                  <Logo name={s} />
                  {s}
                  <small>{listed.filter((j) => j.company === s).length}</small>
                </button>
              ))}
          </div>
        ) : (
          <section>
            <div className="heading">
              <h2>{list.length} positions{page === "Explore" && pendingCount > 0 && (
                <small>{list.length - pendingCount} open · {pendingCount} to check</small>
              )}</h2>
              {apps && (
                <select value={layout} onChange={(a) => L(a.target.value)}>
                  <option>List</option>
                  <option>Board</option>
                  <option>Analytics</option>
                </select>
              )}
              <button className="link" onClick={() => go("Home")}>
                Back home
              </button>
            </div>
            {apps && layout !== "List" ? (
              <div className={layout === "Board" ? "board" : "stats"}>
                {statuses.slice(1).map((s) => {
                  const group = list.filter((j) => phase(j) === s);
                  return (
                    <article
                      key={s}
                      onDragOver={(a) => a.preventDefault()}
                      onDrop={(a) => {
                        const j = list.find(
                          (j) => j.id === a.dataTransfer.getData("text"),
                        );
                        if (j) stage(j, s);
                      }}
                    >
                      {s} · {group.length}
                      {layout === "Analytics" ? (
                        <progress value={group.length} max={list.length || 1} />
                      ) : (
                        group.map((j) => (
                          <button
                            key={j.id}
                            draggable
                            onDragStart={(a) =>
                              a.dataTransfer.setData("text", j.id)
                            }
                            onClick={() => show(j)}
                          >
                            {j.company} · {j.title}
                          </button>
                        ))
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              rows(list)
            )}
          </section>
        )}
        <footer>
          <button onClick={() => M("About")}>About InternRadar</button>
          <button onClick={() => go("Archive")}>Archive</button>
          <button onClick={() => go("Needs review")}>Needs review</button>
          <button onClick={exportData}>Export records</button>
        </footer>
      </main>
      <dialog
        ref={dialog}
        onCancel={() => M("")}
        onClick={(a) => {
          if (a.target === dialog.current) M("");
        }}
      >
        <div className="inside">
          <div className="heading">
            <h2>{modal === "Details" ? job?.company : modal}</h2>
            <button onClick={() => M("")}>
              <X size={20} />
            </button>
          </div>
          {modal === "About" && (
            <p>
              InternRadar tracks US internships open to PhD students. Each Apply
              link opens the employer’s posting. “Seen” means the original
              posting date was unavailable. Verify eligibility, work
              authorization and deadlines with the employer. Guest records stay
              in this browser. Sign in with ChatGPT to sync your own records
              across devices.
            </p>
          )}
          {modal === "Import guest records" && (
            <>
              <p>
                Copy this browser’s guest records to your account? Existing
                account entries take priority. The browser copy stays on this
                device until cleared.
              </p>
              <button
                className="primary"
                onClick={() =>
                  merge(JSON.parse(localStorage.getItem(key) || "{}"))
                }
              >
                Import records
              </button>{" "}
              <button onClick={() => M("")}>Skip</button>
            </>
          )}
          {modal === "Settings" && (
            <form
              onSubmit={(a) => {
                a.preventDefault();
                const v = Object.fromEntries(
                  new FormData(a.currentTarget),
                ) as Record<string, string>;
                save({
                  ...db,
                  grad: v.grad,
                  watch: v.watch,
                  seasons: [...(db.seasons || []), ...(v.term ? [v.term] : [])],
                });
                if (v.term) S(v.term);
                M("");
              }}
            >
              <p>
                {user
                  ? "Signed in as " + user
                  : "Guest · Saved on this browser only"}{" "}
                {user && (
                  <a href="/signout-with-chatgpt?return_to=/" target="_top">
                    Sign out
                  </a>
                )}
              </p>
              <label>
                Graduation month
                <input type="month" name="grad" defaultValue={db.grad} />
              </label>
              <label>
                Add a season
                <input
                  name="term"
                  placeholder="Summer 2029"
                  pattern="(Spring|Summer|Fall|Winter) 20[0-9]{2}"
                />
              </label>
              <label>
                Companies to watch
                <textarea
                  name="watch"
                  defaultValue={db.watch}
                  placeholder="Your watchlist and careers links"
                />
              </label>
              <button className="primary" disabled={!ready}>
                Save settings
              </button>
              <button type="button" onClick={exportData}>
                <Download size={16} />
                Export JSON backup
              </button>
              <label>
                Import backup
                <input
                  type="file"
                  accept=".json"
                  onChange={async (a) => {
                    try {
                      merge(JSON.parse(await a.target.files![0].text()));
                    } catch {
                      A("Invalid JSON");
                      M("");
                    }
                  }}
                />
              </label>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem(key);
                    M("");
                  }}
                >
                  Clear local guest records
                </button>
              )}
            </form>
          )}
          {modal === "Details" && job && (
            <form
              key={job.id}
              onSubmit={(a) => {
                a.preventDefault();
                const v = Object.fromEntries(
                  new FormData(a.currentTarget),
                ) as Record<string, string>;
                if (statuses.indexOf(v.status) >= 2 && !v.applied)
                  v.applied = today;
                update(job, v);
                M("");
              }}
            >
              <h3>{job.title}</h3>
              <div>
                {job.loc} · {job.degree} · {job.season}
              </div>
              <div className="payDetails">
                <strong>Pay · {job.pay || "Not listed"}</strong>
                {job.payNote && <p>{job.payNote}</p>}
              </div>
              {job.duties && (
                <div>
                  <strong>Core responsibilities</strong>
                  <p>{job.duties}</p>
                </div>
              )}
              {job.cat === 1 && (job.review || !acceptsRole(job)) && (
                <p>
                  <strong>{reviewLabel(job)}</strong>{" · "}
                  {job.reason || (!acceptsRole(job)
                    ? "Check the role, statistical responsibilities and eligibility."
                    : "Confirm availability and eligibility on the employer’s site.")}
                </p>
              )}
              <p>{job.info}</p>
              {personal && (
                <div className="tools">
                  <button
                    type="button"
                    onClick={() =>
                      publish(job).catch(() => A("Publishing failed."))
                    }
                  >
                    Publish to public catalog
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      publish(job, true).catch(() => A("Archiving failed."))
                    }
                  >
                    Archive publicly
                  </button>
                </div>
              )}
              {job.deadline && <strong>Apply by {job.deadline}</strong>}
              {db.grad && <span>Your graduation month · {db.grad}</span>}
              <div className="tools">
                <a href={job.url} target="_blank" rel="noopener noreferrer">
                  Official posting <ArrowUpRight size={16} />
                </a>
                <button type="button" onClick={() => M("Edit internship")}>
                  Edit my copy
                </button>
              </div>
              <label>
                Application status
                <select name="status" defaultValue={phase(job)}>
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <div className="pair">
                <label>
                  Applied date
                  <input type="date" name="applied" defaultValue={e.applied} />
                </label>
                <label>
                  Next step date
                  <input name="next" type="date" defaultValue={e.next} />
                </label>
              </div>
              <label>
                CV version
                <input name="cv" defaultValue={e.cv} />
              </label>
              <label>
                Recruiter or referral
                <input name="contact" defaultValue={e.contact} />
              </label>
              <label>
                Private notes
                <textarea name="notes" defaultValue={e.notes} />
              </label>
              <button className="primary" disabled={!ready}>
                Save changes
              </button>
              <button
                type="button"
                onClick={() => {
                  update(job, { hidden: !e.hidden });
                  M("");
                }}
              >
                {e.hidden ? "Restore to dashboard" : "Hide from dashboard"}
              </button>
              {items[job.id] && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Delete your records for this role?")) {
                      const v = { ...items };
                      delete v[job.id];
                      save({ ...db, items: v });
                      M("");
                    }
                  }}
                >
                  <Trash2 size={15} />
                  Delete my record
                </button>
              )}
            </form>
          )}
          {(modal === "Add internship" || modal === "Edit internship") && (
            <form
              onSubmit={(a) => {
                a.preventDefault();
                const v = Object.fromEntries(
                  new FormData(a.currentTarget),
                ) as Record<string, string>;
                if (!job && all.some((t) => t.url === v.url)) {
                  alert(
                    "This posting is already listed. Edit its existing entry.",
                  );
                  return;
                }
                const j = {
                  ...job,
                  ...v,
                  id: job?.id || crypto.randomUUID(),
                  cat: +v.cat,
                  found: job?.found || today,
                  review: false,
                } as Job;
                j.review = !acceptsRole(j);
                update(j, { job: j });
                S(j.season);
                go(j.review ? "Needs review" : "Home");
              }}
            >
              <label>
                Official posting URL
                <input
                  required
                  type="url"
                  pattern="https://.+"
                  name="url"
                  placeholder="https://"
                  defaultValue={job?.url}
                />
              </label>
              <label>
                Company
                <input name="company" required defaultValue={job?.company} />
              </label>
              <label>
                Job title
                <input name="title" required defaultValue={job?.title} />
              </label>
              <div className="pair">
                <label>
                  Category
                  <select
                    name="cat"
                    defaultValue={job?.cat ?? Math.max(cat, 0)}
                  >
                    {cats.map((s, i) => (
                      <option value={i} key={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Season
                  <select name="season" defaultValue={job?.season || season}>
                    {seasons.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="pair">
                <label>
                  US location
                  <input required name="loc" defaultValue={job?.loc} />
                </label>
                <label>
                  Eligibility
                  <select name="degree" defaultValue={job?.degree}>
                    {["PhD", "MS / PhD", "BS / MS / PhD", "PhD preferred"].map(
                      (s) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </label>
              </div>
              <div className="pair">
                <label>
                  Posted
                  <input type="date" name="date" defaultValue={job?.date} />
                </label>
                <label>
                  Apply by
                  <input
                    name="deadline"
                    type="date"
                    defaultValue={job?.deadline}
                  />
                </label>
              </div>
              <label>
                Pay (USD)
                <input
                  name="pay"
                  defaultValue={job?.pay}
                  placeholder="$45–55/hr or $8,000/mo"
                  maxLength={72}
                />
              </label>
              <label>
                Pay details
                <textarea
                  name="payNote"
                  defaultValue={job?.payNote}
                  placeholder="Location, level, or pay period"
                />
              </label>
              <label>
                Core responsibilities (required for Biostatistics)
                <textarea
                  name="duties"
                  defaultValue={job?.duties}
                  placeholder="Describe the statistical work in the job description."
                />
              </label>
              <label>
                Requirements
                <textarea name="info" defaultValue={job?.info} />
              </label>
              <label>
                <input
                  type="checkbox"
                  required
                  defaultChecked={!!job && !job.review}
                />{" "}
                Accepts current PhD students working in the US
              </label>
              <button className="primary">Save to my list</button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
