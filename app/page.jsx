"use client";
import { useState, useEffect, useRef } from "react";
import { hiraganaSound, soundHint } from "../lib/hiragana.mjs";
import { topicTemplates, fillTopic } from "../lib/game-options.mjs";
import {
  VerticalText,
  VerseEditor,
  Ink,
  InkPad,
  Countdown,
  useUnlockSound,
  TimeSetting,
  Moderation,
  ReactionBar,
} from "./play-tools";
const label = {
  lobby: "待合室",
  topics: "お題決め",
  write: "作句",
  edit: "清書",
  show: "発表",
  gallery: "句集",
};
const digits = ["一", "二", "三", "四", "五"];
function Seal() {
  return (
    <span className="seal" aria-hidden="true">
      詠
    </span>
  );
}
function Header({ phase, sound }) {
  return (
    <header>
      <span className="wordmark">
        <Seal />
        詠み人知らず
      </span>
      <div className="header-controls">
        <button
          type="button"
          aria-pressed={sound.enabled}
          onClick={sound.toggle}
        >
          SE {sound.enabled ? "オン" : "オフ"}
        </button>
        <span className="pill">
          <b /> {phase ? label[phase] : "オンライン句会"}
        </span>
      </div>
    </header>
  );
}
function Artwork() {
  return (
    <div className="art" aria-hidden="true">
      <div className="sun" />
      <div className="ridge far" />
      <div className="ridge near" />
      <div className="waves" />
      <div className="slip s1">水の音</div>
      <div className="slip s2">蛙飛びこむ</div>
      <div className="slip s3">古池や</div>
    </div>
  );
}
function Lines({ rows, lit, inkRows }) {
  return (
    <div className="scroll">
      <div className={inkRows ? "columns ink-columns" : "columns"}>
        {rows.map((r, i) => (
          <div
            className={"verse " + (lit != null && i >= lit ? "unlit" : "")}
            key={i}
          >
            {inkRows ? (
              inkRows[i]
                .filter((x) => x.ink || x.k)
                .map((x, j) =>
                  x.ink ? (
                    <Ink key={j} paths={x.ink} />
                  ) : (
                    <span key={j}>{x.k}</span>
                  ),
                )
            ) : (
              <VerticalText text={r || "　"} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
function Source({ rows, people }) {
  const [pick, set] = useState(null);
  return (
    <section className="source">
      <h3>もとの句</h3>
      <div className="scroll">
        <div className="columns">
          {rows.map((row, i) => (
            <div className="verse cells" key={i}>
              {row.map((x, j) => {
                const who =
                  people[x.by].name +
                  (x.auto ? "（自動入力）" : x.k ? "" : "（字足らず）");
                return (
                  <button
                    key={j}
                    className="cell"
                    title={who}
                    aria-label={(x.k || "空欄") + "・" + who}
                    onFocus={() => set(who)}
                    onMouseEnter={() => set(who)}
                    onClick={() => set(who)}
                  >
                    {x.ink ? <Ink paths={x.ink} /> : x.k || "□"}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <small aria-live="polite">{pick || "一音に触れて書き手を確認"}</small>
    </section>
  );
}
function Lobby({ v, go, invite, leave }) {
  const [s, set] = useState(v.settings);
  const own = v.me === v.host;
  const [template, setTemplate] = useState(null),
    [word, setWord] = useState("");
  const topic = template ? fillTopic(template, word) : s.topic;
  function chooseIdea(t) {
    const next = topicTemplates.find((item) => item.key === t);
    setTemplate(next ?? null);
    setWord("");
    const value = next ? "" : t;
    field("topic", value);
    go({ type: "choose", value });
  }
  const field = (k, val) => set((p) => ({ ...p, [k]: val }));
  function start() {
    const awaySeats = v.members.flatMap((p, i) => (p.online ? [] : [i]));
    if (awaySeats.length) {
      const names = awaySeats.map((i) => v.members[i].name).join("、");
      if (
        !window.confirm(
          "離席中の方（" + names + "）を退出させて、句会を始めますか？",
        )
      )
        return;
    }
    go({ type: "start", settings: { ...s, topic }, awaySeats });
  }
  useEffect(() => {
    field("topic", v.settings.topic);
  }, [v.settings.topic]);
  return (
    <>
      <h1>句会の待合室</h1>
      <div className="grid">
        <section className="panel">
          <h2>お題とルール</h2>
          {own ? (
            <>
              <label>
                お題の決め方
                <select
                  value={s.mode}
                  onChange={(e) => field("mode", e.target.value)}
                >
                  <option value="common">みんなでひとつ</option>
                  <option value="each">カードごとに決める</option>
                </select>
              </label>
              {s.mode === "common" && (
                <>
                  {template ? (
                    <>
                      <label>
                        {template.pattern}
                        <input
                          key={template.key}
                          autoFocus
                          maxLength={60 - template.key.length}
                          value={word}
                          placeholder={template.hint}
                          onChange={(e) => setWord(e.target.value)}
                          onBlur={() => {
                            if (topic !== v.settings.topic)
                              go({ type: "choose", value: topic });
                          }}
                        />
                      </label>
                      {topic && <p>お題「{topic}」</p>}
                      <button
                        onClick={() => {
                          field("topic", topic);
                          setTemplate(null);
                        }}
                      >
                        通常のお題に戻す
                      </button>
                    </>
                  ) : (
                    <label>
                      共通のお題
                      <input
                        placeholder="例：朝"
                        maxLength={60}
                        value={s.topic}
                        onChange={(e) => field("topic", e.target.value)}
                        onBlur={() => {
                          if (s.topic !== v.settings.topic)
                            go({ type: "choose", value: s.topic });
                        }}
                      />
                    </label>
                  )}
                  <button
                    className="quiet"
                    onClick={() => go({ type: "ideas" })}
                  >
                    候補を出す
                  </button>
                  <div className="chips">
                    {v.ideas?.map((t) => (
                      <button key={t} onClick={() => chooseIdea(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <label>
                作句モード
                <select
                  value={s.style || "normal"}
                  onChange={(e) => field("style", e.target.value)}
                >
                  <option value="normal">一音</option>
                  <option value="free">自由</option>
                  <option value="ink">手書き</option>
                </select>
              </label>
              <div className="pair">
                <label>
                  句の形式
                  <select
                    value={s.form}
                    onChange={(e) => field("form", e.target.value)}
                  >
                    <option value="575">五・七・五</option>
                    <option value="57577">五・七・五・七・七</option>
                  </select>
                </label>
              </div>
              <TimeSetting
                label="作句"
                value={s.seconds}
                set={(n) => field("seconds", n)}
              />
              {s.mode === "each" && (
                <TimeSetting
                  label="個別のお題決め"
                  value={s.topicSeconds}
                  set={(n) => field("topicSeconds", n)}
                />
              )}
              {s.style !== "ink" && (
                <TimeSetting
                  label="清書"
                  value={s.editSeconds}
                  set={(n) => field("editSeconds", n)}
                />
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={s.skip}
                  onChange={(e) => field("skip", e.target.checked)}
                />
                字足らずを使う
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={s.extra}
                  onChange={(e) => field("extra", e.target.checked)}
                />
                字余りを使う
              </label>
              {s.extra && (
                <label>
                  一区切りの追加上限（音）
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={s.max}
                    onChange={(e) => field("max", Number(e.target.value))}
                  />
                </label>
              )}
              <button
                className="primary"
                disabled={
                  v.members.filter((p) => p.online).length < 2 ||
                  (s.mode === "common" && template && !topic)
                }
                onClick={start}
              >
                句会を始める
              </button>
            </>
          ) : (
            <>
              <p>部屋主がお題とルールを決めています。</p>
              {v.settings.topic && <h3>お題「{v.settings.topic}」</h3>}
              {v.ideas?.length > 0 && <p>候補　{v.ideas.join("・")}</p>}
            </>
          )}
        </section>
        <section className="panel">
          <h2>
            参加者 <small>{v.members.length} 人</small>
          </h2>
          {v.members.map((p, i) => (
            <p key={i} className="person">
              {p.name}
              <small>
                {i === v.host ? "部屋主" : ""} {p.online ? "" : "離席中"}
              </small>
            </p>
          ))}
          <button onClick={invite}>招待リンクをコピー</button>
          <button onClick={leave}>退出する</button>
          <Moderation v={v} go={go} />
        </section>
      </div>
    </>
  );
}
function Topic({ v, go }) {
  const [t, set] = useState("");
  return (
    <section className="panel">
      <h1>カードのお題</h1>
      {v.hasTopic ? (
        <p>みんなのお題を待っています。</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go({ type: "topic", value: t });
          }}
        >
          <label>
            みんなに詠んでほしいお題
            <input
              value={t}
              onChange={(e) => set(e.target.value)}
              maxLength={60}
              required
            />
          </label>
          <button className="primary">お題を決める</button>
        </form>
      )}
    </section>
  );
}
function Write({ v, go }) {
  const [kana, set] = useState(v.writeDraft?.k ?? ""),
    [paths, setPaths] = useState(v.writeDraft?.ink ?? []);
  const free = v.settings.style === "free",
    ink = v.settings.style === "ink";
  const [composing, setComposing] = useState(false);
  const sound = ink ? paths.length : free ? kana : hiraganaSound(kana);
  const invalid = !!kana && !composing && !sound;

  const submit = (blank, more) =>
    go({
      type: "sound",
      blank,
      more,
      value: kana,
      ...(ink ? { ink: paths } : {}),
    });
  return (
    <>
      <div className="titleRow">
        <h1>{v.card ? "お題「" + v.card.topic + "」" : "字余りの時間"}</h1>
      </div>
      <div className="grid">
        <section className="paper">
          {v.card ? (
            <div className="scroll">
              <div className="columns">
                {v.card.rows.map((r, i) => (
                  <div
                    className={"verse cells" + (free ? " free-cells" : "")}
                    key={i}
                  >
                    {Array.from(
                      {
                        length: Math.max(
                          v.sizes[i],
                          r.length,
                          i === v.line ? v.pos + v.bonus + 1 : 0,
                        ),
                      },
                      (_, j) => (
                        <span
                          key={j}
                          className={
                            "slot " +
                            (i === v.line && j === v.pos + v.bonus && !v.sent
                              ? "active"
                              : "")
                          }
                        >
                          {v.card.inkRows?.[i]?.[j]?.ink ? (
                            <Ink paths={v.card.inkRows[i][j].ink} />
                          ) : r[j] === undefined ? (
                            "·"
                          ) : (
                            <VerticalText text={r[j] || "□"} />
                          )}
                        </span>
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p>ほかのカードの字余りを待っています。</p>
          )}
        </section>
        <section className="panel">
          <h2>
            {v.bonus
              ? "字余り"
              : free
                ? "言葉をつなぐ"
                : ink
                  ? "手書きでつなぐ"
                  : "一音をつなぐ"}
          </h2>
          {v.card && !v.sent ? (
            <>
              <div className="sound-input">
                <span>
                  {digits[v.line]}列目・{v.pos + v.bonus + 1}音目
                </span>
                {ink ? (
                  <InkPad paths={paths} set={setPaths} />
                ) : free ? (
                  <textarea
                    value={kana}
                    onChange={(e) => set(e.target.value)}
                    aria-label="今回の入力"
                    placeholder="文字・記号・絵文字を自由に入力"
                  />
                ) : (
                  <input
                    maxLength={8}
                    value={kana}
                    onChange={(e) => set(e.target.value)}
                    aria-label="今回の一音"
                    placeholder="ひらがな一音・ー"
                    autoComplete="off"
                    onCompositionStart={() => setComposing(true)}
                    onCompositionEnd={(e) => {
                      set(e.currentTarget.value);
                      setComposing(false);
                    }}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? "sound-hint" : undefined}
                  />
                )}
              </div>
              {invalid && (
                <p id="sound-hint" role="status">
                  {soundHint}
                </p>
              )}
              <button
                className="primary"
                disabled={composing || !sound}
                onClick={() => submit(false, false)}
              >
                {v.bonus
                  ? "ここで区切る"
                  : free || ink
                    ? "確定する"
                    : "一音を確定"}
              </button>
              {v.canMore && (
                <button
                  disabled={composing || !sound}
                  onClick={() => submit(false, true)}
                >
                  確定して字余りを頼む
                </button>
              )}
              {!v.bonus && v.settings.skip && (
                <button onClick={() => submit(true, false)}>
                  字足らず（空欄）
                </button>
              )}
            </>
          ) : (
            <>
              <p>あと {v.pending} 枚の確定を待っています。</p>
              {v.sent && v.pending > 0 && (
                <button onClick={() => go({ type: "reopenSound" })}>
                  書き直す
                </button>
              )}
            </>
          )}
          {v.canAdvanceWrite && (
            <button onClick={() => go({ type: "advanceWrite" })}>
              次の文字に進む
            </button>
          )}
        </section>
      </div>
    </>
  );
}
function Edit({ v, go }) {
  const key = "verse-draft-" + v.id + "-" + v.round + "-" + v.me;
  const [draft, set] = useState(() => {
    try {
      return (
        JSON.parse(sessionStorage.getItem(key)) || {
          rows: v.edit.rows,
          note: "",
        }
      );
    } catch {
      return { rows: v.edit.rows, note: "" };
    }
  });
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify(draft));
  }, [draft, key]);
  return (
    <section className="panel">
      <h2>
        清書する <small>お題「{v.edit.topic}」</small>
      </h2>
      <p>読みをそのままに、好きな表記で詠みましょう。</p>
      <div className="scroll">
        <div className="columns editcols">
          {draft.rows.map((r, i) => (
            <label key={i}>
              {digits[i]}列目
              <VerseEditor
                label={digits[i] + "列目の清書"}
                max={v.settings.style === "free" ? undefined : 100}
                value={r}
                onChange={(value) =>
                  set({
                    ...draft,
                    rows: draft.rows.map((x, j) => (i === j ? value : x)),
                  })
                }
              />
              <small>{v.edit.rows[i]}</small>
            </label>
          ))}
        </div>
      </div>
      <label>
        どんな時の一句？（任意）
        <input
          value={draft.note}
          maxLength={160}
          onChange={(e) => set({ ...draft, note: e.target.value })}
        />
      </label>
      <button
        className="primary"
        onClick={() => go({ type: "ready", ...draft })}
      >
        準備できた
      </button>
    </section>
  );
}
function Show({ v, go }) {
  const s = v.show;
  const [mode, set] = useState("one"),
    [note, setNote] = useState(s.note || "");
  return (
    <>
      {v.edit && <Edit v={v} go={go} />}
      {v.control && v.settings.style === "ink" && !s.count && (
        <label>
          どんな時の一句？（任意）
          <input
            maxLength={160}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button onClick={() => go({ type: "inkNote", note })}>
            ひと言を表示
          </button>
        </label>
      )}
      <div className="note">{s.note}</div>
      <div className="stage">
        <section className={"paper " + (!v.control && !s.count ? "back" : "")}>
          <small>{s.topic}</small>
          {s.rows.length ? (
            <Lines
              rows={s.rows}
              inkRows={s.inkRows}
              lit={v.control ? s.count : undefined}
            />
          ) : (
            <span className="backmark">詠</span>
          )}
        </section>
        {s.source && <Source rows={s.source} people={v.members} />}
      </div>
      {v.canAdvanceShow && (
        <button onClick={() => go({ type: "advanceShow" })}>
          次に進む（部屋主）
        </button>
      )}
      {v.defer && (
        <button onClick={() => go({ type: "defer" })}>
          不在のため最後に回す
        </button>
      )}
      {v.control && (
        <div className="toolbar">
          {!s.count && (
            <label>
              公開方法
              <select value={mode} onChange={(e) => set(e.target.value)}>
                <option value="one">一列ずつ</option>
                <option value="all">全文を一度に</option>
              </select>
            </label>
          )}
          {s.count < s.total ? (
            <button
              className="primary"
              onClick={() => go({ type: "reveal", mode, note })}
            >
              {s.count ? "次の列を見せる" : "カードをめくる"}
            </button>
          ) : (
            <button
              className="primary"
              disabled={!s.source}
              onClick={() => go({ type: "next" })}
            >
              次へ進む
            </button>
          )}
          <small>
            公開中 {s.count} / {s.total} 列
          </small>
        </div>
      )}
    </>
  );
}
export default function Page() {
  const sound = useUnlockSound();
  const [v, setV] = useState(null),
    [id, setId] = useState(""),
    [name, setName] = useState(""),
    [msg, notify] = useState(""),
    [copy, setCopy] = useState(false),
    [loaded, load] = useState(false);
  const key = useRef(""),
    state = useRef(null),
    chain = useRef(Promise.resolve()),
    alive = useRef(true);
  async function request(b) {
    const res = await fetch("/api/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...b, key: key.current }),
    });
    const data = await res.json();
    if ([423, 410, 404].includes(res.status)) {
      state.current = null;
      setV(null);
      setCopy(false);
      setId("");
      history.replaceState(null, "", location.pathname);
      key.current = crypto.randomUUID();
    }
    if (res.status === 403 && b.type === "poll") {
      if (localStorage.getItem("yomi-seat-" + b.id) === key.current)
        localStorage.removeItem("yomi-seat-" + b.id);
      state.current = null;
      setV(null);
      setCopy(false);
      key.current = crypto.randomUUID();
    }
    if (!res.ok) throw Error(data.error || "接続できませんでした。");
    if (alive.current && !data.left) {
      state.current = data;
      setV(data);
    }
    return data;
  }
  function enqueue(f) {
    chain.current = chain.current.then(f).catch((e) => notify(e.message));
  }
  useEffect(() => {
    alive.current = true;
    const rid = new URLSearchParams(location.search).get("room") || "";
    setId(rid);
    const known = rid && localStorage.getItem("yomi-seat-" + rid);
    key.current = known || crypto.randomUUID();
    setName(localStorage.getItem("yomi-name") || "");
    if (known) enqueue(() => request({ type: "poll", id: rid }));
    load(true);
    let timer;
    let stopped = false;
    const poll = () => {
      if (stopped) return;
      enqueue(async () => {
        try {
          if (!stopped && state.current)
            await request({ type: "poll", id: state.current.id });
        } finally {
          if (!stopped) timer = setTimeout(poll, 1200);
        }
      });
    };
    timer = setTimeout(poll, 1200);
    return () => {
      alive.current = false;
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  const enter = (e) => {
    e.preventDefault();
    enqueue(async () => {
      if (state.current) return;
      notify("");
      const d = await request({ type: id ? "join" : "create", id, name });
      localStorage.setItem("yomi-seat-" + d.id, key.current);
      localStorage.setItem("yomi-name", name);
      history.replaceState(null, "", "?room=" + d.id);
      setId(d.id);
    });
  };
  const go = (a) => {
    const step = v.step;
    enqueue(async () => {
      notify("");
      await request({ ...a, step, id: v.id });
    });
  };
  const leave = () =>
    enqueue(async () => {
      const current = state.current;
      if (!current) return;
      await request({ type: "leave", id: current.id });
      localStorage.removeItem("yomi-seat-" + current.id);
      state.current = null;
      location.replace(location.pathname);
    });
  const invite = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      notify("招待リンクをコピーしました。");
    } catch {
      setCopy(true);
    }
  };
  return (
    <>
      <Header phase={v?.phase} sound={sound} />
      <main>
        {!v ? (
          <div className="welcome">
            <div className="intro">
              <span className="kicker">オンライン連句遊び</span>
              <h1>
                詠み人
                <span>
                  知らず<span className="dot">。</span>
                </span>
              </h1>
              <p>
                ひとり一音、みんなで一句。
                <br />
                カードを回して、ことばをつなごう。
              </p>
              <form onSubmit={enter}>
                <label>
                  あなたの名前
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={24}
                    placeholder="名前を入力"
                    required
                  />
                </label>
                <button className="primary" disabled={!loaded}>
                  {id ? "この句会に参加する" : "部屋をつくる"}
                </button>
              </form>
            </div>
            <Artwork />
          </div>
        ) : (
          <div className="game">
            {v.phase === "lobby" && (
              <Lobby
                key={v.round}
                v={v}
                go={go}
                invite={invite}
                leave={leave}
              />
            )}
            {copy && (
              <label>
                招待リンク
                <input
                  readOnly
                  value={location.href}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            )}
            {["topics", "write", "edit"].includes(v.phase) && (
              <Countdown
                deadline={v.deadline}
                serverNow={v.serverNow}
                active={
                  v.phase === "write"
                    ? !!v.card && !v.sent
                    : v.phase === "topics"
                      ? !v.hasTopic
                      : !v.ready
                }
              />
            )}
            {v.phase === "topics" && <Topic v={v} go={go} />}
            {v.phase === "write" && (
              <Write
                key={`${v.step}-${v.sent ? "sent" : "open"}`}
                v={v}
                go={go}
              />
            )}
            {v.phase === "edit" &&
              (v.edit ? (
                <Edit v={v} go={go} />
              ) : (
                <section className="panel">
                  <h1>清書できました</h1>
                  <p>みんなの準備を待っています。</p>
                </section>
              ))}
            {v.canAdvanceEdit && (
              <div className="toolbar">
                <button onClick={() => go({ type: "advanceEdit" })}>
                  発表へ進む（部屋主）
                </button>
                <small>未確定の句は元のかなで発表します。</small>
              </div>
            )}
            {v.phase === "show" && <Show key={v.presenterTurn} v={v} go={go} />}
            {v.phase === "gallery" && (
              <>
                <h1>みんなの句集</h1>
                <div className="gallery">
                  {v.gallery.map((c, i) => (
                    <article className="paper" key={i}>
                      <small>お題「{c.topic}」</small>
                      <p>{c.note}</p>
                      <Lines
                        rows={c.rows}
                        inkRows={v.settings.style === "ink" ? c.source : null}
                      />
                      <details>
                        <summary>もとの句を見る</summary>
                        <Source rows={c.source} people={v.members} />
                      </details>
                    </article>
                  ))}
                </div>
                {v.host === v.me ? (
                  <button
                    className="primary"
                    onClick={() => go({ type: "again" })}
                  >
                    もう一度遊ぶ
                  </button>
                ) : (
                  <p>次の句会は部屋主が始めます。</p>
                )}
              </>
            )}
            {["show", "gallery"].includes(v.phase) && (
              <ReactionBar v={v} go={go} />
            )}
            {v.phase !== "lobby" && <Moderation v={v} go={go} />}
          </div>
        )}
        {msg && (
          <div role="status" className="toast">
            {msg}
            <button aria-label="閉じる" onClick={() => notify("")}>
              ×
            </button>
          </div>
        )}
      </main>
    </>
  );
}
