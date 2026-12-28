import { predict, screen, plan, retrieve, publicRows } from "../app/radar.mjs";
import cases from "./cases.json" with { type: "json" };
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const modelPath = process.argv[2];
let generate, modelHash;
if (modelPath) {
  const { getLlama, LlamaChatSession } = await import("node-llama-cpp");
  const llama = await getLlama({ gpu: false, build: "never" });
  const model = await llama.loadModel({ modelPath });
  const ctx = await model.createContext({ contextSize: 1024, threads: 4 });
  modelHash = createHash("sha256")
    .update(readFileSync(modelPath))
    .digest("hex");
  generate = async (prompt, schema) => {
    const grammar = await llama.createGrammarForJsonSchema(schema);
    const seq = ctx.getSequence();
    try {
      const chat = new LlamaChatSession({ contextSequence: seq });
      return await chat.prompt(prompt, {
        grammar,
        temperature: 0,
        maxTokens: 48,
      });
    } finally {
      seq.dispose();
    }
  };
}
const job = {
  season: "Summer 2027",
  url: "https://example.org/job",
  loc: "Remote, US",
  degree: "PhD",
  info: "Statistics",
  cat: 1,
  notes: "private",
  status: "Applied",
};
const rows = publicRows(
  [
    { ...job, id: "b" },
    {
      ...job,
      id: "d",
      cat: 0,
      degree: "MS / PhD",
      info: "Engineering",
      pay: "$40/h",
    },
    { ...job, id: "m", loc: "Boston", cat: 2 },
    { ...job, review: true },
    { ...job, closed: true },
    { ...job, season: "Spring 2028" },
    { ...job, deadline: "2026-12-01" },
    { ...job, url: "javascript:void(0)" },
  ],
  job.season,
  "2026-12-28",
);
assert.equal(rows.length, 3);
assert(!rows.some((x) => "notes" in x || "status" in x));
await assert.rejects(
  predict("query", "test", async () => '{"label":"all","sql":"drop"}'),
);
function scores(a) {
  const accuracy = a.filter((x) => x.expected === x.actual).length / a.length;
  const byClass = {};
  for (const k of new Set(a.map((x) => x.expected))) {
    const tp = a.filter((x) => x.expected === k && x.actual === k).length;
    const n = a.filter((x) => x.expected === k).length;
    const predicted = a.filter((x) => x.actual === k).length;
    byClass[k] = {
      support: n,
      precision: tp / (predicted || 1),
      recall: tp / n,
      f1: (2 * tp) / (predicted + n),
    };
  }
  return {
    accuracy,
    macroF1:
      Object.values(byClass).reduce((s, x) => s + x.f1, 0) /
      Object.keys(byClass).length,
    byClass,
  };
}
const report = { modelHash };
for (const kind of ["screen", "query"]) {
  const results = [];
  for (const [input, expected, ids] of cases[kind]) {
    const raw = generate ? await predict(kind, input, generate) : undefined;
    const p = kind === "query" ? plan(input, raw) : null;
    const actual = p ? p.label : screen(input, raw);
    const returned = p ? retrieve(rows, p).map((j) => j.id) : undefined;
    if (expected === "unsupported") assert.deepEqual(returned, []);
    results.push({ input, expected, raw, actual, ids, returned });
  }
  report[kind] = {
    ...scores(results),
    rawAccuracy: generate
      ? results.filter((x) => x.raw === x.expected).length / results.length
      : undefined,
    answerExact:
      kind === "query"
        ? results.filter(
            (x) =>
              x.expected === x.actual &&
              JSON.stringify(x.ids) === JSON.stringify(x.returned),
          ).length / results.length
        : undefined,
    results,
  };
}
console.log(JSON.stringify(report, null, 2));
