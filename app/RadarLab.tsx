"use client";
import { useEffect, useState } from "react";
import { Sparkles, ArrowUpRight, ChevronDown } from "lucide-react";
import { predict, plan, screen, retrieve, publicRows } from "./radar.mjs";
import results from "../evaluation/model.json";
import baseline from "../evaluation/rules.json";
import "./radar.css";

type Row = {
  id: string;
  title: string;
  company: string;
  cat: number;
  loc: string;
  degree: string;
  info: string;
  pay?: string;
  url: string;
};
type Session = {
  prompt: (
    q: string,
    options: { responseConstraint: object },
  ) => Promise<string>;
  destroy: () => void;
};
type LocalModel = {
  availability: () => Promise<string>;
  create: () => Promise<Session>;
};
const local = () =>
  (globalThis as typeof globalThis & { LanguageModel?: LocalModel })
    .LanguageModel;
const examples = [
  [
    "Which remote internships accept Statistics PhD students?",
    "Data science roles with pay",
    "Show clinical trial statistics roles",
  ],
  [
    "Evaluate statistical methods for clinical trials via simulation.",
    "Build PK/PD models to optimize dose.",
    "Train a transformer for text classification.",
  ],
];
const percent = (x: number) => (100 * x).toFixed(1) + "%";
const pretty = (s: string) => s.replaceAll("_", " ");
export default function RadarLab({
  jobs,
  season,
  today,
}: {
  jobs: Row[];
  season: string;
  today: string;
}) {
  const [tab, T] = useState(0),
    [input, I] = useState(""),
    [busy, B] = useState(false),
    [mode, M] = useState("Checking device"),
    [answer, A] = useState<{
      source: string;
      text: string;
      rows: Row[];
      stats?: boolean;
    } | null>(null);
  const [limit, L] = useState(5);
  useEffect(() => {
    local()
      ?.availability()
      .then((s) => M(s === "available" ? "On-device AI" : "Rules only"))
      .catch(() => M("Rules only"));
    if (!local()) M("Rules only");
  }, []);
  async function run(q: string) {
    if (!q.trim() || busy) return;
    I(q);
    B(true);
    A(null);
    L(5);
    let raw,
      source = "Rules only";
    const api = local();
    if (mode === "On-device AI" && api) {
      let session: Session | undefined;
      try {
        session = await api.create();
        raw = await predict(
          tab ? "screen" : "query",
          q,
          (prompt: string, schema: object) =>
            session!.prompt(prompt, { responseConstraint: schema }),
        );
        source = "On-device AI · proposed " + pretty(raw);
      } catch {
        source = "Model unavailable · rules only";
      } finally {
        session?.destroy();
      }
    }
    if (tab) {
      const verdict = screen(q, raw);
      A({
        source,
        text:
          "Suggested label · " +
          pretty(verdict) +
          " — " +
          (verdict === "exclude"
            ? "Adjacent duties flagged."
            : verdict === "review"
              ? "Check the primary responsibilities."
              : "Verify the full posting before inclusion."),
        rows: [],
      });
    } else {
      const p = plan(q, raw),
        rows: Row[] = retrieve(publicRows(jobs, season, today), p);
      const filters = [
        pretty(p.label),
        p.remote && "remote",
        p.stats && "Statistics mentioned in summary",
        p.only && "PhD only",
        p.pay && "published pay",
      ]
        .filter(Boolean)
        .join(" · ");
      A({
        source,
        text:
          p.label === "unsupported"
            ? "Outside supported filters. Try one subject, remote, degree or pay."
            : rows.length + " matches · " + filters,
        rows,
        stats: p.stats,
      });
    }
    B(false);
  }
  return (
    <details className="radar">
      <summary>
        <Sparkles size={18} /> Ask InternRadar{" "}
        <span>Search, screen & evaluate</span>
        <ChevronDown size={17} />
      </summary>
      <div className="labBody">
        <div className="labNav">
          {["Ask the catalog", "Screen duties", "Evaluation"].map((name, i) => (
            <button
              key={name}
              disabled={busy}
              aria-pressed={tab === i}
              onClick={() => {
                T(i);
                I("");
                A(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {tab === 2 ? (
          <Evaluation />
        ) : (
          <>
            <p>
              {tab
                ? "Paste public duties only. Suggestions never modify the catalog."
                : "Open public roles · " +
                  season +
                  " · US · PhD eligible. Check the interpreted filters below. Statistics matches are text mentions, not proof of major eligibility."}{" "}
              <b>{mode}</b>
            </p>
            <div className="labInput">
              <input
                aria-label={tab ? "Responsibilities" : "Catalog question"}
                disabled={busy}
                value={input}
                maxLength={900}
                onChange={(e) => {
                  I(e.target.value);
                  A(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") run(input);
                }}
                placeholder={
                  tab
                    ? "What will the intern do?"
                    : "Ask about a subject, remote work or published pay"
                }
              />
              <button
                className="primary"
                disabled={busy || !input.trim()}
                onClick={() => run(input)}
              >
                {busy ? "Working…" : tab ? "Classify" : "Ask"}
              </button>
            </div>
            <div className="labExamples">
              {examples[tab].map((q) => (
                <button key={q} disabled={busy} onClick={() => run(q)}>
                  {q}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              {answer && (
                <>
                  <p>{answer.source}</p>
                  <strong>{answer.text}</strong>
                  {answer.rows.slice(0, limit).map((j) => (
                    <div className="labRow" key={j.id}>
                      <a href={j.url} target="_blank" rel="noopener noreferrer">
                        {j.company} · {j.title}
                        <ArrowUpRight size={15} />
                      </a>
                      <div>
                        {[j.loc, j.degree, j.pay].filter(Boolean).join(" · ")}
                      </div>
                      {answer.stats && <div>{j.info}</div>}
                    </div>
                  ))}
                  {answer.rows.length > limit && (
                    <button onClick={() => L(limit + 10)}>More results</button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </details>
  );
}
function Evaluation() {
  const examples = [...results.screen.results, ...results.query.results];
  const [index, select] = useState(0);
  const sample = examples[index];
  return (
    <>
      <p>
        Offline benchmark · Qwen2.5 0.5B Instruct (Q4_K_M) · 18 synthetic duties
        and 12 questions. These scores describe the test set only. Browser
        models may differ.
      </p>
      <label>
        Inspect a recorded prediction
        <select
          style={{ display: "block", width: "100%", padding: 8, marginTop: 6 }}
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {examples.map((x, i) => (
            <option key={i} value={i}>
              {i + 1}. {x.input}
            </option>
          ))}
        </select>
      </label>
      <p>
        Model: {pretty(sample.raw)} → After rules: {pretty(sample.actual)} ·
        Expected: {pretty(sample.expected)}
      </p>
      <div className="labTable">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Role accuracy</th>
              <th>Macro F1</th>
              <th>Exact answers</th>
            </tr>
          </thead>
          <tbody>
            {[baseline, results].map((r, i) => (
              <tr key={i}>
                <td>{i ? "Model + rules" : "Rules"}</td>
                <td>{percent(r.screen.accuracy)}</td>
                <td>{percent(r.screen.macroF1)}</td>
                <td>{percent(r.query.answerExact)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Raw model role accuracy {percent(results.screen.rawAccuracy)}. Exact
        answers require the right topic and all expected job IDs.
      </p>
      <details>
        <summary>Precision, recall & errors</summary>
        {Object.entries(results.screen.byClass).map(([k, v]) => (
          <p key={k}>
            {pretty(k)} · P {percent(v.precision)} · R {percent(v.recall)} · F1{" "}
            {percent(v.f1)}
          </p>
        ))}
        {[...results.screen.results, ...results.query.results]
          .filter(
            (x) =>
              x.expected !== x.actual ||
              ("ids" in x &&
                "returned" in x &&
                JSON.stringify(x.ids) !== JSON.stringify(x.returned)),
          )
          .map((x) => (
            <p key={x.input}>
              {x.input} → {x.actual} (expected {x.expected})
            </p>
          ))}
      </details>
    </>
  );
}
