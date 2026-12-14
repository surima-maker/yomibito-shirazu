import test from "node:test";
import assert from "node:assert/strict";
import { room, join, act, tick, view } from "../lib/game.mjs";
for (const [form, mode] of [
  ["575", "common"],
  ["57577", "each"],
])
  test(form + " " + mode, () => {
    let now = 100000;
    const r = room();
    for (const name of ["梅", "松", "竹"]) join(r, name, name, now);
    const send = (i, type, data = {}) =>
      act(r, i, { type, step: r.step, ...data }, now);
    send(0, "start", { settings: { ...r.settings, topic: "朝", form, mode } });
    if (mode === "each")
      for (let i = 0; i < 3; i++) send(i, "topic", { value: "旅" + i });
    const total = r.sizes.reduce((x, y) => x + y);
    while (r.phase === "write") {
      const { turn, bonus, line } = r;
      const active = [...r.active];
      for (const c of active) {
        const i = (c + turn - bonus + 30) % 3;
        const v = view(r, i, now);
        assert.ok(v.card);
        assert.equal(v.sent, false);
        const more = v.canMore && bonus < c;
        if (bonus) assert.throws(() => send(i, "sound", { blank: true }));
        send(i, "sound", { value: "きょ", blank: !bonus && turn === 0, more });
      }
    }
    assert.equal(r.turn, total);
    assert.equal(r.phase, "edit");
    r.cards.forEach((c, j) => {
      assert.equal(c.owner, mode === "common" ? (j + total - 1) % 3 : j);
      c.rows.forEach((row, i) => assert.equal(row.length, r.sizes[i] + j));
    });
    r.members[2].seen = 0;
    for (let i = 0; i < 2; i++)
      send(i, "ready", { rows: r.sizes.map(() => "今日"), note: "朝" });
    assert.equal(r.phase, "show");
    for (const who of [0, 1, 2]) {
      if (who === 2) send(0, "defer");
      const control = who === 2 ? 0 : who,
        viewer = (control + 1) % 3;
      assert.equal(view(r, viewer, now).show.rows.length, 0);
      const mode = who === 0 ? "one" : "all";
      send(control, "reveal", { mode });
      if (mode === "one") {
        assert.equal(view(r, viewer, now).show.rows.length, 1);
        while (!r.shows[who].fullAt) send(control, "reveal");
      }
      assert.equal(view(r, viewer, now).show.source, null);
      now += 1000;
      assert.ok(view(r, viewer, now).show.source);
      send(control, "next");
    }
    assert.equal(view(r, 0, now).gallery.length, 3);
    send(0, "again");
    assert.equal(r.phase, "lobby");
  });
test("timeout and host succession", () => {
  const r = room();
  join(r, "一", "a", 100000);
  join(r, "二", "b", 100000);
  act(
    r,
    0,
    { type: "start", step: 0, settings: { ...r.settings, topic: "春" } },
    100000,
  );
  const old = r.step;
  r.members[1].seen = r.deadline;
  tick(r, r.deadline);
  assert.equal(r.host, 1);
  assert.equal(r.turn, 1);
  assert.ok(r.cards.every((c) => c.rows[0][0].auto));
  assert.throws(() =>
    act(r, 0, { step: old, type: "sound", value: "ん" }, 155000),
  );
});
