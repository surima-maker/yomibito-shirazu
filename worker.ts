import { env } from "cloudflare:workers";
import { handleRoom } from "./lib/service.mjs";
export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/room")
      return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin)
      return new Response(null, { status: 403 });
    if (
      request.headers.get("Content-Type")?.split(";")[0].trim() !==
      "application/json"
    )
      return new Response(null, { status: 415 });
    const db = env.DB!;
    const now = Date.now();
    return handleRoom(request, {
      async allow(kind: string, key: string) {
        const windowMs = 600000,
          bucket = Math.floor(now / windowMs);
        const address = request.headers.get("cf-connecting-ip") || key;
        const bytes = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(kind + "/" + bucket + "/" + address),
        );
        const id = Array.from(new Uint8Array(bytes), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("");
        const row = await db
          .prepare(
            "INSERT INTO entry_limits(id,count,expires_at) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count<? RETURNING count",
          )
          .bind(id, (bucket + 1) * windowMs, kind === "create" ? 10 : 40)
          .first();
        return !!row;
      },
      async load(id: string) {
        return db
          .prepare("SELECT state,version,expires_at FROM rooms WHERE id=?")
          .bind(id)
          .first();
      },
      async remove(id: string, version: number) {
        return (
          (
            await db
              .prepare("DELETE FROM rooms WHERE id=? AND version=?")
              .bind(id, version)
              .run()
          ).meta.changes === 1
        );
      },
      async create(id: string, state: string, expiry: number) {
        await db.batch([
          db
            .prepare("DELETE FROM rooms WHERE expires_at>0 AND expires_at<=?")
            .bind(now),
          db
            .prepare(
              "DELETE FROM rooms WHERE expires_at=0 AND COALESCE((SELECT MAX(json_extract(value,'$.seen')) FROM json_each(rooms.state,'$.members')),0)<=?",
            )
            .bind(now - 325000),
          db.prepare("DELETE FROM entry_limits WHERE expires_at<=?").bind(now),
          db
            .prepare(
              "INSERT INTO rooms (id,version,state,expires_at) VALUES (?,1,?,?)",
            )
            .bind(id, state, expiry),
        ]);
      },
      async save(id: string, version: number, state: string, expiry: number) {
        const result = await db
          .prepare(
            "UPDATE rooms SET state=?, expires_at=?, version=version+1 WHERE id=? AND version=?",
          )
          .bind(state, expiry, id, version)
          .run();
        return result.meta.changes === 1;
      },
    });
  },
};
