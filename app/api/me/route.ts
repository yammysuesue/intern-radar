import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
export const dynamic = "force-dynamic";
const db = () => (env as any).DB;
const send = (x: any, status = 200) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET() {
  const u = await getChatGPTUser();
  if (!u) return send({ guest: true });
  const r = await db()
    .prepare("SELECT * FROM records WHERE owner=?")
    .bind("u:" + u.userId)
    .first();
  return send({
    name: u.displayName,
    rev: r?.rev || 0,
    data: JSON.parse(r?.value || "{}"),
  });
}
export async function POST(req: Request) {
  const u = await getChatGPTUser();
  if (!u || req.headers.get("x-radar") !== "1") return send({}, 403);
  const { rev, data } = (await req.json()) as any;
  const v = JSON.stringify(data);
  if (!data || v.length > 500000) return send({}, 413);
  const uid = "u:" + u.userId;
  const r = rev
    ? await db()
        .prepare("UPDATE records SET value=?,rev=rev+1 WHERE owner=? AND rev=?")
        .bind(v, uid, rev)
        .run()
    : await db()
        .prepare("INSERT OR IGNORE INTO records(owner,value) VALUES(?,?)")
        .bind(uid, v)
        .run();
  return r.meta.changes ? send({ rev: rev + 1 }) : send({}, 409);
}
