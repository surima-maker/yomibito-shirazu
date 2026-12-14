import {
  room,
  join,
  leaveLobby,
  tick,
  act,
  view,
  roomExpiresAt,
  retireAwaySeats,
} from "./game.mjs";
const send = (obj, status = 200) =>
  Response.json(obj, { status, headers: { "Cache-Control": "no-store" } });
export async function handleRoom(request, storage) {
  let b;
  try {
    const maxBytes = 262144;
    const decoder = new TextDecoder();
    let size = 0,
      input = "";
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > maxBytes)
        return send({ error: "一度に送信できるデータ容量を超えました。" }, 413);
      input += decoder.decode(chunk, { stream: true });
    }
    b = JSON.parse(input + decoder.decode());
  } catch {
    return send({ error: "入力を確認してください。" }, 400);
  }
  if (!b || typeof b.key !== "string" || !/^[-a-f0-9]{36}$/.test(b.key))
    return send({ error: "入室情報が必要です。" }, 403);
  const key = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(b.key)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  const now = Date.now();
  const throttled = () =>
    send(
      { error: "短時間の作成・入室が多いため、10分ほど待ってください。" },
      429,
    );
  if (b.type === "create") {
    const r = room(),
      id = crypto.randomUUID();
    try {
      join(r, b.name, key, now);
    } catch (e) {
      return send({ error: e.message }, 400);
    }
    if (!(await storage.allow("create", key))) return throttled();
    await storage.create(id, JSON.stringify(r), roomExpiresAt(r));
    return send({ id, ...view(r, 0, now) });
  }
  if (typeof b.id !== "string" || !/^[a-f0-9-]{36}$/.test(b.id))
    return send({ error: "招待リンクを確認してください。" }, 404);
  let joinCounted = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    const record = await storage.load(b.id);
    if (!record) return send({ error: "部屋が見つかりません。" }, 404);
    const r = JSON.parse(record.state);
    let i = r.members.findIndex((p) => p.key === key);
    // Empty rooms written by the previous version used a 24-hour expiry.
    const expires = roomExpiresAt(
      r,
      r.emptySince ?? (record.expires_at || 0) - 86400000,
    );
    if (now >= expires) {
      if (await storage.remove(b.id, record.version))
        return send(
          {
            error: "全員が不在のまま5分経過したため、この部屋は終了しました。",
          },
          410,
        );
      continue;
    }
    if (retireAwaySeats(r, now)) {
      await storage.save(b.id, record.version, JSON.stringify(r), expires);
      continue;
    }
    if (r.banned?.includes(key))
      return send({ error: "部屋主により退出しました。" }, 423);
    if (r.members[i]?.kicked)
      return send({ error: "離席が5分続いたため退出しました。" }, 403);
    if (b.type === "leave") {
      if (i < 0) return send({ left: true });
      try {
        leaveLobby(r, i, now);
      } catch (e) {
        return send({ error: e.message }, 409);
      }
      if (
        await storage.save(
          b.id,
          record.version,
          JSON.stringify(r),
          roomExpiresAt(r),
        )
      )
        return send({ left: true });
      continue;
    }
    try {
      if (i < 0) {
        if (b.type !== "join")
          return send({ error: "名前を入力して参加してください。" }, 403);
        if (!joinCounted && !(await storage.allow("join", key)))
          return throttled();
        joinCounted = true;
        join(r, b.name, key, now);
        i = r.members.length - 1;
      }
      if (now - r.members[i].seen >= 4000) r.members[i].seen = now;
      tick(r, now);
      if (b.type !== "join" && b.type !== "poll") act(r, i, b, now);
      if (["start", "kick", "returnLobby", "again"].includes(b.type))
        i = r.members.findIndex((p) => p.key === key);
    } catch (e) {
      return send({ error: e.message }, 409);
    }
    const state = JSON.stringify(r);
    if (new TextEncoder().encode(state).length > 1800000)
      return send(
        {
          error:
            "部屋の保存容量に達しました。入力を短くするか、待合室へ戻ってください。",
        },
        413,
      );
    if (
      state === record.state ||
      (await storage.save(b.id, record.version, state, roomExpiresAt(r)))
    )
      return send({ id: b.id, ...view(r, i, now) });
  }
  return send(
    { error: "部屋が混み合っています。もう一度お試しください。" },
    503,
  );
}
