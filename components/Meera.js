"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// Chat lives only in memory: refreshing the page starts a fresh conversation.

const SUGGESTIONS = [
  "How are NIFTY and SENSEX doing today?",
  "Compare TCS and Infosys fundamentals",
  "Any dividend announcements in today's feed?",
  "What did Reliance announce in the last 30 days?",
];

// Voice languages (ISO-639-1). Picking one makes transcription far more accurate than auto-detect.
const LANGS = [
  ["", "Auto"], ["en", "English"], ["hi", "हिंदी"], ["gu", "ગુજરાતી"], ["mr", "मराठी"], ["ta", "தமிழ்"],
  ["te", "తెలుగు"], ["bn", "বাংলা"], ["kn", "ಕನ್ನಡ"], ["ml", "മലയാളം"], ["pa", "ਪੰਜਾਬੀ"],
];

const TOOL_LABEL = {
  search_company: "Finding company",
  get_quotes: "Live prices",
  get_fundamentals: "Fundamentals",
  get_price_history: "Price history",
  get_live_feed: "NSE/BSE live feed",
  get_announcements_history: "NSE filings",
};

/* ---------- tiny, safe markdown renderer (no innerHTML) ---------- */
function inline(text, key = "") {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\((https?:\/\/[^)\s]+)\)|https?:\/\/[^\s)]+|`[^`]+`)/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<b key={key + i++}>{t.slice(2, -2)}</b>);
    else if (t.startsWith("[")) {
      const label = t.slice(1, t.indexOf("]"));
      out.push(<a key={key + i++} href={m[2]} target="_blank" rel="noreferrer">{label}</a>);
    } else if (t.startsWith("`")) out.push(<code key={key + i++}>{t.slice(1, -1)}</code>);
    else out.push(<a key={key + i++} href={t} target="_blank" rel="noreferrer">link ↗</a>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Markdown({ text }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split("|").map((c) => c.trim()));
        i++;
      }
      blocks.push(
        <div className="m-tablewrap" key={blocks.length}>
          <table className="m-table">
            <thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c, "h" + j)}</th>)}</tr></thead>
            <tbody>{rows.slice(1).map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c, `c${ri}${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      continue;
    }
    if (/^\s*([-*•]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items = [];
      while (i < lines.length && /^\s*([-*•]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*•]|\d+\.)\s+/, ""));
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(<Tag key={blocks.length}>{items.map((t, j) => <li key={j}>{inline(t, "l" + j)}</li>)}</Tag>);
      continue;
    }
    if (/^#{1,6}\s/.test(l)) { blocks.push(<p key={blocks.length} className="m-h">{inline(l.replace(/^#+\s/, ""))}</p>); i++; continue; }
    if (!l.trim()) { i++; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(\||[-*•]\s|\d+\.\s|#)/.test(lines[i])) { para.push(lines[i]); i++; }
    blocks.push(<p key={blocks.length}>{inline(para.join(" "), "p" + blocks.length)}</p>);
  }
  return <>{blocks}</>;
}

/* ---------- widget ---------- */
export default function Meera() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]); // {role, content, tools?, error?}
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(false);
  const [rec, setRec] = useState("idle"); // idle | recording | transcribing
  const [secs, setSecs] = useState(0);
  const [micErr, setMicErr] = useState("");
  const [lang, setLang] = useState("");
  const recRef = useRef(null);
  const path = usePathname();
  const bodyRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy, open]);
  useEffect(() => { if (open) { setUnread(false); setTimeout(() => inputRef.current?.focus(), 50); } }, [open]);

  /* ---------- voice: record → transcribe → send ---------- */
  const startRec = async () => {
    setMicErr("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMicErr("Voice input isn't supported in this browser."); return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setMicErr("Microphone access was blocked. Allow the mic for this site and try again."); return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      clearInterval(recRef.current?.timer);
      clearTimeout(recRef.current?.limit);
      const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
      if (recRef.current?.cancelled || blob.size < 1500) { setRec("idle"); return; }
      setRec("transcribing");
      try {
        const fd = new FormData();
        fd.append("audio", blob, "speech");
        if (recRef.current?.lang) fd.append("language", recRef.current.lang);
        const r = await fetch("/api/transcribe", { method: "POST", body: fd });
        const j = await r.json();
        if (j.error) throw new Error(j.error);
        if (!j.text) { setMicErr("I couldn't hear anything. Please try again a little closer to the mic."); setRec("idle"); return; }
        setRec("idle");
        send(j.text, true, recRef.current?.lang || "");
      } catch (e) {
        setMicErr(e.message || "Couldn't transcribe. Please try again.");
        setRec("idle");
      }
    };
    recRef.current = { mr, cancelled: false, lang };
    mr.start();
    setSecs(0);
    setRec("recording");
    recRef.current.timer = setInterval(() => setSecs((x) => x + 1), 1000);
    recRef.current.limit = setTimeout(() => mr.state === "recording" && mr.stop(), 60000); // max 1 minute
  };
  const stopRec = (cancel = false) => {
    const r = recRef.current;
    if (!r?.mr || r.mr.state !== "recording") return;
    r.cancelled = cancel;
    r.mr.stop();
  };
  useEffect(() => () => stopRec(true), []);
  useEffect(() => { if (!open) stopRec(true); }, [open]);

  const send = async (text, voice = false, voiceLang = "", display = "") => {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    const next = [...msgs, { role: "user", content: q, voice, display }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const r = await fetch("/api/meera", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          page: path,
          lang: voiceLang || lang,
          messages: next.filter((m) => !m.error).map(({ role, content }) => ({ role, content })),
        }),
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error);
      setMsgs((m) => [...m, { role: "assistant", content: j.reply, tools: [...new Set(j.tools || [])] }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: `Sorry, something went wrong: ${e.message}`, error: true }]);
    }
    setBusy(false);
    if (!open) setUnread(true);
  };

  // Other screens (e.g. Portfolio Challenge) can open Meera with a question: window.dispatchEvent(new CustomEvent("meera:ask", {detail:{text}}))
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    const h = (e) => { const t = e.detail?.text; if (!t) return; setOpen(true); setTimeout(() => sendRef.current(t, false, "", e.detail?.label || ""), 60); };
    window.addEventListener("meera:ask", h);
    return () => window.removeEventListener("meera:ask", h);
  }, []);

  return (
    <>
      {!open && (
        <button className="m-fab" onClick={() => setOpen(true)} aria-label="Chat with Meera">
          <span className="m-avatar">M</span>
          <span className="m-fab-text">Ask Meera</span>
          {unread && <span className="m-dot" />}
        </button>
      )}

      {open && (
        <div className="m-panel" role="dialog" aria-label="Meera AI assistant">
          <div className="m-head">
            <span className="m-avatar lg">M<span className="m-online" /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="m-name">Meera</div>
              <div className="m-sub">AI market analyst · NSE &amp; BSE data</div>
            </div>
            {msgs.length > 0 && (
              <button className="m-icon" title="New chat" onClick={() => setMsgs([])} disabled={busy}>⟲</button>
            )}
            <button className="m-icon" title="Minimise" onClick={() => setOpen(false)}>—</button>
          </div>

          <div className="m-body" ref={bodyRef}>
            {msgs.length === 0 && (
              <div className="m-welcome">
                <div className="m-bubble bot">
                  <p>Hi, I&apos;m <b>Meera</b> 👋</p>
                  <p>Ask me anything about NSE/BSE companies — live prices, fundamentals, comparisons, price history, today&apos;s exchange feed or a company&apos;s past announcements. I answer from the dashboard&apos;s live data.</p>
                  <p className="m-langs">🎤 Tap the mic to ask by voice. Pick your language next to the mic (English, हिंदी, ગુજરાતી, मराठी, தமிழ், తెలుగు, বাংলা, ಕನ್ನಡ, മലയാളം, ਪੰਜਾਬੀ) for the best accuracy.</p>
                </div>
                <div className="m-sugs">
                  {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`m-row ${m.role === "user" ? "me" : ""}`}>
                <div className={`m-bubble ${m.role === "user" ? "user" : "bot"} ${m.error ? "err" : ""}`}>
                  {m.role === "user" ? <>{m.voice && <span className="m-vtag">🎤</span>}{m.display || m.content}</> : <Markdown text={m.content} />}
                  {m.tools?.length > 0 && (
                    <div className="m-src">{m.tools.map((t) => <span key={t}>{TOOL_LABEL[t] || t}</span>)}</div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="m-row">
                <div className="m-bubble bot m-typing"><span /><span /><span /><em>Checking the data…</em></div>
              </div>
            )}
          </div>

          {micErr && <div className="m-micerr">{micErr}<button onClick={() => setMicErr("")}>×</button></div>}
          {rec !== "idle" ? (
            <div className="m-recbar">
              {rec === "recording" ? (
                <>
                  <span className="m-recdot" />
                  <span className="m-rectime">Listening… {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
                  <span className="m-wave"><i /><i /><i /><i /><i /></span>
                  <button className="m-reccancel" onClick={() => stopRec(true)} title="Cancel">Cancel</button>
                  <button className="m-recstop" onClick={() => stopRec(false)} title="Stop and send">■ Send</button>
                </>
              ) : (
                <><span className="m-spin" /><span className="m-rectime">Transcribing your voice…</span></>
              )}
            </div>
          ) : (
          <form className="m-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <select className="m-lang" value={lang} onChange={(e) => setLang(e.target.value)} title="Voice language" aria-label="Voice language">
              {LANGS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
            </select>
            <button type="button" className="m-mic" onClick={startRec} disabled={busy} aria-label="Ask by voice" title="Ask by voice">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a1 1 0 1 1 2 0 7 7 0 0 1-6 6.93V21h3a1 1 0 1 1 0 2H8a1 1 0 1 1 0-2h3v-2.07A7 7 0 0 1 5 12a1 1 0 1 1 2 0 5 5 0 0 0 10 0Z"/></svg>
            </button>
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={1000}
              placeholder="Type or speak…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send">➤</button>
          </form>
          )}
          <div className="m-foot">Answers use live data and may be delayed. Not investment advice. Chat clears on refresh.</div>
        </div>
      )}
    </>
  );
}
