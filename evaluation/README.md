# Reproducing the evaluation

Run from the repository root with Node 24. The baseline requires no packages or account.

```sh
node evaluation/run.mjs > baseline-local.json
diff -u evaluation/rules.json baseline-local.json
```

For CPU inference, use a supported node-llama-cpp prebuilt platform. The recorded run used Linux x64, four threads, temperature zero, a 1,024-token context and a separate session per example. The model is an optional local download.

```sh
npm install --no-save --package-lock=false node-llama-cpp@3.22.5
curl -fL https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf -o /tmp/radar.gguf
sha256sum /tmp/radar.gguf
node evaluation/run.mjs /tmp/radar.gguf > model-local.json
```

Compare the SHA-256 with modelHash in [the saved run](model.json). Outputs may vary by hardware and runtime. The browser uses its own installed model. It never downloads these weights.

## Experiment

[Cases](cases.json) are synthetic examples with expected labels and ordered fixture IDs. They were written with AI assistance and used for prompt and rule development. They have no independent human adjudication. [First pass](first-pass.json) records an earlier zero-shot prompt with stronger model precedence. It achieved 11/18 role labels and 9/12 exact query answers. The revised version adds few-shot examples and gives direct rule evidence priority. Both changes were made together, so their individual effects are unknown.

Accuracy counts exact labels. Macro F1 averages per-label F1 across represented classes, with zero for unpredicted labels. A query succeeds only with the right topic and ordered result IDs, including empty lists and refusals. The runner also asserts field isolation, rejection of unexpected JSON fields, exclusion of expired, closed, review, insecure and out-of-season rows, and empty results for blocked cases.

## Interpretation and limits

- The model recovered “Where can I build language models?” in the query set. The final screen abstained on three positive cases, including adaptive oncology designs. Review counts as an error for those cases.
- “Remote” uses location text. “Statistics” checks for an explicit word in the summary. “PhD only” matches the exact degree label. Published pay requires a nonempty field. The assistant does not infer missing requirements or normalize pay periods.
- Only enter public duties. Input goes to an available on-device model or the rules engine. The model cannot call tools. Unsupported constraints can be missed, so compare the displayed filters and employer posting.
- A next evaluation would freeze these rules and use independently labeled real duties and paraphrased queries, reporting uncertainty and category-specific errors separately.
