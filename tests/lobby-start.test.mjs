import assert from "node:assert/strict";
import test from "node:test";
import { act, join, room, tick, view } from "../lib/game.mjs";

test("開始には現在離席している席の確認が必要", () => {
  const r = room(),
    now = 100000;
  for (const [i, name] of ["梅", "松", "竹", "藤"].entries())
    join(r, name, String(i), now);
  r.members[0].seen = 0;
  tick(r, now);
  assert.equal(r.host, 1);
  const start = (awaySeats) =>
    act(
      r,
      r.host,
      {
        type: "start",
        step: r.step,
        settings: { ...r.settings, topic: "庭" },
        awaySeats,
      },
      now,
    );
  assert.throws(() => start(), /離席/);
  r.members[0].seen = now;
  r.members[2].seen = 0;
  assert.throws(() => start([0]), /離席/);
  assert.equal(r.members.length, 4);
  assert.equal(r.phase, "lobby");
  r.members[0].seen = 0;
  start([0, 2]);
  assert.deepEqual(
    r.members.map((p) => p.name),
    ["松", "藤"],
  );
  assert.equal(r.host, 0);
  assert.equal(r.cards.length, 2);
  assert.equal(view(r, r.host, now).phase, "write");
});
