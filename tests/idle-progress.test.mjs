import assert from "node:assert/strict";
import test from "node:test";
import {
  room,
  join,
  leaveLobby,
  roomExpiresAt,
  retireAwaySeats,
  act,
  tick,
  view,
} from "../lib/game.mjs";

test("5分の離席と空室は別々に期限を判定する", () => {
  const r = room(),
    initial = 1_000_000;
  join(r, "梅", "a", initial);
  join(r, "竹", "b", initial);
  assert.equal(roomExpiresAt(r), initial + 325000);
  r.members[1].seen = initial + 150000;
  assert.equal(retireAwaySeats(r, initial + 324999), false);
  assert.equal(retireAwaySeats(r, initial + 325000), true);
  assert.deepEqual(
    r.members.map((p) => p.key),
    ["b"],
  );
  const back = initial + 400000;
  r.members[0].seen = back;
  leaveLobby(r, 0, back);
  assert.equal(roomExpiresAt(r), back + 300000);
  join(r, "松", "c", back + 299999);
  assert.equal(roomExpiresAt(r), back + 299999 + 325000);
});
test("作句・清書を1分で進め、30秒後の代理発表は同じカード内で継続できる", () => {
  const r = room();
  let now = 1_000_000;
  join(r, "梅", "a", now);
  join(r, "竹", "b", now);
  const send = (i, type, extra = {}) =>
    act(r, i, { type, step: r.step, ...extra }, now);
  const move = (ms) => {
    now += ms;
    r.members.forEach((p) => (p.seen = now));
    tick(r, now);
  };
  send(0, "start", { settings: { ...r.settings, topic: "庭", seconds: 0 } });
  send(1, "sound", { value: "きょ" });
  move(59999);
  assert.equal(view(r, 0, now).canAdvanceWrite, false);
  assert.throws(() => send(0, "advanceWrite"));
  move(1);
  assert.throws(() => send(1, "advanceWrite"));
  send(0, "advanceWrite");
  assert.equal(r.cards[1].rows[0][0].k, "きょ");
  assert.equal(r.cards[0].rows[0][0].auto, true);
  assert.throws(() => send(0, "advanceWrite"));
  while (r.phase === "write") {
    send(0, "sound", { value: "あ" });
    send(1, "sound", { value: "い" });
  }
  send(0, "ready", { rows: ["甲", "乙", "丙"] });
  move(59999);
  assert.equal(view(r, 0, now).canAdvanceEdit, false);
  assert.throws(() => send(0, "advanceEdit"));
  move(1);
  assert.equal(view(r, 0, now).canAdvanceEdit, true);
  assert.throws(() => send(1, "advanceEdit"));
  send(0, "advanceEdit");
  assert.deepEqual(view(r, 0, now).show.rows, ["甲", "乙", "丙"]);
  move(30000);
  send(0, "advanceShow");
  send(0, "advanceShow");
  send(0, "advanceShow");
  send(0, "advanceShow");
  assert.equal(view(r, 0, now).canAdvanceShow, false);
  assert.throws(() => send(0, "advanceShow"));
  move(29999);
  assert.throws(() => send(0, "advanceShow"));
  move(1);
  send(1, "react", { emoji: "😂" });
  assert.equal(view(r, 0, now).canAdvanceShow, true);
  send(0, "advanceShow");
  assert.equal(view(r, 0, now).show.count, 1);
  assert.equal(view(r, 0, now).canAdvanceShow, true);
  assert.throws(() => send(1, "advanceShow"));
  send(1, "reveal");
  send(0, "advanceShow");
  assert.equal(view(r, 0, now).show.count, 3);
  send(0, "advanceShow");
  assert.equal(r.phase, "gallery");
});
