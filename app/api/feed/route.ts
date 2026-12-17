import { acceptsRole } from "../../role";
import { env } from "cloudflare:workers";
import { personal } from "../../config";
import seed from "../../jobs.json";
export const dynamic = "force-dynamic";
const db = () => (env as any).DB;
const cors = personal
  ? {}
  : {
      "Access-Control-Allow-Origin":
        "https://private.example.com",
      "Access-Control-Allow-Headers": "Content-Type, X-Radar",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
function send(data: any, status = 200) {
  return Response.json(data, {
    status,
    headers: { ...cors, "Cache-Control": "no-store" } as HeadersInit,
  });
}
export function OPTIONS() {
  return send({});
}
export async function GET() {
  const r = await db()
    .prepare("SELECT value FROM records WHERE owner='feed'")
    .first();
  return send(r ? JSON.parse(r.value) : seed);
}
export async function POST(req: Request) {
  const key = (env as any).FEED_KEY;
  if (!key || req.headers.get("x-radar") !== "sync") return send({}, 403);
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const input = (await req.json()) as any;
  const stamp = personal ? Date.now() : input.stamp;
  const body = personal ? JSON.stringify(input) : input.body;
  const bytes = enc.encode(stamp + "." + body);
  if (!personal) {
    if (
      !Number.isSafeInteger(stamp) ||
      Math.abs(Date.now() - stamp) > 120000 ||
      !/^([A-Za-z0-9+/]{43}=)$/.test(input.sig) ||
      !(await crypto.subtle.verify(
        "HMAC",
        k,
        Uint8Array.from(atob(input.sig), (c) => c.charCodeAt(0)),
        bytes,
      ))
    )
      return send({}, 403);
  }
  const v = JSON.parse(body);
  if (
    !Array.isArray(v.jobs) ||
    !v.jobs.length ||
    !v.checked ||
    v.jobs.some(
      (j: any) =>
        (!j.review && !j.closed && !acceptsRole(j)) ||
        !j.id ||
        !j.title ||
        !j.company ||
        !/^https:\/\//.test(j.url) ||
        ![0, 1, 2].includes(j.cat),
    )
  )
    return send({}, 400);
  await db()
    .prepare("INSERT OR REPLACE INTO records(owner,value) VALUES('feed',?)")
    .bind(body)
    .run();
  if (personal) {
    const hash = await crypto.subtle.sign("HMAC", k, bytes);
    return send({
      stamp,
      body,
      sig: btoa(String.fromCharCode(...new Uint8Array(hash))),
    });
  }
  return send({ count: v.jobs.length, checked: v.checked });
}
