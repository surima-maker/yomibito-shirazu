import assert from "node:assert/strict";
import test from "node:test";
import { room, join, act } from "../lib/game.mjs";
import { hiraganaSound } from "../lib/hiragana.mjs";

test("作句にはひらがな一音と長音符を使える", () => {
  for (const value of ["あ", "きょ", "っ", "ん", "が", "ー"]) {
    assert.equal(hiraganaSound(value), value);
  }
  assert.equal(hiraganaSound("か\u3099"), "が");
  for (const value of [
    "カ",
    "キャ",
    "ｷｬ",
    "漢",
    "１",
    "2",
    "-",
    "ｰ",
    "！",
    "。",
    "a",
    "きョ",
    "きょう",
    " あ",
    "ん\n",
  ]) {
    assert.equal(hiraganaSound(value), "", value);
  }
});

test("定型マスと字余りは同じ入力制限に従う", () => {
  const r = room();
  join(r, "梅", "a", 100000);
  join(r, "竹", "b", 100000);
  const send = (i, action) => act(r, i, { ...action, step: r.step }, 100000);
  send(0, { type: "start", settings: { ...r.settings, topic: "朝" } });
  for (let turn = 0; turn < 5; turn++) {
    assert.throws(() => send(0, { type: "sound", value: "ア" }), /ひらがな/);
    send(0, { type: "sound", value: "ー", more: turn === 4 });
    send(1, { type: "sound", value: "きょ" });
  }
  assert.equal(r.bonus, 1);
  assert.throws(() => send(1, { type: "sound", value: "−" }), /ひらがな/);
  send(1, { type: "sound", value: "ー" });
  assert.equal(r.cards[0].rows[0].at(-1).k, "ー");
});
