import { hiraganaSound, soundHint } from "./hiragana.mjs";
import {
  topics,
  pick,
  randomSound,
  deadline,
  reactions,
  validInk,
  topicTemplates,
} from "./game-options.mjs";
const suggestedTopics = [...topics, ...topicTemplates.map((t) => t.key)];
const grace = 25000;
export const awayLimit = 300000;
export const online = (p, now) => !p.kicked && now - p.seen < grace;
export function roomExpiresAt(r, emptySince = 0) {
  const lastOnline = r.members
    .filter((p) => !p.kicked)
    .map((p) => p.seen + grace);
  return (
    Math.max(
      r.emptySince ?? 0,
      ...lastOnline,
      lastOnline.length ? 0 : emptySince,
    ) + awayLimit
  );
}
export function retireAwaySeats(r, now) {
  let changed = false;
  for (let i = r.members.length - 1; i >= 0; i--) {
    const p = r.members[i];
    if (p.kicked || now - p.seen < grace + awayLimit) continue;
    if (r.phase === "lobby") leaveLobby(r, i, now);
    else p.kicked = true; // Preserve author and turn indices until this round ends.
    changed = true;
  }
  return changed;
}
const check = (ok, message) => {
  if (!ok) throw new Error(message);
};
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const limit = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function room() {
  return {
    phase: "lobby",
    members: [],
    host: 0,
    round: 0,
    step: 0,
    settings: {
      form: "575",
      mode: "common",
      seconds: 45,
      extra: true,
      skip: true,
      max: 5,
      topic: "",
    },
    cards: [],
  };
}
export function join(r, name, key, now) {
  check(r.phase === "lobby", "この部屋はゲーム中です。");
  check(r.members.length < 32, "部屋は満員です。");
  check(clean(name, 24), "名前を入力してください。");
  r.members.push({ name: clean(name, 24), key, seen: now });
  delete r.emptySince;
}
export function leaveLobby(r, i, now) {
  check(r.phase === "lobby", "退出できるのは待合室だけです。");
  const host = r.members[r.host];
  const wasHere = online(r.members[i], now);
  r.members.splice(i, 1);
  const previous = r.members.indexOf(host);
  r.host =
    previous >= 0
      ? previous
      : Math.max(
          0,
          r.members.findIndex((p) => online(p, now)),
        );
  if (wasHere && !r.members.some((p) => online(p, now))) r.emptySince = now;
  r.step++;
}
const mod = (n, len) => ((n % len) + len) % len;
function seat(r, c) {
  return mod(c + r.turn - r.bonus, r.members.length);
}
const task = (r, i) => r.active.find((c) => seat(r, c) === i);
const atEnd = (r) => r.pos + 1 === r.sizes[r.line];
const raw = (c) => c.rows.map((row) => row.map((x) => x.k).join(""));
const visibleInk = (rows) =>
  rows.map((row) => row.map(({ k, ink }) => (ink ? { ink } : { k })));
function resetLobby(r) {
  const host = r.members[r.host];
  r.members = r.members.filter((p) => !p.kicked);
  r.host = r.members.indexOf(host);
  r.phase = "lobby";
  r.settings.topic = "";
  delete r.writeDrafts;
  r.cards = [];
  r.shows = null;
  r.events = [];
  r.deadline = null;
  r.step++;
}
function begin(r, now) {
  r.progressAt = now;
  r.phase = "write";
  r.writeDrafts = {};
  r.active = r.cards.map((_, i) => i);
  r.done = {};
  r.deadline = deadline(now, r.settings.seconds);
  r.step++;
}
function advance(r, now) {
  if (!r.active.every((c) => Object.hasOwn(r.done, c))) return;
  r.progressAt = now;
  r.writeDrafts = {};
  const more = r.active.filter((c) => r.done[c]);
  if (more.length) {
    r.bonus++;
    r.active = more;
  } else {
    r.bonus = 0;
    r.turn++;
    r.pos++;
    if (r.pos === r.sizes[r.line]) {
      r.line++;
      r.pos = 0;
    }
    if (r.line === r.sizes.length) {
      if (r.settings.style === "ink") present(r, now);
      else {
        r.phase = "edit";
        r.deadline = deadline(now, r.settings.editSeconds);
        r.step++;
      }
      return;
    }
    r.active = r.cards.map((_, i) => i);
  }
  r.done = {};
  r.deadline = deadline(now, r.settings.seconds);
  r.step++;
}
function add(r, c, k, auto, more, ink) {
  r.cards[c].rows[r.line].push({
    k,
    by: seat(r, c),
    auto,
    ...(ink ? { ink } : {}),
  });
  r.done[c] = more;
  if (r.writeDrafts) delete r.writeDrafts[c];
}
function present(r, now) {
  r.progressAt = now;
  r.phase = "show";
  r.deadline = null;
  r.queue = r.members.map((_, i) => i);
  r.deferred = [];
  r.shows = r.members.map(() => ({ count: 0, mode: "", fullAt: 0 }));
  r.step++;
}
function finishEditing(r, now) {
  for (const c of r.cards) if (!c.final) c.final = raw(c);
  present(r, now);
}
export function tick(r, now) {
  r.progressAt ??= now;
  const live = r.members.findIndex((p) => online(p, now));
  if (live < 0) return;
  if (!online(r.members[r.host], now)) r.host = live;
  if (r.phase === "topics") {
    r.cards.forEach((c, i) => {
      if (
        !c.topic &&
        (!online(r.members[i], now) || (r.deadline && now >= r.deadline))
      )
        c.topic = pick(topics);
    });
    if (r.cards.every((c) => c.topic)) begin(r, now);
  }
  if (r.phase === "write") {
    for (const c of r.active) {
      const p = r.members[seat(r, c)];
      if (
        !Object.hasOwn(r.done, c) &&
        (p.kicked || (r.deadline ? now >= r.deadline : !online(p, now)))
      )
        add(r, c, randomSound(), true, false);
    }
    advance(r, now);
  }
  if (
    r.phase === "edit" &&
    r.settings.editSeconds &&
    r.deadline &&
    now >= r.deadline
  ) {
    finishEditing(r, now);
  }
  if (
    r.phase === "edit" &&
    r.cards.every((c) => c.final || !online(r.members[c.owner], now))
  )
    present(r, now);
}
export function act(r, i, a, now) {
  const phase = r.phase,
    host = i === r.host;
  check(a.step === r.step, "進行が更新されました。画面を確認してください。");
  if (a.type === "returnLobby" && host && phase !== "lobby") {
    resetLobby(r);
  } else if (a.type === "kick" && host) {
    const j = a.target;
    check(
      limit(j, 0, r.members.length - 1) && j !== i && !r.members[j].kicked,
      "参加者を確認してください。",
    );
    (r.banned ??= []).push(r.members[j].key);
    if (phase === "lobby") leaveLobby(r, j, now);
    else r.members[j].kicked = true;
  } else if (a.type === "react" && ["show", "gallery"].includes(phase)) {
    check(reactions.includes(a.emoji), "リアクションを選んでください。");
    const p = r.members[i];
    if (now - (p.lastReact || 0) >= 350) {
      p.lastReact = now;
      r.events = [
        ...(r.events || []).filter((e) => now - e.time < 3000),
        { id: crypto.randomUUID(), time: now, emoji: a.emoji },
      ].slice(-48);
    }
  } else if (a.type === "ideas" && phase === "lobby" && host) {
    const pool = suggestedTopics.filter((t) => !r.ideas?.includes(t));
    r.ideas = [];
    while (r.ideas.length < 3)
      r.ideas.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  } else if (a.type === "choose" && phase === "lobby" && host) {
    r.settings.topic = clean(a.value, 60);
  } else if (a.type === "start" && phase === "lobby" && host) {
    check(
      r.members.filter((p) => online(p, now)).length >= 2,
      "接続中の参加者が2人以上必要です。",
    );
    const s = a.settings;
    const style = s?.style ?? "normal",
      topicSeconds = s?.topicSeconds ?? 0,
      editSeconds = s?.editSeconds ?? 0;
    check(
      s &&
        ["normal", "free", "ink"].includes(style) &&
        ["575", "57577"].includes(s.form) &&
        ["common", "each"].includes(s.mode) &&
        [s.seconds, topicSeconds, editSeconds].every(
          (v) => v === 0 || limit(v, 5, 3600),
        ) &&
        limit(s.max, 1, 20),
      "設定の値を確認してください。",
    );
    const topic = clean(s.topic, 60);
    check(s.mode === "each" || topic, "共通のお題を決めてください。");
    const awaySeats = r.members.flatMap((p, seat) =>
      online(p, now) ? [] : [seat],
    );
    const confirmed = a.awaySeats ?? [];
    check(
      Array.isArray(confirmed) &&
        confirmed.length === awaySeats.length &&
        awaySeats.every((seat, j) => seat === confirmed[j]),
      "離席状況が変わりました。参加者を確認して、もう一度開始してください。",
    );
    const currentHost = r.members[i];
    r.members = r.members.filter((p) => online(p, now));
    r.host = r.members.indexOf(currentHost);
    r.settings = {
      form: s.form,
      mode: s.mode,
      style,
      topicSeconds,
      editSeconds,
      seconds: s.seconds,
      max: s.max,
      skip: !!s.skip,
      extra: !!s.extra,
      topic,
    };
    r.round++;
    r.turn = r.pos = r.line = r.bonus = 0;
    r.sizes = s.form.split("").map(Number);
    const last = r.sizes.reduce((x, y) => x + y) - 1;
    r.cards = r.members.map((_, c) => ({
      topic: s.mode === "common" ? topic : "",
      owner: s.mode === "each" ? c : mod(c + last, r.members.length),
      rows: r.sizes.map(() => []),
      final: null,
      note: "",
    }));
    r.phase = "topics";
    r.deadline = deadline(now, topicSeconds);
    r.step++;
  } else if (a.type === "topic" && phase === "topics") {
    check(!r.cards[i].topic && clean(a.value, 60), "お題を入力してください。");
    r.cards[i].topic = clean(a.value, 60);
  } else if (a.type === "advanceWrite" && phase === "write" && host) {
    check(
      now - r.progressAt >= 60000,
      "この手が始まってから1分お待ちください。",
    );
    for (const c of r.active)
      if (!Object.hasOwn(r.done, c)) add(r, c, randomSound(), true, false);
    advance(r, now);
  } else if (a.type === "reopenSound" && phase === "write") {
    const c = task(r, i);
    check(
      c !== undefined && Object.hasOwn(r.done, c),
      "書き直せる入力がありません。",
    );
    const { k, ink } = r.cards[c].rows[r.line].pop();
    (r.writeDrafts ??= {})[c] = ink ? { ink } : { k };
    delete r.done[c];
  } else if (a.type === "sound" && phase === "write") {
    const c = task(r, i);
    check(
      c !== undefined && !Object.hasOwn(r.done, c),
      "この手は確定済みです。",
    );
    const style = r.settings.style;
    const k =
      style === "ink"
        ? validInk(a.ink)
          ? "✎"
          : ""
        : style === "free"
          ? typeof a.value === "string"
            ? a.value
            : ""
          : hiraganaSound(a.value);
    check(a.blank ? r.settings.skip && !r.bonus : k, soundHint);
    const more = !!a.more;
    check(
      !more || (atEnd(r) && r.settings.extra && r.bonus < r.settings.max),
      "ここでは字余りを追加できません。",
    );
    add(
      r,
      c,
      a.blank ? "" : k,
      false,
      more,
      style === "ink" && !a.blank ? a.ink : null,
    );
    advance(r, now);
  } else if (a.type === "advanceEdit" && phase === "edit" && host) {
    check(now - r.progressAt >= 60000, "清書の開始から1分お待ちください。");
    finishEditing(r, now);
  } else if (a.type === "ready" && (phase === "edit" || phase === "show")) {
    const c = r.cards.find((c) => c.owner === i);
    check(
      !c.final && (!r.shows || phase === "edit" || !r.shows[i].count),
      "清書は確定済みです。",
    );
    check(
      r.settings.style !== "ink" &&
        Array.isArray(a.rows) &&
        a.rows.length === r.sizes.length &&
        a.rows.every(
          (v, j) =>
            typeof v === "string" &&
            (r.settings.style === "free" || v.length <= 100) &&
            (v.length || !raw(c)[j]),
        ),
      "各列の清書を確認してください。",
    );
    c.final = a.rows;
    c.note = clean(a.note, 160);
  } else if (phase === "show") {
    const who = r.queue[0],
      s = r.shows[who],
      away = !online(r.members[who], now);
    if (a.type === "defer" && host && away && !r.deferred.includes(who)) {
      r.queue.push(r.queue.shift());
      r.deferred.push(who);
      s.assisted = false;
    } else {
      const assist =
        a.type === "advanceShow" &&
        host &&
        (s.assisted || now - r.progressAt >= 30000);
      check(
        who === i || (host && away && r.deferred.includes(who)) || assist,
        "発表者の操作を待っています。",
      );
      if (a.type === "advanceShow") {
        check(assist, "発表が進んでから30秒お待ちください。");
        s.assisted = true;
        a = { type: s.count < r.sizes.length ? "reveal" : "next", mode: "one" };
      }
      if (a.type === "inkNote" && r.settings.style === "ink" && !s.count) {
        r.cards.find((c) => c.owner === who).note = clean(a.note, 160);
      } else if (a.type === "reveal" && s.count < r.sizes.length) {
        if (!s.count) {
          check(["one", "all"].includes(a.mode), "公開方法を選んでください。");
          s.mode = a.mode;
        }
        const card = r.cards.find((c) => c.owner === who);
        if (
          r.settings.style === "ink" &&
          !card.final &&
          typeof a.note === "string"
        )
          card.note = clean(a.note, 160);
        if (!card.final) card.final = raw(card);
        s.count = s.mode === "all" ? r.sizes.length : s.count + 1;
        if (s.count === r.sizes.length) s.fullAt = now;
      } else if (
        a.type === "next" &&
        s.fullAt &&
        (assist || now - s.fullAt >= 900)
      ) {
        r.queue.shift();
        if (!r.queue.length) r.phase = "gallery";
      } else throw Error("カードの公開を確認してください。");
    }
    if (a.type !== "inkNote") r.progressAt = now;
    r.step++;
  } else if (a.type === "again" && phase === "gallery" && host) {
    resetLobby(r);
  } else throw Error("この操作は現在できません。");
  tick(r, now);
}
export function view(r, i, now) {
  const v = {
    phase: r.phase,
    step: r.step,
    round: r.round,
    host: r.host,
    me: i,
    settings: r.settings,
    serverNow: now,
    deadline: r.phase === "edit" && !r.settings.editSeconds ? null : r.deadline,
    members: r.members.map((p) => ({
      name: p.name,
      online: online(p, now),
      kicked: !!p.kicked,
    })),
  };
  if (r.phase === "lobby")
    v.ideas = (r.ideas || []).filter((t) => suggestedTopics.includes(t));
  if (r.phase === "topics") v.hasTopic = !!r.cards[i].topic;
  v.canAdvanceWrite =
    i === r.host && r.phase === "write" && now - r.progressAt >= 60000;
  v.canAdvanceEdit =
    i === r.host && r.phase === "edit" && now - r.progressAt >= 60000;
  v.canAdvanceShow =
    i === r.host &&
    r.phase === "show" &&
    (r.shows[r.queue[0]].assisted || now - r.progressAt >= 30000);
  if (r.phase === "write") {
    const c = task(r, i);
    Object.assign(v, {
      line: r.line,
      pos: r.pos,
      bonus: r.bonus,
      deadline: r.deadline,
      canMore: r.settings.extra && atEnd(r) && r.bonus < r.settings.max,
      pending: r.active.length - Object.keys(r.done).length,
      sizes: r.sizes,
    });
    if (c !== undefined) {
      v.card = {
        topic: r.cards[c].topic,
        rows: r.cards[c].rows.map((row) => row.map((x) => x.k)),
      };
      if (r.settings.style === "ink")
        v.card.inkRows = visibleInk(r.cards[c].rows);
      v.sent = Object.hasOwn(r.done, c);
      v.writeDraft = r.writeDrafts?.[c];
    }
  }
  if (["edit", "show"].includes(r.phase)) {
    const c = r.cards.find((c) => c.owner === i);
    v.ready = !!c.final;
    if (!c.final && r.settings.style !== "ink")
      v.edit = { topic: c.topic, rows: raw(c) };
  }
  if (r.phase === "show") {
    const who = r.queue[0],
      c = r.cards.find((c) => c.owner === who),
      s = r.shows[who];
    v.presenterTurn = who;
    v.control =
      who === i ||
      (r.host === i &&
        !online(r.members[who], now) &&
        r.deferred.includes(who));
    v.defer =
      r.host === i && !online(r.members[who], now) && !r.deferred.includes(who);
    const rows = c.final || raw(c);
    v.show = {
      topic: c.topic,
      note: c.note,
      count: s.count,
      mode: s.mode,
      total: rows.length,
      rows: v.control ? rows : rows.slice(0, s.count),
      fullAt: s.fullAt,
      source: s.fullAt && now - s.fullAt >= 900 ? c.rows : null,
    };
    if (r.settings.style === "ink")
      v.show.inkRows = visibleInk(
        c.rows.slice(0, v.control ? rows.length : s.count),
      );
  }
  if (r.phase === "gallery")
    v.gallery = r.members.map((_, i) => {
      const c = r.cards.find((c) => c.owner === i);
      return {
        topic: c.topic,
        note: c.note,
        rows: c.final || raw(c),
        source: c.rows,
      };
    });
  if (["show", "gallery"].includes(r.phase))
    v.events = (r.events || []).filter((e) => now - e.time < 3000);
  return v;
}
