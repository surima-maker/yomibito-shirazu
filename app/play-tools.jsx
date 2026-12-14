"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { reactions } from "../lib/game-options.mjs";

export function VerticalText({ text }) {
  return (text || "").split(/([0-9]+)/).map((part, i) =>
    /^\d+$/.test(part) ? (
      <span key={i} className="upright">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

// Plain-text editing keeps the original characters. Only digit runs get an upright style.
export function VerseEditor({ value, onChange, label, max }) {
  const box = useRef(null),
    composing = useRef(false);
  function paint(text, caret) {
    const el = box.current;
    const nodes = text
      .split(/([0-9]+)/)
      .filter(Boolean)
      .map((part) => {
        if (!/^\d+$/.test(part)) return document.createTextNode(part);
        const span = document.createElement("span");
        span.className = "upright";
        span.textContent = part;
        return span;
      });
    el.replaceChildren(...nodes);
    if (caret == null) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    let left = caret;
    for (const item of nodes) {
      const node = item.firstChild || item;
      if (left <= node.length) {
        range.setStart(node, left);
        range.collapse(true);
        break;
      }
      left -= node.length;
    }
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  useLayoutEffect(() => {
    if (!composing.current && box.current.textContent !== value) paint(value);
  }, [value]);
  function commit() {
    if (composing.current) return;
    const el = box.current,
      sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    if (sel?.focusNode && el.contains(sel.focusNode))
      range.setEnd(sel.focusNode, sel.focusOffset);
    const text = el.innerText.replace(/\r/g, "").slice(0, max ?? Infinity);
    paint(text, Math.min(range.toString().length, text.length));
    onChange(text);
  }
  return (
    <div
      ref={box}
      className="verse-edit"
      role="textbox"
      aria-label={label}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      onInput={commit}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
        commit();
      }}
    />
  );
}

function coords(path) {
  const result = [];
  for (let i = 0; i < path.length; i += 4)
    result.push(
      parseInt(path.slice(i, i + 2), 16) +
        "," +
        parseInt(path.slice(i + 2, i + 4), 16),
    );
  return result;
}
export function Ink({ paths }) {
  return (
    <svg
      className="ink"
      viewBox="0 0 256 256"
      aria-label="手書き文字"
      role="img"
    >
      {paths.map((path, i) => {
        const points = coords(path);
        if (points.length === 1) {
          const [x, y] = points[0].split(",");
          return <circle key={i} cx={x} cy={y} r="3.5" fill="currentColor" />;
        }
        return (
          <polyline
            key={i}
            points={points.join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}
export function InkPad({ paths, set }) {
  const active = useRef(null);
  const undo = useCallback(() => {
    active.current = null;
    set((strokes) => (strokes.length ? strokes.slice(0, -1) : strokes));
  }, [set]);
  useEffect(() => {
    function takeUndo(e) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.target?.closest?.(
          "input,textarea,select,[contenteditable]:not([contenteditable=false])",
        )
      )
        return;
      e.preventDefault();
      if (!e.repeat) undo();
    }
    function onKeyDown(e) {
      if (e.altKey || e.shiftKey) return;
      if (
        e.key === "Undo" ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")
      )
        takeUndo(e);
    }
    function onBeforeInput(e) {
      if (e.inputType === "historyUndo") takeUndo(e);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("beforeinput", onBeforeInput);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("beforeinput", onBeforeInput);
    };
  }, [undo]);
  function point(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const hex = (n) =>
      Math.max(0, Math.min(255, Math.round(n * 255)))
        .toString(16)
        .padStart(2, "0");
    return (
      hex((e.clientX - rect.left) / rect.width) +
      hex((e.clientY - rect.top) / rect.height)
    );
  }
  return (
    <div>
      <div
        className="ink-pad"
        aria-label="指またはマウスで書く欄"
        onPointerDown={(e) => {
          if (e.button !== 0 || active.current !== null || paths.length >= 64)
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          active.current = e.pointerId;
          const p = point(e);
          set((old) => [...old, p]);
        }}
        onPointerMove={(e) => {
          if (active.current !== e.pointerId) return;
          const p = point(e);
          set((old) => {
            const last = old.at(-1);
            return !last || last.endsWith(p) || last.length >= 4096
              ? old
              : [...old.slice(0, -1), last + p];
          });
        }}
        onPointerUp={(e) => {
          if (active.current !== e.pointerId) return;
          active.current = null;
          const end = point(e);
          set((old) => {
            const last = old.at(-1);
            return !last || last.endsWith(end) || last.length >= 4096
              ? old
              : [...old.slice(0, -1), last + end];
          });
        }}
        onLostPointerCapture={() => {
          active.current = null;
        }}
      >
        <Ink paths={paths} />
      </div>
      <button
        type="button"
        disabled={!paths.length}
        onClick={undo}
        aria-keyshortcuts="Control+Z Meta+Z"
        title="Ctrl+Z / ⌘Z"
      >
        一筆戻す
      </button>{" "}
      <button type="button" disabled={!paths.length} onClick={() => set([])}>
        消す
      </button>
    </div>
  );
}

let audio, output;
const soundKey = "yomi-sound-enabled";
function applyVolume(enabled) {
  if (output) output.gain.setValueAtTime(enabled ? 1 : 0, audio.currentTime);
}
function unlock() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (!output) {
      output = audio.createGain();
      applyVolume(localStorage.getItem(soundKey) !== "off");
      output.connect(audio.destination);
    }
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {}
}
export function useUnlockSound() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    function sync() {
      const on = localStorage.getItem(soundKey) !== "off";
      setEnabled(on);
      applyVolume(on);
    }
    sync();
    window.addEventListener("storage", sync);
    function clickSound(e) {
      if (
        !e.target.closest?.("button:enabled") ||
        audio?.state !== "running" ||
        !output?.gain.value
      )
        return;
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        t = audio.currentTime;
      osc.frequency.setValueAtTime(590, t);
      osc.frequency.exponentialRampToValueAtTime(780, t + 0.045);
      gain.gain.setValueAtTime(0.035, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain);
      gain.connect(output);
      osc.start(t);
      osc.stop(t + 0.065);
    }
    document.addEventListener("click", clickSound, true);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("storage", sync);
      document.removeEventListener("click", clickSound, true);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  return {
    enabled,
    toggle() {
      const on = !enabled;
      localStorage.setItem(soundKey, on ? "on" : "off");
      setEnabled(on);
      unlock();
      applyVolume(on);
    },
  };
}
function beep(n) {
  if (audio?.state !== "running" || !output?.gain.value) return;
  const notes = n === 10 ? [1318, 1568, 1760] : [n === 1 ? 960 : 680];
  const start = audio.currentTime;
  notes.forEach((frequency, i) => {
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      t = start + i * 0.105;
    const tail = n === 10 && i === 2 ? 0.29 : 0.14;
    osc.type = n === 10 ? "triangle" : "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + tail);
    osc.connect(gain);
    gain.connect(output);
    osc.start(t);
    osc.stop(t + tail + 0.01);
  });
}
export function Countdown({ deadline, serverNow, active }) {
  const [seconds, set] = useState(0),
    offset = useRef(0),
    played = useRef(new Set());
  useEffect(() => {
    offset.current = serverNow ? serverNow - Date.now() : 0;
  }, [serverNow]);
  useEffect(() => {
    played.current.clear();
  }, [deadline]);
  useEffect(() => {
    if (!deadline) return;
    function update() {
      const n = Math.max(
        0,
        Math.ceil((deadline - Date.now() - offset.current) / 1000),
      );
      set(n);
      if (active && [10, 5, 4, 3, 2, 1].includes(n) && !played.current.has(n)) {
        played.current.add(n);
        beep(n);
      }
    }
    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [deadline, active]);
  return (
    <span className="timer">
      {deadline ? "残り " + seconds + " 秒" : "時間制限なし"}
    </span>
  );
}
export function TimeSetting({ label, value, set }) {
  const enabled = value != null && value !== 0;
  return (
    <div className="time-field">
      <label className="check">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => set(e.target.checked ? 45 : 0)}
        />
        {label}の制限時間
      </label>
      {enabled && (
        <label>
          秒数
          <input
            type="number"
            aria-label={label + "の秒数"}
            min="5"
            max="3600"
            value={value}
            onChange={(e) =>
              set(e.target.value === "" ? "" : Number(e.target.value))
            }
          />
        </label>
      )}
    </div>
  );
}
export function Moderation({ v, go }) {
  if (v.me !== v.host) return null;
  function kick(i) {
    if (
      window.confirm(v.members[i].name + "さんをこの部屋から退出させますか？")
    )
      go({ type: "kick", target: i });
  }
  return (
    <details className="moderation">
      <summary>部屋の管理</summary>
      {v.members.map(
        (p, i) =>
          i !== v.me &&
          !p.kicked && (
            <div className="person" key={i}>
              {p.name}
              <button onClick={() => kick(i)}>退出させる</button>
            </div>
          ),
      )}
      {v.phase !== "lobby" && (
        <button
          onClick={() => {
            if (window.confirm("この回を終了し、全員で待合室に戻りますか？"))
              go({ type: "returnLobby" });
          }}
        >
          全員で待合室に戻る
        </button>
      )}
    </details>
  );
}
export function ReactionBar({ v, go }) {
  const seen = useRef(new Map()),
    [flying, setFlying] = useState([]);
  useEffect(() => {
    const now = Date.now(),
      arrivals = [];
    for (const [id, time] of seen.current)
      if (now - time > 10000) seen.current.delete(id);
    for (const e of v.events || [])
      if (!seen.current.has(e.id)) {
        seen.current.set(e.id, now);
        arrivals.push(e);
      }
    if (arrivals.length) setFlying((old) => [...old, ...arrivals].slice(-64));
  }, [v.events]);
  const finish = (id) => setFlying((old) => old.filter((e) => e.id !== id));
  return (
    <>
      <div className="reaction-bar" aria-label="リアクション">
        {reactions.map((emoji, i) => (
          <button
            key={emoji}
            aria-label={
              ["笑い泣き", "ハート", "賛成", "反対", "うんち", "怒り"][i]
            }
            onClick={() => go({ type: "react", emoji })}
          >
            {emoji}
          </button>
        ))}
      </div>
      <div className="reaction-sky" aria-hidden="true">
        {flying.map((e) => (
          <FloatingEmoji key={e.id} event={e} finish={finish} />
        ))}
      </div>
    </>
  );
}
function FloatingEmoji({ event, finish }) {
  const n = parseInt(event.id.slice(0, 8), 16);
  const style = {
    left: 12 + (n % 76) + "%",
    "--drift": ((n >>> 8) % 65) - 32 + "px",
    "--sway": ((n >>> 16) % 85) - 42 + "px",
    "--rise": 40 + ((n >>> 20) % 30) + "dvh",
  };
  return (
    <span style={style} onAnimationEnd={() => finish(event.id)}>
      {event.emoji}
    </span>
  );
}
