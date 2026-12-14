import test from "node:test";
import assert from "node:assert/strict";
import { room, join, act, tick, view } from "../lib/game.mjs";
import { topics, reactions } from "../lib/game-options.mjs";
function fixture(style, settings = {}) {
  const r = room();
  let now = 100000;
  for (const name of ["梅", "竹", "松"]) join(r, name, name, now);
  const send = (i, type, extra = {}) =>
    act(r, i, { ...extra, type, step: r.step }, now);
  const advance = (ms) => {
    now += ms;
    for (const p of r.members) p.seen = now;
    tick(r, now);
  };
  send(0, "start", {
    settings: { ...r.settings, topic: "朝", style, ...settings },
  });
  return { r, send, advance, show: (i) => view(r, i, now) };
}
test("手書きは清書を飛ばし、公開した列の筆跡だけを観客に渡す", () => {
  const { r, send, advance, show } = fixture("ink", { seconds: 0 });
  advance(600000);
  assert.equal(r.turn, 0);
  assert.throws(() => send(0, "sound", { ink: ["bad"] }));
  for (let t = 0; t < 17; t++)
    for (let i = 0; i < 3; i++) send(i, "sound", { ink: ["0000ffff"] });
  assert.equal(r.phase, "show");
  assert.equal(show(0).edit, undefined);
  assert.deepEqual(show(1).show.inkRows, []);
  send(0, "inkNote", { note: "朝です" });
  assert.equal(show(1).show.note, "朝です");
  send(0, "reveal", { mode: "one" });
  assert.deepEqual(show(1).show.inkRows[0][0], { ink: ["0000ffff"] });
  assert.equal(show(1).show.inkRows.length, 1);
  send(1, "react", { emoji: reactions[0] });
  assert.equal(show(2).events[0].emoji, "😂");
  send(0, "reveal");
  send(0, "reveal");
  advance(1000);
  send(0, "next");
  for (let i = 1; i < 3; i++) {
    send(i, "reveal", { mode: "all" });
    advance(1000);
    send(i, "next");
  }
  send(2, "react", { emoji: "❤️" });
  assert.deepEqual(show(1).gallery[0].source[0][0].ink, ["0000ffff"]);
  send(0, "again");
  assert.equal(r.phase, "lobby");
});
test("なんでもありの長文、個別お題と清書のタイムアウト", () => {
  const { r, send, advance, show } = fixture("free", {
    mode: "each",
    topicSeconds: 5,
    editSeconds: 5,
    seconds: 0,
  });
  send(1, "topic", { value: "入り江" });
  advance(5000);
  assert.equal(r.phase, "write");
  assert.ok(topics.includes(r.cards[0].topic));
  const value = "１２Aｶﾅ\n春✿😂".repeat(30);
  for (let t = 0; t < 17; t++)
    for (let i = 0; i < 3; i++) send(i, "sound", { value });
  assert.equal(r.phase, "edit");
  assert.ok(show(0).edit.rows[0].includes(value));
  send(0, "ready", { rows: [value, value, value] });
  advance(5000);
  assert.equal(r.phase, "show");
  assert.ok(r.cards.every((c) => c.final));
});
test("確定を取り消すと本人だけが下書きを受け取り、全員の再確定まで回らない", () => {
  const { r, send, show } = fixture("ink", { seconds: 0 });
  const step = r.step,
    ink = ["0000ffff"];
  send(0, "sound", { ink });
  send(0, "reopenSound");
  assert.deepEqual(show(0).writeDraft, { ink });
  assert.equal(show(1).writeDraft, undefined);
  assert.throws(() => send(0, "reopenSound"));
  for (const i of [1, 2]) send(i, "sound", { ink });
  assert.equal(r.step, step);
  assert.equal(show(0).pending, 1);
  send(0, "sound", { ink: ["1234"] });
  assert.equal(r.step, step + 1);
  assert.throws(
    () => act(r, 0, { type: "reopenSound", step }, 100000),
    /進行が更新/,
  );
  assert.equal(show(1).writeDraft, undefined);
  assert.deepEqual(show(1).card.inkRows[0], [{ ink: ["1234"] }]);
});
test("字余りの依頼は書き直すと取り消せる", () => {
  const { r, send, show } = fixture("free", {
    seconds: 0,
    extra: true,
    skip: true,
  });
  for (let t = 0; t < 4; t++)
    for (let i = 0; i < 3; i++) send(i, "sound", { value: "風" });
  send(0, "sound", { value: "末尾", more: true });
  send(0, "reopenSound");
  assert.equal(show(0).writeDraft.k, "末尾");
  send(0, "sound", { blank: true });
  send(1, "sound", { value: "春" });
  send(2, "sound", { value: "夏" });
  assert.equal(r.bonus, 0);
  assert.equal(r.line, 1);
  assert.equal(r.cards[2].rows[0].length, 5);
});
test("荒らしの退出・部屋主による中断・再開", () => {
  const { r, send } = fixture("normal", { seconds: 0 });
  assert.throws(() => send(1, "returnLobby"));
  assert.throws(() => send(1, "kick", { target: 2 }));
  send(0, "kick", { target: 1 });
  assert.ok(r.members[1].kicked);
  assert.ok(r.cards[1].rows[0][0].auto);
  send(0, "returnLobby");
  assert.deepEqual(
    r.members.map((p) => p.name),
    ["梅", "松"],
  );
  assert.equal(r.host, 0);
  send(0, "start", { settings: { ...r.settings, topic: "夕方" } });
  assert.equal(r.cards.length, 2);
});
