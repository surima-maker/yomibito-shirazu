import test from "node:test";
import assert from "node:assert/strict";
import { handleRoom } from "../lib/service.mjs";
test("参加者以外への応答と部屋主の権限を確認する", async () => {
  let record;
  const storage = {
    allow: async () => true,
    create: async (id, state) => {
      record = { state, version: 1 };
    },
    load: async () => record,
    save: async (id, version, state) => {
      record = { state, version: version + 1 };
      return true;
    },
  };
  const post = (body) =>
    handleRoom(
      new Request("https://example.org/api/room", {
        method: "POST",
        body: JSON.stringify(body),
      }),
      storage,
    );
  const host = crypto.randomUUID(),
    guest = crypto.randomUUID();
  const { id } = await (
    await post({ key: host, type: "create", name: "梅" })
  ).json();
  assert.equal((await post({ type: "poll", id, key: guest })).status, 403);
  const joined = await (
    await post({ type: "join", id, key: guest, name: "竹" })
  ).json();
  assert.equal(joined.members.length, 2);
  for (const member of joined.members) assert.ok(!("key" in member));
  assert.equal(
    (await post({ type: "kick", id, key: guest, step: joined.step, target: 0 }))
      .status,
    409,
  );
  assert.equal((await post({ type: "poll", id, key: [host] })).status, 403);
  assert.equal(
    (await post({ type: "poll", id, key: guest, text: "あ".repeat(100000) }))
      .status,
    413,
  );
});
