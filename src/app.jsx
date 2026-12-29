const { useState, useEffect, useRef, createContext, useContext } = React;

/* ---------- settings & small helpers ---------- */
// ?debug: errors that are safe to ignore (storage blocked, no audio, …) are logged instead of swallowed
const quiet = (e) => { if (/[?&]debug\b/.test(location.search)) console.debug("(ignored)", e); };
const Ctx = createContext(null);
const useApp = () => useContext(Ctx);
const store = {
  get(k, d) { try { const v = localStorage.getItem("sambodhaya-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("sambodhaya-" + k, JSON.stringify(v)); } catch (e) { quiet(e); } },
  del(k) { try { localStorage.removeItem("sambodhaya-" + k); } catch (e) { quiet(e); } },
};
// Anonymous visit counts (netlify/functions/track.mjs), as in the 3D temple (src/world.js): which pages a visit opens,
// whether it goes into the 3D temple, and whether a donation notice is sent (never the amount); never who the visitor
// is. A random id for this browser tab only, no cookies; off with Do Not Track or Global Privacy Control, and away from
// the live site unless ?track is in the address.
const track = (() => {
  const live = /(^|\.)sambodhaya\.(org|netlify\.app)$/.test(location.hostname) || /[?&]track\b/.test(location.search);
  if (!live || navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return () => {};
  let v = null; try { v = sessionStorage.getItem("sambodhaya-visit"); } catch (e) { quiet(e); }
  if (!v || !/^[a-z0-9]{8,24}$/.test(v)) { v = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join(""); try { sessionStorage.setItem("sambodhaya-visit", v); } catch (e) { quiet(e); } }
  const t0 = performance.now(), sent = new Set(), q = [], sec = () => Math.round((performance.now() - t0) / 1000);
  const touch = matchMedia("(pointer: coarse)").matches, device = touch ? (Math.min(screen.width, screen.height) < 600 ? "phone" : "tablet") : "desktop";
  const flush = () => {
    if (!q.length) return;
    const body = JSON.stringify({ v, p: "site", d: device, l: store.get("settings", {}).lang === "en" ? "en" : "th", e: q.splice(0, 40) });
    if (!(navigator.sendBeacon && navigator.sendBeacon("/.netlify/functions/track", new Blob([body], { type: "application/json" })))) fetch("/.netlify/functions/track", { method: "POST", body, keepalive: true }).catch(() => {});
  };
  setInterval(flush, 15000);
  addEventListener("visibilitychange", () => { if (document.hidden) { q.push(["hide", sec()]); flush(); } });
  addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="world.html"]'); if (a) { q.push(["s_to3d", sec()]); flush(); } }, true); // (before the page goes)
  return (ev) => { if (sent.has(ev)) return; sent.add(ev); q.push([ev, sec()]); if (q.length >= 20) flush(); };
})();
track("s_open");
const IMG = { bg: fileUrl("img/temple-bg.webp"), dog: fileUrl("img/temple-dog.jpg"), entrance: fileUrl("img/entrance.jpg"), world: fileUrl("img/world-preview.jpg") };

// UI wording (not teaching). Thai first; English is a draft.
const UI = (th, en) => ({ th, en });

/* ---------- sound: only ever started by the visitor ---------- */
let ac = null;
const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { quiet(e); } return ac; };
function ringBell(muted) {
  const a = audio(); if (!a || muted) return;
  const t = a.currentTime;
  [[220, 0.5], [440, 0.22], [661, 0.12], [1102, 0.06]].forEach(([f, v]) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 6.1);
  });
}
let calm = null;
function startCalm() {
  const a = audio(); if (!a || calm) return;
  const len = a.sampleRate * 4, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
  const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700;
  const g = a.createGain(); g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.18, a.currentTime + 2);
  src.connect(f).connect(g).connect(a.destination); src.start(); calm = { src, g };
}
function stopCalm() { if (!calm || !ac) return; const { src, g } = calm; g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.8); setTimeout(() => { try { src.stop(); } catch (e) { quiet(e); } }, 900); calm = null; }
function readAloud(text, lang) {
  try { const ss = window.speechSynthesis; if (!ss) return false; ss.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang === "th" ? "th-TH" : "en-US"; u.rate = lang === "th" ? 0.95 : 1; const v = ss.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith(lang)); if (v) u.voice = v; ss.speak(u); return true; } catch (e) { return false; }
}
// Each lesson's short story is recorded (audio/u01-th.mp3 …, an AI voice: "Mark", MiniMax); if a recording can't be
// played, the device's own voice reads it instead.
let voiceEl = null;
function playVoice(code, lang, text) {
  hush();
  const a = new Audio(fileUrl(`audio/${code.toLowerCase()}-${lang}.mp3`)); voiceEl = a;
  const fallback = () => { if (voiceEl === a) { voiceEl = null; readAloud(text, lang); } };
  a.onerror = fallback; a.play().catch(fallback);
}
function hush() { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { quiet(e); } if (voiceEl) { voiceEl.pause(); voiceEl = null; } stopCalm(); }

/* ---------- labels: 📜 source · 📝 translation · 💡 explanation · 🕯️ not yet known ---------- */
const KIND = {
  source: { icon: "📜", th: "ต้นทางกล่าวไว้", en: "From the source" },
  translation: { icon: "📝", th: "คำแปล", en: "Translation" },
  explain: { icon: "💡", th: "คำอธิบายของวัด", en: "Our explanation" },
  unknown: { icon: "🕯️", th: "ยังไม่แน่ / รอตรวจ", en: "Not yet certain / under review" },
  draft: { icon: "📝", th: "ร่างคำแปลโดย AI ยังไม่ได้ตรวจ", en: "Draft AI translation, not yet reviewed" },
};
function Tag({ kind }) {
  const { lang } = useApp(); const k = KIND[kind];
  return <span className={"tag tag-" + kind}><span aria-hidden="true">{k.icon}</span> {k[lang]}</span>;
}
// Teaching text: Thai is the reviewed child copy; English shows as an unreviewed draft.
function Teach({ text, kind = "explain", block }) {
  const { lang } = useApp();
  const El = block ? "div" : "p";
  return (
    <El className={"teach k-" + kind}>
      <span className="teach-tags"><Tag kind={kind} />{lang === "en" && <Tag kind="draft" />}</span>
      <span className="teach-text" lang={lang}>{text[lang]}</span>
    </El>
  );
}
function Listen({ text, code }) {
  const { lang, t, settings } = useApp();
  return <button className="chip" disabled={settings.mute} onClick={() => (code ? playVoice(code, lang, text) : readAloud(text, lang))}><span aria-hidden="true">🎧</span> {t(code ? UI("ฟัง", "Listen") : UI("ฟัง (เสียงจากเครื่อง)", "Listen (device voice)"))}</button>;
}
const VOICE_NOTE = UI("เสียงอ่านนี้เป็นเสียง AI ยังไม่ใช่เสียงพากย์ที่ตรวจแล้ว", "This reading is an AI voice, not yet a reviewed narration.");

/* ---------- the temple dog: scripted directions only, never teaching ---------- */
function Dog({ say, children }) {
  const { settings, t } = useApp();
  if (!settings.guide) return null;
  return (
    <div className="dog">
      {!settings.textOnly && <img className="dog-img" src={IMG.dog} alt={t(UI("หมาวัด", "The temple dog"))} width="160" height="160" />}
      <div className="dog-bubble">
        <span className="dog-name"><span aria-hidden="true">🐕</span> {t(UI("หมาวัด", "Temple dog"))}</span>
        <p>{t(say)}</p>
        {children}
      </div>
    </div>
  );
}

/* ---------- persistent wayfinding: always back to courtyard, help, access, exit ---------- */
// Opened from the 3D temple (?from=3d)? Then the way back leads there, to the spot you left.
const FROM_3D = new URLSearchParams(location.search).get("from") === "3d";
function Wayfinding() {
  const { go, t, view } = useApp();
  return (
    <nav className="wayfinding" aria-label={t(UI("ทางในวัด", "Temple paths"))}>
      {FROM_3D && <a className="way" href="world.html?return=1"><span aria-hidden="true">↩️🏯</span> {t(UI("กลับวัด 3 มิติ", "Back to the 3D temple"))}</a>}
      {!FROM_3D && view !== "gate" && view !== "yard" && <button className="way" onClick={() => go("yard")}><span aria-hidden="true">↩️🌳</span> {t(UI("กลับลานกลาง", "Back to courtyard"))}</button>}
      <button className="way" onClick={() => go("access")}><span aria-hidden="true">🌍♿</span> {t(UI("ภาษา • การเข้าถึง", "Language • Access"))}</button>
      <button className="way" onClick={() => go("care")}><span aria-hidden="true">🤝</span> {t(UI("ขอความช่วยเหลือ", "Ask for help"))}</button>
      <button className="way exit" onClick={() => go("exit")}><span aria-hidden="true">🚪</span> {t(UI("ออกจากวัด", "Leave the temple"))}</button>
    </nav>
  );
}

function Prototype() {
  const { t } = useApp();
  return <p className="proto" role="note"><span aria-hidden="true">🕯️</span> {t(UI("ต้นแบบ · วัดนี้ยังไม่เปิดใช้สาธารณะ เนื้อหาบางส่วนยังรอตรวจ และยังไม่ได้ทดสอบกับเด็กจริง", "Prototype · this temple is not yet open to the public. Some content is still under review and it has not yet been tested with real children."))}</p>;
}

/* ---------- 🚪 Entrance: the illustrated temple with clickable areas ---------- */
// Hotspots in % of the 1280×853 entrance artwork (img/entrance.jpg, used unchanged).
const HOTSPOTS = [
  { to: "library", pin: "📚", l: 5.2, tp: 27.7, w: 12.0, h: 11.0, label: UI("ห้องสมุด · หอหลักฐาน: รู้ว่ามาจากไหน", "Library · Evidence Hall: where things come from") },
  { to: "learn", pin: "🧘", l: 29.4, tp: 28.8, w: 11.2, h: 9.9, label: UI("ศาลาเรียนรู้: เรียน ฝึก และสังเกต", "Learning Hall: learn, practise and observe") },
  { to: "media", pin: "🎬", l: 59.9, tp: 29.1, w: 13.4, h: 9.7, label: UI("ศาลาสื่อ: อ่าน ฟัง หรือดู", "Media Hall: read, listen or watch") },
  { to: "access", pin: "🌍", l: 84.9, tp: 27.9, w: 13.7, h: 10.8, label: UI("ศาลาสากล: หลายภาษาและการเข้าถึง", "Universal Hall: languages and access") },
  { to: "yard", pin: "🌳", l: 43.4, tp: 40.9, w: 13.5, h: 7.6, label: UI("ลานกลาง: อยากไปไหนวันนี้?", "Central Courtyard: where would you like to go today?") },
  { to: "rest", pin: "🪷", l: 5.8, tp: 48.5, w: 14.2, h: 11.0, label: UI("พื้นที่พัก: พักใจได้เสมอ", "Rest Area: rest any time") },
  { to: "care", pin: "🤝", l: 81.4, tp: 48.2, w: 15.3, h: 12.1, label: UI("ผู้ดูแลวัดและผู้ช่วย AI", "Temple caretaker and AI helper") },
  { to: "yard", pin: "🐕", l: 34.9, tp: 62.4, w: 13.1, h: 24.6, label: UI("หมาวัด: ไม่รู้จะไปไหน ถามผมได้เลย", "Temple dog: not sure where to go? Ask me") },
  { to: "yard", l: 49.1, tp: 60.1, w: 13.8, h: 14.4, label: UI("หมาวัด: ไม่รู้จะไปไหน ถามผมได้เลย", "Temple dog: not sure where to go? Ask me"), dup: true },
  { to: "yard", pin: "🚪", pinPos: "top", l: 19.1, tp: 57.4, w: 9.2, h: 31.7, label: UI("เข้าวัด", "Enter the temple") },
  { to: "exit", pin: "🚪", pinPos: "top", l: 71.9, tp: 57.4, w: 9.2, h: 31.7, label: UI("ออกจากวัด", "Leave the temple") },
];
const HUBS = [
  { to: "yard", thumb: fileUrl("img/hubs/yard.jpg"), icon: "🌳", name: UI("ลานกลาง", "Central Courtyard"), sub: UI("อยากไปไหนวันนี้?", "Where would you like to go today?") },
  { to: "learn", thumb: fileUrl("img/hubs/learn.jpg"), icon: "🧘", name: UI("ศาลาเรียนรู้", "Learning Hall"), sub: UI("เรียน ฝึก และสังเกตไปทีละก้าว", "Learn, practise and observe, one step at a time") },
  { to: "library", thumb: fileUrl("img/hubs/library.jpg"), icon: "📚", name: UI("หอหลักฐาน · ห้องสมุด", "Evidence Library"), sub: UI("ดูต้นทาง หลักฐาน และสถานะการตรวจ", "Sources, evidence and checking status") },
  { to: "garden", icon: "🌿", name: UI("สวนสังเกตใจ", "Practice Garden"), sub: UI("กาย • ความรู้สึก • จิต • ธรรม", "Body • feelings • mind • Dhamma") },
  { to: "journey", icon: "👣", name: UI("เส้นทางของฉัน", "My Journey"), sub: UI("ตามรอยเรื่องของพระพุทธเจ้าทีละก้าว", "Follow the Buddha's story step by step") },
  { to: "media", thumb: fileUrl("img/hubs/media.jpg"), icon: "📖🎧🎬", name: UI("ศาลาสื่อ", "Media Hall"), sub: UI("อ่าน ฟัง หรือดู", "Read, listen or watch") },
  { to: "access", thumb: fileUrl("img/hubs/access.jpg"), icon: "🌍♿", name: UI("ศาลาสากล", "Universal Hall"), sub: UI("หลายภาษาและการเข้าถึง", "Languages and access") },
  { to: "rest", thumb: fileUrl("img/hubs/rest.jpg"), icon: "🪷", name: UI("พื้นที่พัก", "Rest Area"), sub: UI("พักใจได้เสมอ", "Rest any time") },
  { to: "care", thumb: fileUrl("img/hubs/care.jpg"), icon: "🤝", name: UI("ผู้ดูแลวัดและหมาวัด", "Caretaker & temple dog"), sub: UI("มีคำถาม หรืออยากให้ช่วย", "Questions, or need a hand") },
];
function Gate() {
  const { go, t, settings } = useApp();
  return (
    <section className="gate">
      <h1 className="sr-only">{t(UI("วัดสัมโพธายะออนไลน์", "Wat Sambodhaya Online"))}</h1>
      {!settings.textOnly && (
        <div className="temple-map">
          <img src={IMG.entrance} width="1280" height="853"
            alt={t(UI("ภาพวัดสัมโพธายะออนไลน์: ประตูไม้สองบานเปิดเข้าสู่ลานกลางที่มีต้นไม้ใหญ่ ศาลาโดยรอบมีป้าย ห้องสมุด ศาลาเรียนรู้ ศาลาสื่อ ศาลาสากล พื้นที่พัก และผู้ดูแลวัด หมาวัดนั่งรอต้อนรับที่ทางเดิน",
              "Wat Sambodhaya Online: two wooden gates open onto a courtyard with a great tree. Around it, signs mark the Library, Learning Hall, Media Hall, Universal Hall, Rest Area and Caretaker. The temple dog waits on the path to welcome you."))} />
          {HOTSPOTS.map((h, k) => (
            <button key={k} className="hotspot" style={{ left: h.l + "%", top: h.tp + "%", width: h.w + "%", height: h.h + "%" }}
              onClick={() => go(h.to)} aria-label={t(h.label)} title={t(h.label)} tabIndex={h.dup ? -1 : 0} aria-hidden={h.dup ? "true" : undefined}>
              {h.pin && <span className={"pin" + (h.pinPos === "top" ? " pin-top" : "")} aria-hidden="true">{h.pin}</span>}
            </button>
          ))}
          {/* the 3D temple, right on the hero: a clear second way in */}
          <a className="hero-3d" href="world.html"><img src={IMG.world} alt="" width="96" height="60" /><span>🏯 {t(UI("เดินในวัดแบบ 3 มิติ", "Walk the temple in 3D"))} →</span></a>
        </div>
      )}
      {/* two equal ways in: the pages, or walking the temple in 3D */}
      <h2 className="ways-title">{t(UI("เข้าวัดแบบไหนดี?", "How would you like to come in?"))}</h2>
      <div className="ways-in">
        <button className="way-card" onClick={() => go("yard")}>
          {!settings.textOnly ? <img className="way-img" src={IMG.bg} alt="" width="480" height="300" /> : <span className="way-icon" aria-hidden="true">🚪</span>}
          <span className="way-text">
            <span className="way-name">🚪 {t(UI("เข้าวัด", "Enter the temple"))} →</span>
            <span className="way-sub">{t(UI("อ่าน ฟัง และเลือกไปทีละศาลา ใช้ได้ทุกเครื่อง", "Read, listen and choose one hall at a time. Works on every device."))}</span>
          </span>
        </button>
        <a className="way-card way-3d" href="world.html">
          {!settings.textOnly ? <img className="way-img" src={IMG.world} alt="" width="480" height="300" /> : <span className="way-icon" aria-hidden="true">🏯</span>}
          <span className="way-text">
            <span className="way-name">🏯 {t(UI("เดินในวัดแบบ 3 มิติ", "Walk the temple in 3D"))} →</span>
            <span className="way-sub">{t(UI("เดินเอง ไหว้พระ นั่งสมาธิ ใส่บาตร กับหมาวัด • ต้นแบบ ใช้กับเครื่องรุ่นใหม่ได้ดีที่สุด เสียงปิดอยู่จนกว่าจะเปิดเอง", "Walk around yourself: wai, sit, give alms, with the temple dog • a prototype; best on newer devices; sound stays off until you turn it on"))}</span>
          </span>
        </a>
      </div>
      <div className="gate-actions">
        <button className="bell" onClick={() => ringBell(settings.mute)}>
          <span aria-hidden="true">🔔</span> {t(UI("ฟังเสียงระฆัง", "Ring the bell"))}
          <span className="bell-note">{t(UI("เลือกกดเองได้ • ไม่เปิดเอง", "Only if you press it • never plays by itself"))}</span>
        </button>
      </div>
      <h2 className="hubs-title">{t(UI("อยากไปไหนวันนี้?", "Where would you like to go today?"))}</h2>
      <ul className="hubs">
        {HUBS.map((h) => (
          <li key={h.to}><button className="hub" onClick={() => go(h.to)}>
            {h.thumb && !settings.textOnly ? <img className="hub-thumb" src={h.thumb} alt="" width="270" height="180" loading="lazy" /> : <span className="hub-icon" aria-hidden="true">{h.icon}</span>}
            <span className="hub-text"><span className="hub-name">{t(h.name)}</span><span className="hub-sub">{t(h.sub)}</span></span>
          </button></li>
        ))}
      </ul>
      <p className="quiet center">{t(UI("ไม่ต้องสมัคร • ไม่ต้องตอบคำถาม • อยากเดินดูเฉย ๆ ก็ได้", "No sign-up • no questions to answer • just looking around is fine"))}</p>
      <p className="rights center">{t(UI("ที่นี่คุณ ถามได้ • ไม่เชื่อได้ • ตรวจได้ • ข้ามได้ • พักได้ • ออกได้", "Here you may ask • disagree • check • skip • rest • leave"))}</p>
      <p className="privacy center">{t(UI("วัดนี้ไม่ขอชื่อ และไม่เก็บข้อมูลส่วนตัวของเด็ก ๆ การตั้งค่าภาษาและตัวอักษรจำไว้ในเครื่องนี้เท่านั้น", "This temple doesn't ask your name or keep children's personal data. Language and text settings are remembered on this device only."))} <a href="#privacy">{t(UI("ความเป็นส่วนตัว", "Privacy"))}</a></p>
    </section>
  );
}

/* ---------- 🌳 Courtyard ---------- */
const ZONES = HUBS.filter((h) => h.to !== "yard");
function Yard() {
  const { go, t, settings, trail } = useApp();
  const [forgot, setForgot] = useState(false); // (keeps the "forgotten" message on screen once the list is gone)
  const [explore, setExplore] = useState(false);
  const four = [
    { icon: "💭", label: UI("อยากรู้เรื่องหนึ่ง", "I'm curious about something"), to: "learn" },
    { icon: "🎬", label: UI("อยากดูหรือฟังอะไร", "I'd like to watch or listen"), to: "media" },
    { icon: "🌿", label: UI("อยากพัก", "I'd like to rest"), to: "rest" },
    { icon: "👀", label: UI("เดินดูเอง", "I'll look around myself"), to: null },
  ];
  return (
    <section className="yard">
      <div className="yard-scene" style={settings.textOnly ? null : { backgroundImage: `url(${IMG.bg})` }}>
        <h1 className="zone-title"><span aria-hidden="true">🌳</span> {t(UI("ลานกลางวัดสัมโพธายะ", "The Central Courtyard"))}</h1>
      </div>
      <Dog say={UI("สวัสดี วันนี้อยากไปทางไหน?", "Hello! Where would you like to go today?")} />
      {!settings.guide && <h2 className="ask">{t(UI("อยากไปไหนวันนี้?", "Where would you like to go today?"))}</h2>}
      <div className="four">
        {four.map((c, k) => (
          <button key={k} className={"tile" + (c.to == null && explore ? " on" : "")} onClick={() => (c.to ? go(c.to) : setExplore(!explore))} aria-expanded={c.to == null ? explore : undefined}>
            <span className="tile-icon" aria-hidden="true">{c.icon}</span><span>{t(c.label)}</span>
          </button>
        ))}
      </div>
      <p className="quiet center">{t(UI("ไม่มีคำตอบผิด และไม่เลือกอะไรเลยก็ได้", "There's no wrong answer, and choosing nothing is fine too."))}</p>
      {explore && (
        <div className="signposts" aria-label={t(UI("พื้นที่ในวัด", "Places in the temple"))}>
          {ZONES.map((z) => (
            <button key={z.to} className="sign" onClick={() => go(z.to)}>
              <span className="sign-icon" aria-hidden="true">{z.icon}</span>
              <span className="sign-name">{t(z.name)}</span>
              <span className="sign-want">{t(z.sub)}</span>
            </button>
          ))}
        </div>
      )}
      {(trail.length > 0 || forgot) && (
        <div className="footprints-home">
          {trail.length > 0 && <>
          <h2><span aria-hidden="true">👣</span> {t(UI("รอยเท้าที่คุณเคยเดิน", "Footprints you've walked"))}</h2>
          <p className="quiet">{t(UI("ไม่ใช่คะแนน และไม่ได้บอกว่าใครเก่งกว่าใคร เป็นเพียงทางที่คุณเคยไป", "Not a score, and it doesn't say anyone is better. Just the paths you have taken."))}</p>
          <ol className="trail">{trail.map((f, k) => <li key={k}><button onClick={() => go("unit", f.u)}>{f.code} · {t(UNITS[f.u].title)}</button></li>)}</ol>
          </>}
          <Forget onDone={() => setForgot(true)} />
        </div>
      )}
    </section>
  );
}

/* ---------- 🧘 Learning hall: start from a question ---------- */
function Learn() {
  const { go, t } = useApp();
  return (
    <section className="zone">
      <h1 className="zone-title"><span aria-hidden="true">🧘</span> {t(UI("ศาลาเรียนรู้และฝึก", "Hall of Learning and Practice"))}</h1>
      <p className="lede">{t(UI("มาเรียนรู้ทีละเรื่องกัน", "Let's learn one story at a time."))}</p>
      <p>{t(UI("ไม่ต้องทำให้ครบในครั้งเดียว ไม่เข้าใจก็ถามได้ และพักเมื่อไรก็ได้", "You don't have to finish everything at once. If something is unclear you can ask, and you can rest whenever you like."))}</p>
      <p className="cycle">{t(UI("เรียนรู้ → ลองฝึก → สังเกต → กลับไปใช้ในชีวิตจริง", "Learn → try → observe → take it back into real life"))}</p>
      <Dog say={UI("เลือกคำถามที่อยากรู้ได้เลย ไม่ต้องเริ่มจากเรื่องแรก", "Pick any question you're curious about. You don't have to start with the first one.")} />
      <h2>{t(UI("เริ่มจากคำถาม", "Start from a question"))}</h2>
      <ol className="questions">
        {UNITS.map((u, k) => (
          <li key={u.code}>
            <button className="q-card" onClick={() => go("unit", k)}>
              <span className="q-text">{u.question ? t(u.question) : t(u.title)}</span>
              <span className="q-meta">{u.code} · {t(u.title)}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="quiet">{t(UI("คำถามของ U08 ยังไม่มีใน Child Output Records จึงแสดงเพียงชื่อเรื่อง", "U08 has no child question in the Child Output Records yet, so only its topic is shown."))} <Tag kind="unknown" /></p>
      <div className="step">
        <h2><span aria-hidden="true">💬</span> {t(UI("คุยคำถามกับพระหรือครู", "Talk a question through with a monk or teacher"))}</h2>
        <p><Tag kind="unknown" /> {t(UI("ยังไม่เปิดในต้นแบบนี้ เมื่อเปิดแล้ว การสนทนาจะอยู่ภายใต้กฎความเป็นส่วนตัวและความปลอดภัยของเด็ก", "Not open in this prototype. When it opens, conversations will follow the temple's privacy and child-safety rules."))}</p>
      </div>
    </section>
  );
}

/* ---------- Evidence passport ---------- */
function Passport({ unit, srcKey, onClose }) {
  const { t } = useApp();
  const s = SOURCES[srcKey];
  const use = unit.sources.find((x) => x.key === srcKey);
  return (
    <div className="passport" role="dialog" aria-label={t(UI("หนังสือเดินทางหลักฐาน", "Evidence Passport"))}>
      <div className="pp-head"><span aria-hidden="true">👣📜</span> <strong>{t(UI("หนังสือเดินทางหลักฐาน", "Evidence Passport"))}</strong><button className="chip" onClick={onClose}>{t(UI("ปิด", "Close"))}</button></div>
      <dl>
        <dt>{t(UI("ต้นทาง", "Source"))}</dt><dd><strong>{s.id}</strong> · {s.pali}<br />{s.th}</dd>
        <dt>{t(UI("ใช้ในเรื่องนี้", "Used here"))}</dt><dd>{use ? use.use : "—"}</dd>
        <dt>{t(UI("บาลี", "Pāli"))}</dt><dd><Tag kind="unknown" /> {t(UI("ยังไม่ได้เชื่อม", "Not yet connected"))}</dd>
        <dt>{t(UI("คำแปล", "Translation"))}</dt><dd><Tag kind="unknown" /> {t(UI("ยังไม่ได้เชื่อม", "Not yet connected"))}</dd>
        <dt>{t(UI("ผู้พูด", "Speaker"))}</dt><dd><Tag kind="unknown" /> {t(UI("ดูได้ใน Source Record ซึ่งยังไม่ได้เชื่อมกับต้นแบบนี้", "Shown in the Source Record, which is not yet connected to this prototype"))}</dd>
        <dt>{t(UI("ข้อความต้นทางเต็ม", "Full source text"))}</dt><dd><Tag kind="unknown" /> {t(UI("ยังไม่ได้เชื่อมห้องสมุดสัมโพธายะในต้นแบบนี้ เราจึงยังไม่แสดงข้อความต้นทาง แทนที่จะเดา", "The Sambodhaya Library is not yet connected to this prototype, so the source text isn't shown rather than guessed."))}</dd>
        <dt>{t(UI("สถานะของเรื่อง", "Status of this story"))}</dt><dd><code>{unit.status}</code></dd>
      </dl>
    </div>
  );
}

/* ---------- one story (U01–U08): the five-minute pattern ---------- */
function Unit({ k }) {
  const { go, t, lang, addTrail, trail, setSeed } = useApp();
  const u = UNITS[k];
  const [opened, setOpened] = useState(null);
  const [steps, setSteps] = useState({ story: true });
  const [mirror, setMirror] = useState("");
  const [choice, setChoice] = useState(null);
  const [answers, setAnswers] = useState({});
  const mark = (s) => setSteps((x) => ({ ...x, [s]: true }));
  useEffect(() => { addTrail(k); }, [k]);
  const open = (key) => { setOpened(key); mark("source"); };
  return (
    <section className="zone unit">
      <p className="crumb"><button className="link" onClick={() => go("learn")}>🧘 {t(UI("ศาลาเรียนรู้", "Learning hall"))}</button> › {u.code}</p>
      <h1 className="zone-title">{t(u.title)}</h1>
      {u.question && <p className="unit-q"><span aria-hidden="true">💭</span> {t(u.question)}</p>}

      <div className="step">
        <h2><span aria-hidden="true">🕯️</span> 1 · {t(UI("เรื่องสั้น", "The short story"))}</h2>
        <Teach text={u.simple} block />
        <div className="row"><Listen text={t(u.simple)} code={u.code} /><button className="chip" onClick={hush}>⏸️ {t(UI("หยุด", "Stop"))}</button></div>
        <p className="quiet"><Tag kind="unknown" /> {t(VOICE_NOTE)}</p>
        {u.safety && <div className="safety" role="note"><strong>{t(UI("เรื่องนี้เป็นประวัติเท่านั้น ไม่ใช่สิ่งที่ให้ทำตาม", "This is history only, not something to copy"))}</strong><span>{t(u.safety)}</span></div>}
      </div>

      <div className="step">
        <h2><span aria-hidden="true">📖👣</span> 2 · {t(UI("เปิดต้นทาง", "Open the source"))}</h2>
        <p>{t(UI("อยากรู้ว่ามาจากไหน? ตามรอยกลับไปดูได้", "Want to know where it comes from? Follow the footprints back."))}</p>
        <div className="row">{u.sources.map((s) => <button key={s.key} className={"src-btn" + (opened === s.key ? " on" : "")} onClick={() => open(s.key)}><span aria-hidden="true">📜</span> {SOURCES[s.key].id}</button>)}</div>
        {opened && <Passport unit={u} srcKey={opened} onClose={() => setOpened(null)} />}
        {u.phrase && (
          <div className="phrase">
            <Tag kind="source" /> <span className="pali" lang="pi">{u.phrase}</span>
            <p><Tag kind="translation" /> <Tag kind="unknown" /> {t(UI("คำแปลที่ตรวจแล้วยังรอการตรวจก่อนเผยแพร่ เราจึงยังไม่แสดงคำแปล", "The controlled translation is still awaiting publication review, so it isn't shown yet."))}</p>
            <p className="quiet">{t(u.translationNote)}</p>
          </div>
        )}
        <details className="study">
          <summary>{t(UI("อ่านละเอียด: ขอบเขตและสถานะ", "Study view: boundaries and status"))}</summary>
          {u.boundary && <p><strong>{t(UI("ขอบเขต", "Boundary"))}:</strong> {t(u.boundary)}</p>}
          {u.uncertainty && <p><Tag kind="unknown" /> {t(u.uncertainty)}</p>}
          {u.evidenceNote && <p>{t(u.evidenceNote)}</p>}
          <p><strong>{t(UI("สถานะ", "Status"))}:</strong> <code>{u.status}</code></p>
        </details>
      </div>

      {u.media && (
        <div className="step">
          <h2><span aria-hidden="true">🎬</span> {t(UI("สื่อที่เกี่ยวข้อง", "Related media"))}</h2>
          <button className="media-link" onClick={() => go("media", "wheel")}>
            <img src={fileUrl(WHEEL_IMAGE.src)} alt="" width="160" height="146" loading="lazy" />
            <span>{t(UI("ภาพวงล้อสัมโพธายะ: ขันธ์ 5 และปฏิจจสมุปบาท (ใน 🎬 ศาลาสื่อ)", "The Sambodhaya wheel: the five aggregates and dependent origination (in the 🎬 Media Hall)"))}</span>
          </button>
        </div>
      )}

      <div className="step mirror">
        <h2><span aria-hidden="true">🪞</span> 3 · {t(UI("กระจกอีกบาน", "The other mirror"))}</h2>
        <p className="two-mirrors">{t(UI("ด้านหนึ่งคือสิ่งที่หลักฐานบันทึกเกี่ยวกับพระพุทธเจ้า อีกด้านคือสิ่งที่คุณสังเกตได้เอง ทั้งสองไม่ใช่เรื่องเดียวกัน", "One side is what the evidence records about the Buddha; the other is what you can observe yourself. They are not the same story."))}</p>
        {u.life && <Teach text={u.life} />}
        <label htmlFor="mirror-note" className="mirror-q">{t(UI("ตอนนี้ฉันสังเกตอะไรได้บ้าง?", "What can I notice right now?"))}</label>
        <textarea id="mirror-note" value={mirror} onChange={(e) => { setMirror(e.target.value); if (e.target.value) mark("mirror"); }} rows={3}
          placeholder={t(UI("เขียนไว้คิดเองได้ ไม่ถูกส่งไปไหน และไม่ถูกบันทึก", "Write just for yourself. It isn't sent anywhere and isn't saved."))} />
        <div className="row">
          <button className="chip" onClick={() => { setMirror(t(UI("ยังไม่เห็นอะไร", "I haven't noticed anything yet"))); mark("mirror"); }}>{t(UI("ยังไม่เห็นอะไร", "I haven't noticed anything yet"))}</button>
          <button className="chip" onClick={() => mark("mirror")}>{t(UI("ข้าม", "Skip"))}</button>
        </div>
        <p className="quiet">{t(UI("ไม่มีถูกผิด ไม่มีคะแนน และ “ยังไม่เห็นอะไร” ก็เป็นคำตอบได้", "There's no right or wrong and no score. “I haven't noticed anything yet” is an answer too."))}</p>
        <details className="study">
          <summary>{t(UI("คำถามตรวจตน (ไม่ต้องตอบก็ได้)", "Questions for yourself (no need to answer)"))}</summary>
          <ul>
            <li>{t(UI("วันนี้ฉันเรียนรู้อะไร", "What did I learn today?"))}</li>
            <li>{t(UI("ฉันสังเกตเห็นอะไรเกิดขึ้นกับกายหรือใจ", "What did I notice happening in my body or mind?"))}</li>
            <li>{t(UI("เมื่อลองทำแล้ว อะไรเปลี่ยนหรือไม่เปลี่ยน", "When I tried it, what changed or didn't change?"))}</li>
            <li>{t(UI("ฉันจะนำสิ่งที่เห็นไปใช้ในชีวิตจริงอย่างไร", "How might I take what I saw into real life?"))}</li>
          </ul>
          <p className="quiet">{t(UI("คำตอบไม่มีคะแนน และไม่จำเป็นต้องเปิดเผยให้ใครเห็น", "Answers have no score and don't need to be shown to anyone."))}</p>
        </details>
      </div>

      <div className="step">
        <h2><span aria-hidden="true">🧩</span> {t(UI("ลองคิด (ไม่มีคะแนน)", "Think it over (no score)"))}</h2>
        <p className="quiet"><Tag kind="unknown" /> {t(UI("ชุดคำถามนี้เป็นร่างเพื่อเผยแพร่ ยังรอตรวจ และไม่ใช่พระพุทธพจน์", "These questions are a publication draft, still under review, and are not the Buddha's words."))}</p>
        {u.exercises.map((x, i) => (
          <div key={i} className="ex">
            <p className="ex-q" lang="th">{x.q}</p>
            {x.o && <div className="choices">{x.o.map((o, j) => (
              <button key={j} lang="th" className={"choice" + (answers[i] === j ? " picked" : "") + (answers[i] != null && j === x.a ? " rule" : "")} onClick={() => setAnswers({ ...answers, [i]: j })}>{String.fromCharCode(65 + j)} · {o}</button>
            ))}</div>}
            {x.o && answers[i] != null && (
              <div className="ex-out">
                <p>{t(UI("ข้อที่ตรงกับหลักของวัด", "The option that fits the temple's principle"))}: <strong>{String.fromCharCode(65 + x.a)}</strong>{answers[i] !== x.a && <> · {t(UI("คิดต่างได้ ลองเปิดต้นทางดูอีกครั้ง", "You may see it differently. Try opening the source again."))}</>}</p>
                {x.feedback && <p lang="th">{x.feedback}</p>}
                {x.evidence && <p className="quiet">👣 {x.evidence}</p>}
              </div>
            )}
            {x.rule && <details className="study"><summary>{t(UI("ดูหลักของวัด", "See the temple's rule"))}</summary><p>{t(UI("ไม่ควร เรื่องนี้เป็นประวัติเท่านั้น", "No. This story is history only."))}</p><p className="quiet"><code>{x.rule}</code></p></details>}
            {x.challenge && <p className="quiet">👣 {t(UI("ลองกดปุ่ม 📜 ในขั้นที่ 2 เพื่อเปิดหลักฐาน แล้วดูต้นทางและผู้พูด", "Press a 📜 button in step 2 to open the evidence, then look at the source and the speaker."))}{steps.source && " ✓"}</p>}
            {x.note && <p className="quiet"><code>{x.note}</code></p>}
          </div>
        ))}
      </div>

      <div className="step">
        <h2><span aria-hidden="true">👣</span> 4 · {t(UI("รอยเท้าการค้นพบ", "Footprints of discovery"))}</h2>
        <ol className="trail-steps">
          <li className="on">💭 {t(UI("คำถาม", "Question"))}</li>
          <li className={steps.story ? "on" : ""}>🕯️ {t(UI("เรื่องที่ดู", "Story"))}</li>
          <li className={steps.source ? "on" : ""}>📜 {t(UI("ต้นทาง", "Source"))}</li>
          <li className={steps.mirror ? "on" : ""}>🪞 {t(UI("สิ่งที่สังเกต", "What I noticed"))}</li>
          <li className={choice === "seed" ? "on" : ""}>🌱 {t(UI("เมล็ดกลับบ้าน", "A seed to take home"))}</li>
        </ol>
        <p className="quiet">{t(UI("รอยเท้าไม่ใช่แถบความก้าวหน้า และไม่วัดระดับธรรม", "Footprints aren't a progress bar and don't measure anyone's practice."))}</p>
      </div>

      <div className="step leave">
        <h2><span aria-hidden="true">🌅</span> 5 · {t(UI("เลือกทางออก", "Choose your way out"))}</h2>
        <div className="three">
          <button className={"tile" + (choice === "keep" ? " on" : "")} onClick={() => { setChoice("keep"); }}><span className="tile-icon" aria-hidden="true">📜</span>{t(UI("เก็บสิ่งที่เข้าใจ", "Keep what I understood"))}</button>
          <button className={"tile" + (choice === "seed" ? " on" : "")} onClick={() => { setChoice("seed"); setSeed(k); }}><span className="tile-icon" aria-hidden="true">🌱</span>{t(UI("เลือกหนึ่งเรื่องไปสังเกตต่อ", "Take one thing to keep noticing"))}</button>
          <button className="tile" onClick={() => go("exit")}><span className="tile-icon" aria-hidden="true">🚪</span>{t(UI("ออกเลย", "Leave now"))}</button>
        </div>
        {choice === "keep" && <p className="quiet">{t(UI("เก็บไว้ในใจ หรือจดไว้เองก็ได้ วัดไม่ได้เก็บแทนคุณ", "Keep it in mind, or note it down yourself. The temple doesn't store it for you."))}</p>}
        {choice === "seed" && <p className="quiet">{t(UI("🌱 เมล็ดของคุณคือคำถามของเรื่องนี้ ลองนำกลับไปสังเกตในชีวิตจริง ไม่ใช่รางวัล และข้ามได้", "🌱 Your seed is this story's question. Take it back to notice in real life. It isn't a reward, and you can skip it."))}</p>}
        <p className="enough">{t(UI("วันนี้พอแล้วก็ได้", "That's enough for today, if you like."))}</p>
        <div className="row">
          {k > 0 && <button className="chip" onClick={() => go("unit", k - 1)}>← {t(UNITS[k - 1].title)}</button>}
          {k < UNITS.length - 1 && <button className="chip" onClick={() => go("unit", k + 1)}>{t(UNITS[k + 1].title)} →</button>}
        </div>
      </div>
    </section>
  );
}

/* ---------- 📚 Tipiṭaka Hall (entrance to the library) ---------- */
function Library() {
  const { go, t } = useApp();
  const used = Object.keys(SOURCES).map((key) => ({ key, s: SOURCES[key], units: UNITS.filter((u) => u.sources.some((x) => x.key === key)) }));
  return (
    <section className="zone">
      <h1 className="zone-title"><span aria-hidden="true">📚</span> {t(UI("หอหลักฐาน · ห้องสมุด", "Evidence Library"))}</h1>
      <p className="lede">{t(UI("อยากรู้ว่ามาจากไหน?", "Want to know where things come from?"))}</p>
      <p>{t(UI("เข้ามาดูหนังสือ คำสอน และที่มาของข้อมูลได้ที่นี่", "Come in to see the books, the teachings and where the information comes from."))}</p>
      <Dog say={UI("อยากรู้ไหมว่าเรื่องเมื่อกี้มาจากไหน? ตามรอยกลับไปดูได้ที่นี่", "Curious where that story came from? You can follow it back here.")} />
      <h2>{t(UI("ป้ายบอกชนิดของข้อความ", "Signs for each kind of text"))}</h2>
      <ul className="legend">
        <li><Tag kind="source" /> {t(UI("ข้อความจากพระสูตรหรือพระวินัย", "Text from a sutta or the Vinaya"))}</li>
        <li><Tag kind="translation" /> {t(UI("คำแปลของข้อความต้นทาง", "A translation of the source text"))}</li>
        <li><Tag kind="explain" /> {t(UI("คำอธิบายภาษาง่าย ไม่ใช่พระพุทธพจน์", "A plain-language explanation, not the Buddha's words"))}</li>
        <li><Tag kind="unknown" /> {t(UI("หลักฐานยังไม่พอ หรือกำลังตรวจ", "Not enough evidence yet, or still being checked"))}</li>
      </ul>
      <p className="quiet">{t(UI("การพูดว่า “ยังไม่รู้” เป็นความซื่อตรง ไม่ใช่ความล้มเหลว", "Saying “we don't know yet” is honesty, not failure."))}</p>
      <h2>{t(UI("ต้นทางที่เรื่องในวัดใช้", "Sources used by the stories here"))}</h2>
      <ul className="sources">
        {used.map(({ key, s, units }) => (
          <li key={key}>
            <span className="src-id"><span aria-hidden="true">📜</span> {s.id}</span>
            <span className="src-name">{s.pali} · {s.th}</span>
            <span className="src-units">{units.map((u) => <button key={u.code} className="link" onClick={() => go("unit", UNITS.indexOf(u))}>{u.code}</button>)}</span>
          </li>
        ))}
      </ul>
      <p><Tag kind="unknown" /> {t(UI("ข้อความต้นทางเต็มและสถานะของแต่ละ Source Record อยู่ในห้องสมุดสัมโพธายะ ซึ่งยังไม่ได้เชื่อมกับต้นแบบนี้", "The full source texts and each Source Record's status live in the Sambodhaya Library, which is not yet connected to this prototype."))}</p>
      <details className="study">
        <summary>{t(UI("อ่านละเอียด: สิ่งที่ห้องสมุดยังคงสถานะ AMBER", "Study view: what the library still marks AMBER"))}</summary>
        <ul>{AMBER.map((a) => <li key={a}><code>{a}</code></li>)}</ul>
        <p className="quiet">Library Audit Closure — 3 Oct 2026 · Public release: NOT PASSED / NOT AUTHORIZED</p>
      </details>
    </section>
  );
}

/* ---------- 📖🎧🎬 Media hall ---------- */
function Media({ focus }) {
  const { go, t, lang, settings } = useApp();
  const [mode, setMode] = useState(focus === "wheel" ? "watch" : null);
  const [zoom, setZoom] = useState(false);
  return (
    <section className="zone">
      <h1 className="zone-title"><span aria-hidden="true">📖🎧🎬</span> {t(UI("ศาลาสื่อ", "Media Hall"))}</h1>
      <p className="lede">{t(UI("อยากเรียนรู้แบบไหน?", "How would you like to learn?"))}</p>
      <div className="three">
        <button className={"tile" + (mode === "read" ? " on" : "")} onClick={() => setMode("read")}><span className="tile-icon" aria-hidden="true">📖</span>{t(UI("อ่าน", "Read"))}</button>
        <button className={"tile" + (mode === "listen" ? " on" : "")} onClick={() => setMode("listen")}><span className="tile-icon" aria-hidden="true">🎧</span>{t(UI("ฟัง", "Listen"))}</button>
        <button className={"tile" + (mode === "watch" ? " on" : "")} onClick={() => setMode("watch")}><span className="tile-icon" aria-hidden="true">🎬</span>{t(UI("ดู", "Watch"))}</button>
      </div>
      <p className="quiet center">{t(UI("เลือกแบบที่สบายสำหรับคุณ และหยุดเมื่อไรก็ได้", "Choose whatever feels comfortable, and stop whenever you like."))}</p>
      {(mode === "read" || mode === "listen") && (
        <ol className="media-list">
          {UNITS.map((u, k) => (
            <li key={u.code}>
              <h3>{u.code} · {t(u.title)}</h3>
              <Teach text={u.simple} block />
              <div className="row">
                {mode === "listen" && <><Listen text={t(u.simple)} code={u.code} /><button className="chip" onClick={hush}>⏸️ {t(UI("หยุด", "Stop"))}</button></>}
                <button className="chip" onClick={() => go("unit", k)}>👣 {t(UI("เปิดเรื่องนี้และต้นทาง", "Open this story and its source"))}</button>
              </div>
            </li>
          ))}
          {mode === "listen" && <li className="quiet"><Tag kind="unknown" /> {t(VOICE_NOTE)}</li>}
        </ol>
      )}
      {mode === "watch" && (
        <div className="wheel-media">
          <h2>{t(UI("ภาพวงล้อสัมโพธายะ: ขันธ์ 5 และปฏิจจสมุปบาท", "The Sambodhaya wheel: the five aggregates and dependent origination"))}</h2>
          <div className="row"><Tag kind="explain" /><Tag kind="unknown" /></div>
          <p className="quiet">{t(UI("ภาพนี้เป็นสื่ออธิบายของวัด ไม่ใช่พระพุทธพจน์ ข้อความในภาพยังรอการตรวจหลักฐานและการเชื่อมโยงกับห้องสมุด (media/evidence-link review)", "This picture is the temple's explanatory media, not the Buddha's words. The text in the picture is still awaiting evidence and library-link review (media/evidence-link review)."))}</p>
          {settings.textOnly ? (
            <p className="alt-text">{t(WHEEL_IMAGE.alt)}</p>
          ) : (
            <button className="wheel-frame" onClick={() => setZoom(true)} aria-label={t(UI("ขยายภาพ", "Enlarge picture"))}>
              <img src={fileUrl(WHEEL_IMAGE.src)} width={WHEEL_IMAGE.w} height={WHEEL_IMAGE.h} alt={t(WHEEL_IMAGE.alt)} />
            </button>
          )}
          <p>👣 {t(UI("หัวข้อที่เกี่ยวข้องในห้องสมุด", "Related topics in the library"))}: {WHEEL_IMAGE.related.map((key) => <span key={key} className="src-pill">📜 {SOURCES[key].id} · {SOURCES[key].pali}</span>)} <button className="link" onClick={() => go("unit", 5)}>U06 · {t(UNITS[5].title)}</button></p>
          <p className="quiet"><Tag kind="unknown" /> {t(UI("การจับคู่ภาพนี้กับ Source Record ยังไม่ได้ตรวจ", "Matching this picture to specific Source Records has not been checked yet."))}</p>
          {zoom && (
            <div className="zoom" role="dialog" aria-label={t(UI("ภาพขยาย", "Enlarged picture"))} onClick={() => setZoom(false)}>
              <img src={fileUrl(WHEEL_IMAGE.src)} alt={t(WHEEL_IMAGE.alt)} />
              <button className="btn zoom-close" onClick={() => setZoom(false)}>{t(UI("ปิด", "Close"))}</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- 🌍♿ Global access ---------- */
function Toggle({ k, label }) {
  const { t, settings, setSettings } = useApp();
  return <label className="toggle"><input type="checkbox" checked={!!settings[k]} onChange={(e) => setSettings({ ...settings, [k]: e.target.checked })} /> <span>{t(label)}</span></label>;
}
// One press forgets every story opened on this device, for a shared or school device. The same button is in the courtyard.
function Forget({ onDone }) {
  const { t, forgetOpened } = useApp();
  const [done, setDone] = useState(false);
  return (
    <div className="row">
      <button className="chip" onClick={() => { forgetOpened(); setDone(true); if (onDone) onDone(); }}>🧹 {t(UI("ลืมเรื่องที่เปิดไว้", "Forget what I've opened"))}</button>
      <span role="status">{done && <>✓ {t(UI("วัดลืมเรื่องที่เคยเปิดแล้ว", "The temple has forgotten the stories you opened."))}</>}</span>
    </div>
  );
}
function Access() {
  const { t, settings, setSettings, remember, setRemember } = useApp();
  const set = (k, v) => setSettings({ ...settings, [k]: v });
  return (
    <section className="zone">
      <h1 className="zone-title"><span aria-hidden="true">🌍♿</span> {t(UI("ศาลาสากล", "Universal Hall"))}</h1>
      <p className="lede">{t(UI("เลือกภาษาและวิธีที่ช่วยให้คุณใช้วัดได้สบายขึ้น", "Choose the language and settings that make the temple easier for you."))}</p>
      <p>{t(UI("ถ้าอ่าน ฟัง หรือดูแบบหนึ่งไม่สะดวก เราจะพยายามมีอีกทางให้เลือก", "If reading, listening or watching one way is hard, we'll try to offer another way."))}</p>
      <fieldset className="setting">
        <legend><span aria-hidden="true">🌐</span> {t(UI("ภาษา", "Language"))}</legend>
        <div className="row">
          <button className={"chip" + (settings.lang === "th" ? " on" : "")} aria-pressed={settings.lang === "th"} onClick={() => set("lang", "th")}>ไทย</button>
          <button className={"chip" + (settings.lang === "en" ? " on" : "")} aria-pressed={settings.lang === "en"} onClick={() => set("lang", "en")}>English</button>
        </div>
        <p className="quiet"><Tag kind="draft" /> {t(UI("ภาษาอังกฤษยังเป็นร่างที่ยังไม่มีผู้ตรวจ ข้อความภาษาไทยคือฉบับที่ใช้", "English is still an unreviewed draft. The Thai text is the version in use."))}</p>
      </fieldset>
      <fieldset className="setting">
        <legend><span aria-hidden="true">🔤</span> {t(UI("ขนาดตัวอักษร", "Text size"))}</legend>
        <div className="row">{[["s", "ก"], ["m", "กก"], ["l", "กกก"], ["xl", "กกกก"]].map(([v, l]) => <button key={v} className={"chip size-" + v + (settings.size === v ? " on" : "")} aria-pressed={settings.size === v} onClick={() => set("size", v)}>{l}</button>)}</div>
      </fieldset>
      <fieldset className="setting">
        <legend><span aria-hidden="true">♿</span> {t(UI("การแสดงผล", "Display"))}</legend>
        <Toggle k="contrast" label={UI("ตัวอักษรเข้มชัด", "Higher contrast")} />
        <Toggle k="calmMotion" label={UI("ลดการเคลื่อนไหว", "Reduce motion")} />
        <Toggle k="textOnly" label={UI("ข้อความอย่างเดียว (ประหยัดอินเทอร์เน็ต ไม่โหลดภาพ)", "Text only (saves data, no pictures)")} />
        <Toggle k="mute" label={UI("ปิดเสียงทั้งหมด", "Turn off all sound")} />
        <Toggle k="guide" label={UI("ให้หมาวัดช่วยบอกทาง", "Let the temple dog show the way")} />
      </fieldset>
      <fieldset className="setting">
        <legend><span aria-hidden="true">👣</span> {t(UI("ให้วัดจำทาง", "Let the temple remember paths"))}</legend>
        <label className="toggle"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> <span>{t(UI("จำเรื่องที่ฉันเคยเปิดไว้ในเครื่องนี้", "Remember the stories I've opened, on this device"))}</span></label>
        <p className="quiet">{t(UI("ปิดไว้ตั้งแต่แรก ถ้าเปิด วัดจะจำแค่ชื่อเรื่องที่คุณเคยเปิด ไม่เก็บสิ่งที่คุณเขียน และไม่ส่งไปไหน", "Off unless you turn it on. If on, the temple only remembers which stories you opened. It never keeps what you write and sends nothing anywhere."))}</p>
        <Forget />
        <p className="quiet">{t(UI("ลบเฉพาะเรื่องที่เคยเปิด ภาษา ตัวอักษร และตัวละครยังอยู่เหมือนเดิม", "This only clears the stories you've opened. Your language, text size and character stay as they are."))}</p>
      </fieldset>
      <p className="lede center">{t(UI("ทุกคนเข้าวัดได้", "Everyone can enter the temple."))}</p>
      <p className="quiet"><Tag kind="unknown" /> {t(UI("การเข้าถึงในต้นแบบนี้ยังไม่ได้ทดสอบกับผู้ใช้จริง", "Accessibility in this prototype has not yet been tested with real users."))}</p>
    </section>
  );
}

/* ---------- 🌿 Quiet rest area ---------- */
function BreathSpace() {
  const { t, settings } = useApp();
  const [on, setOn] = useState(false);
  return (
    <div className="rest-space">
      <div className={"breath" + (on && !settings.calmMotion ? " moving" : "")} aria-hidden="true" />
      <button className="chip" onClick={() => setOn(!on)} aria-pressed={on}>{on ? "⏸️ " + t(UI("หยุด", "Stop")) : "🫧 " + t(UI("หายใจช้า ๆ ตามสบาย (ถ้าอยาก)", "Breathe slowly, at your own pace (if you like)"))}</button>
      {on && <p className="quiet center">{t(UI("ไม่ต้องกลั้นหายใจ ไม่ต้องนับ วงกลมแค่ขยายและหดช้า ๆ ให้ดูตาม ถ้าไม่สบายให้หยุดได้เลย", "No holding your breath and no counting. The circle just grows and shrinks slowly, if you'd like to follow it. Stop whenever it doesn't feel good."))}</p>}
      <p className="quiet center">{t(UI("หรือลุกขึ้นเดินช้า ๆ สักพัก แล้วค่อยกลับมาก็ได้", "Or get up and walk slowly for a while, then come back."))}</p>
    </div>
  );
}

function Rest() {
  const { t, settings, setSettings } = useApp();
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => stopCalm(), []);
  return (
    <section className="zone rest">
      <h1 className="zone-title"><span aria-hidden="true">🌿</span> {t(UI("พื้นที่พักสงบ", "Quiet rest area"))}</h1>
      <p className="rest-line">{t(UI("พักตรงนี้ได้ ไม่ต้องรีบ", "You can rest here. No need to hurry."))}</p>
      <p className="quiet center">{t(UI("ไม่อยากทำอะไรก็ไม่ต้องทำ อยู่เงียบ ๆ ได้ และกลับเมื่อพร้อม", "If you don't want to do anything, you don't have to. You can stay quietly and go back when you're ready."))}</p>
      <BreathSpace />
      <div className="row center">
        {!playing ? <button className="chip" disabled={settings.mute} onClick={() => { startCalm(); setPlaying(true); }}>🎧 ▶️ {t(UI("ฟังเสียงลมเบา ๆ", "Play a soft wind sound"))}</button>
          : <button className="chip" onClick={() => { stopCalm(); setPlaying(false); }}>⏸️ {t(UI("หยุดเสียง", "Stop the sound"))}</button>}
        <button className={"chip" + (settings.mute ? " on" : "")} aria-pressed={!!settings.mute} onClick={() => { stopCalm(); setPlaying(false); setSettings({ ...settings, mute: !settings.mute }); }}>🔇 {t(UI("ปิดเสียงทั้งหมด", "Turn off all sound"))}</button>
      </div>
      <p className="quiet center">{t(UI("เสียงลมนี้สร้างขึ้นในเครื่องของคุณ ไม่ใช่บทสวดหรือคำสอน", "This wind sound is generated on your device. It isn't a chant or a teaching."))}</p>
      <p className="quiet center">{t(UI("ถ้าต้องการความช่วยเหลือจากคนจริง ไปที่ 🤝 ขอความช่วยเหลือ หรือบอกผู้ใหญ่ที่คุณไว้ใจได้", "If you need help from a real person, go to 🤝 Ask for help, or tell an adult you trust."))}</p>
    </section>
  );
}

/* ---------- 🌿 Practice Garden (part of the Learning–Practice–Observation hall) ---------- */
const FOUR = [
  { k: "body", icon: "🧍", name: UI("กาย", "Body") },
  { k: "feel", icon: "💗", name: UI("ความรู้สึก", "Feelings") },
  { k: "mind", icon: "🧠", name: UI("จิต", "Mind") },
  { k: "dhamma", icon: "☸", name: UI("ธรรม", "Dhamma") },
];
// Verbatim from LEARN • PRACTICE • OBSERVE (ส่วนที่ 2–3).
const OBSERVE = [
  { h: "ระลึกชอบ", p: "ฝึกรู้ตัวและสังเกตสิ่งที่กำลังเกิดขึ้น", en: ["Right mindfulness", "Practise being aware and noticing what is happening."] },
  { h: "เห็นความเปลี่ยนแปลง", p: "สังเกตว่าสิ่งต่าง ๆ ที่เกิดขึ้นมีการเปลี่ยนแปลง", en: ["Seeing change", "Notice that things which arise change."] },
  { h: "ไม่รีบถือว่าเป็นเรา", p: "เรียนรู้ที่จะสังเกตความคิดและความรู้สึกก่อนรีบสรุปว่ามันคือตัวเราทั้งหมด", en: ["Not rushing to call it ‘me’", "Learn to observe thoughts and feelings before concluding that they are all of who we are."] },
];
function Garden() {
  const { t, lang } = useApp();
  const [open, setOpen] = useState(null);
  const [note, setNote] = useState("");
  return (
    <section className="zone garden">
      <h1 className="zone-title"><span aria-hidden="true">🌿</span> {t(UI("สวนสังเกตใจ", "Practice Garden"))}</h1>
      <p className="lede">{t(UI("ที่นี่ไม่ต้องตอบให้ถูก ดูตามจริงได้", "Here you don't have to get it right. Just look at what's really there."))}</p>
      <p className="quiet">{t(UI("ไม่ต้องหลับตา ไม่ต้องนั่งท่าไหน ไม่ต้องเล่าเรื่องส่วนตัว และหยุดได้ทุกเมื่อ", "No need to close your eyes or sit any special way, no need to share anything personal, and you can stop any time."))}</p>
      <div className="four-dim">
        {FOUR.map((f) => (
          <button key={f.k} className={"tile" + (open === f.k ? " on" : "")} aria-expanded={open === f.k} onClick={() => { setOpen(open === f.k ? null : f.k); setNote(""); }}>
            <span className="tile-icon" aria-hidden="true">{f.icon}</span>{t(f.name)}
          </button>
        ))}
      </div>
      {open && (
        <div className="step mirror">
          <h2><span aria-hidden="true">🪞</span> {t(FOUR.find((f) => f.k === open).name)}</h2>
          <label htmlFor="garden-note" className="mirror-q">{t(UI("ตอนนี้ฉันสังเกตอะไรได้บ้าง?", "What can I notice right now?"))}</label>
          <textarea id="garden-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t(UI("เขียนไว้คิดเองได้ ไม่ถูกส่งไปไหน และไม่ถูกบันทึก", "Write just for yourself. It isn't sent anywhere and isn't saved."))} />
          <div className="row"><button className="chip" onClick={() => setNote(t(UI("ยังไม่เห็นอะไร", "I haven't noticed anything yet")))}>{t(UI("ยังไม่เห็นอะไร", "I haven't noticed anything yet"))}</button><button className="chip" onClick={() => setOpen(null)}>{t(UI("ข้าม", "Skip"))}</button></div>
          <p className="quiet"><Tag kind="unknown" /> {t(UI("คำอธิบายและต้นทางของการสังเกตด้านนี้ ยังรอ Source Record จากห้องสมุด เราจึงยังไม่อธิบายเอง", "The explanation and source for this kind of observing are still waiting for a Source Record from the library, so we don't explain it ourselves yet."))}</p>
        </div>
      )}
      <div className="step">
        <h2>{t(UI("แนวทางการสังเกต", "Ways of observing"))}</h2>
        {OBSERVE.map((o) => (
          <div key={o.h} className="teach k-explain">
            <span className="teach-tags"><Tag kind="explain" />{lang === "en" && <Tag kind="draft" />}</span>
            <strong>{lang === "en" ? o.en[0] : o.h}</strong>
            <span className="teach-text">{lang === "en" ? o.en[1] : o.p}</span>
          </div>
        ))}
      </div>
      <p className="quiet">{t(UI("ไม่มีคะแนน ไม่วัดระดับจิตหรือระดับธรรม และไม่สัญญาว่าการฝึกจะทำให้ทุกข์หายทันที ถ้าต้องการความช่วยเหลือจากคนจริง บอกผู้ใหญ่ที่ไว้ใจได้", "No scores, no measuring of anyone's mind or practice, and no promise that practice makes suffering vanish at once. If you need help from a real person, tell an adult you trust."))}</p>
    </section>
  );
}

/* ---------- 👣 My Journey: the U01–U08 storyline and your own footprints ---------- */
// The four rhythms are verbatim from the temple's main page ("4 จังหวะของประสบการณ์เดิม").
const RHYTHMS = [
  { icon: "🌑", h: "ก่อนเข้า — ฉันกำลังพบอะไร?", en: "Before entering — what am I facing?" },
  { icon: "🕯️", h: "ระหว่างทาง — พระองค์ทรงตรวจอย่างไร?", en: "Along the way — how did he check?" },
  { icon: "🪞", h: "กระจก — แล้วฉันเห็นอะไร?", en: "The mirror — and what do I see?" },
  { icon: "🌅", h: "ก่อนออก — อะไรที่ฉันจะนำกลับไปดูต่อในชีวิต?", en: "Before leaving — what will I take back to keep looking at in life?" },
];
function Journey() {
  const { go, t, lang, trail, remember } = useApp();
  const visited = new Set(trail.map((f) => f.u));
  return (
    <section className="zone journey">
      <h1 className="zone-title"><span aria-hidden="true">👣</span> {t(UI("เส้นทางของฉัน", "My Journey"))}</h1>
      <p className="lede">{t(UI("ตามรอยเรื่องของพระพุทธเจ้าทีละก้าว และดูทางของตัวเองไปพร้อมกัน", "Follow the Buddha's story step by step, and look at your own path alongside it."))}</p>
      <ol className="rhythms">{RHYTHMS.map((r) => <li key={r.icon}><span aria-hidden="true">{r.icon}</span> {lang === "en" ? r.en : r.h}</li>)}</ol>
      <ol className="path">
        {UNITS.map((u, k) => (
          <li key={u.code} className={visited.has(k) ? "been" : ""}>
            <button onClick={() => go("unit", k)}>
              <span className="path-n">{k + 1}</span>
              <span className="path-t">{t(u.title)}</span>
              {visited.has(k) && <span className="path-foot" aria-label={t(UI("เคยมาแล้ว", "visited"))}>👣</span>}
            </button>
          </li>
        ))}
      </ol>
      <Teach text={UI("เส้นเรื่องชีวิตในแอปหยุดที่ปรินิพพาน.", "The life story in this app ends at the parinibbāna.")} />
      <p className="quiet">{t(UI("ไม่ต้องเริ่มที่ข้อแรก และไม่ต้องเดินให้ครบ รอยเท้าไม่ใช่คะแนน", "You don't have to start at the first step or walk them all. Footprints aren't a score."))} {!remember && t(UI("ถ้าอยากให้วัดจำรอยเท้าไว้ในเครื่องนี้ เปิดได้ที่ 🌍 ศาลาสากล", "To let the temple remember your footprints on this device, switch it on in the 🌍 Universal Hall."))}</p>
    </section>
  );
}

/* ---------- 🤝 Caretaker ---------- */
function Care() {
  const { t } = useApp();
  return (
    <section className="zone">
      <h1 className="zone-title"><span aria-hidden="true">🤝</span> {t(UI("ผู้ดูแลวัดและผู้ช่วย AI", "Temple caretaker and AI helper"))}</h1>
      <p className="lede">{t(UI("มีอะไรให้เราช่วยไหม?", "Can we help with anything?"))}</p>
      <p>{t(UI("พูดง่าย ๆ ได้เลย:", "Just say it simply:"))}</p>
      <FeedbackForm />
      <div className="safety-note" role="note">
        <strong>{t(UI("ถ้าเป็นเรื่องที่ไม่ปลอดภัย หรือหนักใจมาก", "If something is unsafe or very worrying"))}</strong>
        <span>{t(UI("ให้บอกผู้ใหญ่ที่คุณไว้ใจได้ เช่น พ่อแม่ ผู้ปกครอง หรือคุณครู วัดนี้ไม่ใช่ที่รักษาหรือวินิจฉัยปัญหาสุขภาพ", "Tell an adult you trust, such as a parent, carer or teacher. This temple isn't a place for diagnosing or treating health problems."))}</span>
      </div>
      <p className="quiet"><span aria-hidden="true">🐕</span> {t(UI("ในต้นแบบนี้ หมาวัดยังไม่ใช่ AI เป็นเพียงข้อความบอกทางที่เขียนไว้ล่วงหน้า และยังไม่มี General AI Genesis", "In this prototype the temple dog isn't an AI yet. It's just pre-written directions, and General AI Genesis isn't connected."))}</p>
    </section>
  );
}

/* ---------- 🚪 Exit ---------- */
function Exit() {
  const { go, t, seed } = useApp();
  useEffect(() => { hush(); }, []);
  return (
    <section className="zone exit-page">
      <h1 className="zone-title"><span aria-hidden="true">🌅🚪</span> {t(UI("ออกจากวัด", "Leaving the temple"))}</h1>
      <p className="rest-line">{t(UI("วันนี้พอแล้วก็ได้", "That's enough for today, if you like."))}</p>
      {seed != null && UNITS[seed].question && (
        <div className="seed"><span aria-hidden="true">🌱</span><div><strong>{t(UI("เมล็ดที่คุณเลือกนำกลับไป", "The seed you chose to take home"))}</strong><p>{t(UNITS[seed].question)}</p></div></div>
      )}
      <Teach text={UI("เข้าวัดด้วยคำถาม → ออกจากวัดด้วยสิ่งที่เห็นด้วยตนเอง", "Enter with a question → leave with what you have seen for yourself.")} />
      <p className="quiet center">{t(UI("ไม่ต้องทำอะไรให้สำเร็จก่อนออก และกลับมาเมื่อไรก็ได้ ถ้าอยากมา", "There's nothing you need to finish before leaving. Come back any time, if you want to."))}</p>
      <div className="row center"><button className="chip" onClick={() => go("gate")}>🚪 {t(UI("กลับไปที่ประตูวัด", "Back to the temple gate"))}</button></div>
    </section>
  );
}

/* ---------- sending forms (Netlify Forms; nothing else receives the data) ---------- */
async function sendForm(name, fields, file) {
  const fd = new FormData();
  fd.append("form-name", name);
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v == null ? "" : String(v)));
  if (file) fd.append("attachment", file, file.name);
  const r = await fetch("/", { method: "POST", body: fd });
  if (!r.ok) throw new Error("HTTP " + r.status);
}
const MB = 1024 * 1024;

/* ---------- 💬 feedback & bug reports ---------- */
const FB_TYPES = [
  { k: "unclear", icon: "🙋", label: UI("ตรงนี้ไม่เข้าใจ", "I don't understand this part") },
  { k: "wrong", icon: "🔎", label: UI("คิดว่าตรงนี้อาจผิด", "I think this might be wrong") },
  { k: "lost", icon: "🧭", label: UI("หาทางไม่เจอ", "I can't find my way") },
  { k: "bug", icon: "🐞", label: UI("แจ้งปัญหาการใช้งาน", "Report a bug") },
  { k: "idea", icon: "💡", label: UI("ข้อเสนอแนะ", "Suggestion") },
];
function FeedbackForm({ onDone, compact }) {
  const { t, lang, view } = useApp();
  const [type, setType] = useState(null);
  const [msg, setMsg] = useState("");
  const [device, setDevice] = useState(true);
  const [file, setFile] = useState(null);
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const page = (location.hash || "#gate") + (document.referrer.includes("world.html") ? " (from 3D)" : "");
  const deviceInfo = `${innerWidth}x${innerHeight} · ${navigator.userAgent.replace(/\s*\([^)]*\)/g, " ").slice(0, 120)}`;
  const tooBig = file && file.size > 5 * MB;
  const canSend = type && msg.trim().length >= 3 && !tooBig && state !== "sending";
  const submit = async (e) => {
    e.preventDefault(); if (!canSend) return;
    setState("sending");
    try {
      await sendForm("feedback", { type, message: msg.trim(), page, lang, device: device ? deviceInfo : "(not shared)", "bot-field": "" }, file);
      setState("sent");
    } catch (err) { setState("error"); }
  };
  if (state === "sent") return (
    <div className="fb-done" role="status">
      <p className="lede">🙏 {t(UI("ได้รับแล้ว ขอบคุณที่ช่วยดูแลวัด", "Received. Thank you for helping look after the temple."))}</p>
      <p>{t(UI("สถานะ: รับเรื่องแล้ว ผู้ดูแลจะตรวจและแก้เมื่อมีหลักฐาน", "Status: received. The caretakers will check it and fix things where the evidence supports it."))}</p>
      {onDone && <button className="btn" onClick={onDone}>{t(UI("ปิด", "Close"))}</button>}
    </div>
  );
  return (
    <form className={"fb-form" + (compact ? " compact" : "")} onSubmit={submit} noValidate>
      <fieldset className="fb-types">
        <legend>{t(UI("อยากบอกเรื่องอะไร?", "What would you like to tell us?"))}</legend>
        {FB_TYPES.map((x) => (
          <label key={x.k} className={"fb-type" + (type === x.k ? " on" : "")}>
            <input type="radio" name="fb-type" value={x.k} checked={type === x.k} onChange={() => setType(x.k)} />
            <span aria-hidden="true">{x.icon}</span> {t(x.label)}
          </label>
        ))}
      </fieldset>
      <label className="fb-field" htmlFor="fb-msg">{t(UI("เล่าสั้น ๆ ก็ได้", "A short description is fine"))}
        <textarea id="fb-msg" rows={4} maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} required />
      </label>
      <p className="warn-kids">{t(UI("ไม่ต้องใส่ชื่อจริง โรงเรียน ที่อยู่ หรือเบอร์โทร", "No need for your real name, school, address or phone number."))}</p>
      <details className="study">
        <summary>{t(UI("เพิ่มเติม (ไม่ใส่ก็ได้)", "Extras (optional)"))}</summary>
        <label className="fb-field" htmlFor="fb-file">{t(UI("ภาพหน้าจอ (ไม่เกิน 5 MB)", "Screenshot (up to 5 MB)"))}
          <input id="fb-file" type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        {tooBig && <p className="notice">{t(UI("ไฟล์ใหญ่เกิน 5 MB", "The file is larger than 5 MB"))}</p>}
      </details>
      <div className="fb-attach">
        <span>{t(UI("แนบไปด้วย:", "Attached:"))} <code>{page}</code></span>
        <label className="toggle"><input type="checkbox" checked={device} onChange={(e) => setDevice(e.target.checked)} /> <span>{t(UI("ขนาดจอและชนิดเบราว์เซอร์ (ช่วยหาบั๊ก)", "Screen size and browser type (helps find bugs)"))}</span></label>
      </div>
      {state === "error" && <p className="notice" role="alert">{t(UI("ส่งไม่สำเร็จ ลองอีกครั้ง หรือคัดลอกข้อความไว้ก่อน", "Couldn't send. Try again, or copy your message first."))}</p>}
      <div className="row">
        <button type="submit" className="btn" disabled={!canSend}>{state === "sending" ? t(UI("กำลังส่ง…", "Sending…")) : t(UI("ส่ง", "Send"))}</button>
        {onDone && <button type="button" className="chip" onClick={onDone}>{t(UI("ยกเลิก", "Cancel"))}</button>}
      </div>
      <p className="quiet">{t(UI("ข้อความจะถึงผู้ดูแลวัดเท่านั้น ไม่เปิดเผยต่อสาธารณะ", "Messages reach the temple caretakers only and are never made public."))} <a href="#privacy">{t(UI("เก็บไว้ 90 วัน · ความเป็นส่วนตัว", "Kept 90 days · Privacy"))}</a></p>
    </form>
  );
}
function FeedbackWidget() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  useEffect(() => { const f = () => setOpen(false); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  useEffect(() => { if (!open) return; const k = (e) => { if (e.key === "Escape") setOpen(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [open]);
  return (
    <>
      <button className="fb-fab" onClick={() => setOpen(true)} aria-haspopup="dialog">💬 <span>{t(UI("ส่งความคิดเห็น / แจ้งปัญหา", "Feedback / report a problem"))}</span></button>
      {open && (
        <div className="fb-overlay" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="fb-panel" role="dialog" aria-modal="true" aria-labelledby="fb-title">
            <h2 id="fb-title">💬 {t(UI("ส่งความคิดเห็น / แจ้งปัญหา", "Feedback / report a problem"))}</h2>
            <FeedbackForm compact onDone={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
function FeedbackPage() {
  const { t } = useApp();
  return (
    <section className="zone">
      <h1 className="zone-title"><span aria-hidden="true">💬</span> {t(UI("ส่งความคิดเห็น / แจ้งปัญหา", "Feedback / report a problem"))}</h1>
      <FeedbackForm />
    </section>
  );
}

/* ---------- 🔒 privacy: what is kept, for how long, and who to ask (PDPA; issue #9) ---------- */
// Matches what the site does: the visit counts (sambodhaya_events, 180 days), feedback and donations (90 days, purged
// nightly in Supabase; Netlify Forms copies by the purge-forms function), the public Bodhi leaves, and the settings kept
// only in the browser. Who is responsible and how to ask: Sambodhaya, at privacy@sambodhaya.org (forwarded by ImprovMX to
// the team) or through the feedback form (the team's choice, Arnon, 29 Nov 2026).
const PRIVACY_EMAIL = "privacy@sambodhaya.org";
function Privacy() {
  const { t, go } = useApp();
  const Item = ({ icon, title, children }) => <li><h2><span aria-hidden="true">{icon}</span> {t(title)}</h2>{children}</li>;
  return (
    <section className="zone privacy-page">
      <h1 className="zone-title"><span aria-hidden="true">🔒</span> {t(UI("ความเป็นส่วนตัว", "Privacy"))}</h1>
      <p>{t(UI("วัดสัมโพธายะสร้างขึ้นสำหรับเด็ก จึงขอข้อมูลให้น้อยที่สุด เด็ก ๆ เดินชมวัดได้โดยไม่ต้องบอกชื่อหรือข้อมูลส่วนตัวใด ๆ",
        "Sambodhaya is made for children, so it asks for as little as it can. Children can explore the temple without giving their name or any personal details."))}</p>
      <ul className="privacy-list">
        <Item icon="📱" title={UI("การตั้งค่าในเครื่องนี้", "Settings on this device")}>
          <p>{t(UI("ภาษา ขนาดตัวอักษร ตัวละคร ภารกิจ และสมุดตรา จำไว้ในเบราว์เซอร์ของเครื่องนี้เท่านั้น ไม่ถูกส่งไปที่ไหน ลบได้โดยล้างข้อมูลเว็บไซต์ในเบราว์เซอร์",
            "Language, text size, your avatar, quests and the passport are remembered only in this browser. They are never sent anywhere; clearing the site's data in the browser removes them."))}</p>
        </Item>
        <Item icon="📊" title={UI("การนับผู้เยี่ยมชม", "Counting visits")}>
          <p>{t(UI("เรานับการเยี่ยมชมแบบไม่ระบุตัวตน: รหัสสุ่มของการเยี่ยมชมครั้งนั้น (อยู่ในแท็บนี้เท่านั้น) หน้าและขั้นตอนที่เปิด ประเภทอุปกรณ์ (โทรศัพท์ แท็บเล็ต หรือคอมพิวเตอร์) ภาษา และคุณภาพภาพ ไม่เก็บชื่อหรือที่อยู่ IP เก็บไว้ 180 วันแล้วลบอัตโนมัติ ถ้าเบราว์เซอร์ส่งสัญญาณ “ไม่ติดตาม” (Do Not Track หรือ GPC) จะไม่นับเลย",
            "We count visits anonymously: a random code for that visit (kept only in this tab), the pages and steps opened, the kind of device (phone, tablet or computer), the language and the graphics quality. No name or IP address is kept. The counts are deleted automatically after 180 days, and nothing is counted if the browser sends “Do Not Track” or GPC."))}</p>
        </Item>
        <Item icon="💬" title={UI("ความคิดเห็นและการแจ้งปัญหา", "Feedback and problem reports")}>
          <p>{t(UI("สิ่งที่คุณเขียน หน้าที่ส่งมา ภาษา ข้อมูลอุปกรณ์ (ถ้าเลือกส่ง) และไฟล์แนบ (ถ้ามี) ไม่ขออีเมล เก็บไว้ 90 วันแล้วลบอัตโนมัติ",
            "What you write, the page it came from, the language, device details (if you choose to send them) and an attachment (if any). No email is asked for. Kept 90 days, then deleted automatically."))}</p>
        </Item>
        <Item icon="🤲" title={UI("การสมทบทุน (เฉพาะผู้ใหญ่ อายุ 18 ปีขึ้นไป)", "Donations (adults 18+ only)")}>
          <p>{t(UI("ชื่อ (หรือไม่ระบุชื่อ) จำนวนเงิน วิธีโอน สลิป ข้อความ และอีเมลถ้าให้ไว้เพื่อการขอบคุณ ใช้เพื่อยืนยันการโอน การทำบัญชีและการตรวจสอบ และเพื่อขอบคุณเท่านั้น เก็บไว้ 90 วันแล้วลบอัตโนมัติ ระบบไม่รับรายการที่ไม่ได้ยืนยันว่าอายุ 18 ปีขึ้นไปและยินยอม",
            "Your name (or none), the amount, the method, the slip, a note, and an email if you give one for a thank-you. They are used only to verify the transfer, for accounting and audit checks, and to thank you. Kept 90 days, then deleted automatically. A donation without the 18+ confirmation and consent is not accepted."))}</p>
        </Item>
        <Item icon="🍃" title={UI("ใบโพธิ์", "Bodhi leaves")}>
          <p>{t(UI("ชื่อ คำอุทิศ และคำอธิษฐานบนใบโพธิ์ แสดงต่อสาธารณะบนต้นโพธิ์และเก็บไว้ถาวร จนกว่าคุณจะขอให้นำออก",
            "The name, dedication and wish on a Bodhi leaf are shown publicly on the tree and kept permanently, until you ask for the leaf to be taken down."))}</p>
        </Item>
        <Item icon="🗄️" title={UI("ข้อมูลอยู่ที่ไหน", "Where it is kept")}>
          <p>{t(UI("เว็บไซต์และแบบฟอร์มอยู่บน Netlify ฐานข้อมูลอยู่บน Supabase ทั้งสองเป็นผู้ให้บริการที่เก็บข้อมูลแทนเรา เราไม่ขายหรือแบ่งปันข้อมูลให้ใคร",
            "The site and its forms are hosted by Netlify, and the database by Supabase; both keep the data on our behalf. We don't sell or share it with anyone."))}</p>
        </Item>
      </ul>
      <div className="notice">
        <h2>{t(UI("ใครรับผิดชอบ และติดต่ออย่างไร", "Who is responsible, and how to ask"))}</h2>
        <p>{t(UI("วัดสัมโพธายะ (Sambodhaya) เป็นผู้ควบคุมข้อมูลส่วนบุคคลตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) คุณมีสิทธิ์ขอดู แก้ไข หรือลบข้อมูลของคุณ และถอนความยินยอมได้ทุกเมื่อ เขียนถึงเราที่ ",
          "Sambodhaya is responsible for this data (the data controller under Thailand's Personal Data Protection Act, PDPA). You may ask to see, correct or delete your data, and withdraw your consent, at any time. Write to us at "))}<a href={"mailto:" + PRIVACY_EMAIL}>{PRIVACY_EMAIL}</a>{t(UI(" หรือผ่านแบบฟอร์มความคิดเห็น บอกว่าส่งอะไรมาและประมาณเมื่อไร เราจะตอบภายใน 30 วัน และคุณร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส.) ได้",
          " or through the feedback form, saying what you sent and roughly when; we answer within 30 days. You may also complain to Thailand's Personal Data Protection Committee (PDPC)."))}</p>
        <div className="row"><a className="btn" href={"mailto:" + PRIVACY_EMAIL}>✉️ {PRIVACY_EMAIL}</a><button className="btn" onClick={() => go("feedback")}>💬 {t(UI("แบบฟอร์มความคิดเห็น", "The feedback form"))}</button></div>
      </div>
    </section>
  );
}

/* ---------- 🤲 donation & development fund (adults) ---------- */
function Copy({ text }) {
  const { t } = useApp();
  const [ok, setOk] = useState(false);
  return <button type="button" className="chip" onClick={() => { navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }).catch(() => {}); }}>{ok ? "✓ " + t(UI("คัดลอกแล้ว", "Copied")) : "📋 " + t(UI("คัดลอก", "Copy"))}</button>;
}
// The LINE OpenChat community (for adults): opens LINE in a new tab. Its wording and link are in content/world/signs.json
// ("community", editable in /admin) and the left gate post of the 3D temple uses the same.
function CommunityLink({ button = false }) {
  const { t } = useApp();
  return <a className={button ? "btn line-btn" : "adult-link"} href={COMMUNITY.url} target="_blank" rel="noopener noreferrer">💬 {t(COMMUNITY.title)}{button ? "" : ` · ${t(COMMUNITY.sub)}`}</a>;
}
function CommunityBox() {
  const { t } = useApp();
  return (
    <div className="community-box">
      <h2>💬 {t(UI("ชุมชนออนไลน์ของวัด", "The temple's online community"))}</h2>
      <p>{t(UI("พูดคุยกับผู้ใหญ่คนอื่น ๆ ที่สนใจวัดสัมโพธายะ รับข่าวงานบุญและความคืบหน้าการสร้างวัด ใน LINE OpenChat (เปิดในแอป LINE)", "Talk with other adults who care about Sambodhaya, and hear about merit-making days and the building work, in LINE OpenChat (opens in the LINE app)."))}</p>
      <div className="row"><CommunityLink button /></div>
      <p className="quiet">{t(COMMUNITY.sub)}</p>
    </div>
  );
}

/* ---------- 👨‍👩‍👧 for parents & teachers: the grown-ups' own door (issue #15) ---------- */
// Support, the Bodhi-leaf tree, the community, privacy and feedback live here, out of the child's footer.
// These views get the quieter adult look (html[data-area="adult"]) and the AdultBar instead of the child's paths.
const ADULT_VIEWS = ["parents", "support", "tree", "privacy", "feedback"];
function AdultBar() {
  const { t, go, view, settings, setSettings } = useApp();
  const tabs = [
    // [view, name, short name for phones]
    ["parents", UI("หน้าแรก", "Start"), UI("เริ่ม", "Start")],
    ["support", UI("สมทบทุน", "Support"), UI("สมทบทุน", "Give")],
    ["tree", UI("ต้นโพธิ์", "Bodhi tree"), UI("ต้นโพธิ์", "Tree")],
    ["privacy", UI("ความเป็นส่วนตัว", "Privacy"), UI("ส่วนตัว", "Privacy")],
    ["feedback", UI("ความคิดเห็น", "Feedback"), UI("ติชม", "Feedback")],
  ];
  const other = settings.lang === "th" ? "en" : "th";
  return (
    <header className="top adult-top">
      <div className="adult-head">
        <button className="brand" onClick={() => go("parents")}>
          <span className="brand-mark" aria-hidden="true">☸</span><span>{t(UI("สำหรับผู้ปกครองและครู", "For parents & teachers"))}</span>
        </button>
        <div className="adult-tools">
          <button className="way" onClick={() => setSettings({ ...settings, lang: other })} lang={other}>{other === "en" ? "English" : "ภาษาไทย"}</button>
          {FROM_3D
            ? <a className="way" href="world.html?return=1">{t(UI("← กลับวัด 3 มิติ", "← Back to the 3D temple"))}</a>
            : <button className="way" onClick={() => go("gate")}>{t(UI("← กลับวัดของเด็ก ๆ", "← Back to the children's temple"))}</button>}
        </div>
      </div>
      <nav className="adult-nav" aria-label={t(UI("ส่วนสำหรับผู้ใหญ่", "Grown-ups' area"))}>
        {tabs.map(([v, name, short]) => <button key={v} className="adult-tab" aria-current={view === v ? "page" : undefined} onClick={() => go(v)}><span className="tab-long">{t(name)}</span><span className="tab-short">{t(short)}</span></button>)}
      </nav>
    </header>
  );
}
function Parents() {
  const { t, go } = useApp();
  const Door = ({ to, icon, title, text }) => (
    <li><button className="adult-door" onClick={() => go(to)}><span className="adult-door-icon" aria-hidden="true">{icon}</span><span><strong>{t(title)}</strong><span>{t(text)}</span></span></button></li>
  );
  return (
    <section className="zone parents-page">
      <h1 className="zone-title">{t(UI("สำหรับผู้ปกครองและครู", "For parents & teachers"))}</h1>
      <p className="lede">{t(UI("วัดสัมโพธายะออนไลน์ทำขึ้นสำหรับเด็กอายุ 10 ปีขึ้นไป ส่วนนี้สำหรับผู้ใหญ่ที่อยู่ข้าง ๆ เด็ก",
        "The Sambodhaya Online Temple is made for children aged 10 and up. This part is for the grown-ups beside them."))}</p>
      <div className="adult-about">
        <h2>{t(UI("เด็ก ๆ จะได้พบอะไรในวัด", "What children find in the temple"))}</h2>
        <ul>
          <li>{t(UI("เรื่องราวแปดตอนจากพุทธประวัติ (U01–U08) แต่ละเรื่องอ่านจบในราวห้านาที พร้อมคำถามชวนคิด", "Eight stories from the Buddha's life (U01–U08), each about five minutes long, with questions to think about."))}</li>
          <li>{t(UI("สวนสังเกตใจ สำหรับฝึกสังเกตกาย ความรู้สึก และใจ อย่างสั้น ๆ และสบาย ๆ", "A Practice Garden for short, gentle practice in noticing the body, feelings and mind."))}</li>
          <li>{t(UI("วัด 3 มิติที่เดินชมได้", "A 3D temple to walk around in."))}</li>
        </ul>
        <h2>{t(UI("เราบอกเสมอว่าเนื้อหามาจากไหน", "We always say where the content comes from"))}</h2>
        <ul className="adult-marks">
          {[["source", UI("ข้อความที่แหล่งอ้างอิงกล่าวไว้ เปิดดูต้นทางได้ทุกครั้ง", "what the cited source says; the source can always be opened.")],
            ["translation", UI("แปลจากต้นทาง", "translated from the source.")],
            ["explain", UI("ทางวัดอธิบายเพิ่มให้เด็กเข้าใจ", "the temple's own words, to help children understand.")],
            ["unknown", UI("ยังไม่ผ่านการตรวจทาน", "not yet checked by a reviewer.")]].map(([k, text]) => <li key={k}><Tag kind={k} /> {t(text)}</li>)}
        </ul>
        <h2>{t(UI("ไม่ต้องสมัคร ไม่มีคะแนน", "No sign-up, no scores"))}</h2>
        <p>{t(UI("เด็กไม่ต้องสมัครหรือใส่ชื่อ ไม่มีคะแนน และออกได้ทุกเมื่อ", "Children don't sign up or give their name, there are no scores, and they can leave at any time."))} <button type="button" className="link" onClick={() => go("library")}>{t(UI("ดูที่มาของทุกเรื่องในห้องสมุด", "See every story's sources in the Library"))} →</button></p>
      </div>
      <ul className="adult-doors">
        <Door to="support" icon="🤲" title={UI("สมทบทุนพัฒนาและสร้างวัด", "Support the temple's development")} text={UI("โอนผ่านพร้อมเพย์หรือบัญชีธนาคาร แล้วส่งสลิป", "Give by PromptPay or bank transfer, then send the slip.")} />
        <Door to="tree" icon="🍃" title={UI("ต้นโพธิ์เงิน-โพธิ์ทอง", "The silver and gold Bodhi tree")} text={UI("ใบโพธิ์ที่มีชื่อของผู้ร่วมสร้างวัด", "A leaf with a name for each gift to the temple.")} />
        <Door to="privacy" icon="🔒" title={UI("ความเป็นส่วนตัว", "Privacy")} text={UI("เราเก็บอะไร นานแค่ไหน และติดต่อเราอย่างไร", "What we keep, for how long, and how to ask us.")} />
        <Door to="feedback" icon="💬" title={UI("ส่งความคิดเห็น / แจ้งปัญหา", "Feedback / report a problem")} text={UI("บอกเราว่าอะไรดี อะไรควรแก้", "Tell us what works and what should change.")} />
      </ul>
      <CommunityBox />
    </section>
  );
}

function Support() {
  const { t, lang, go } = useApp();
  const S = SUPPORT;
  const ready = !!(S.recipient && (S.promptpayQr || S.promptpayId || S.bank) && S.retentionDays);
  const method = S.promptpayQr || S.promptpayId ? "promptpay or bank" : "bank"; // (both are shown together)
  const [f, setF] = useState({ anonymous: false, name: "", amount: "", note: "", email: "", thanks: "private", agree: false, leaf: true, leafName: "", leafDed: "", leafWish: "" });
  const [leafId] = useState(newLeafId);
  const [stage, setStage] = useState(1); // 1: the transfer details; 2: the slip form (shown once they say they've transferred)
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [state, setState] = useState("idle");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  useEffect(() => { if (!file || !file.type.startsWith("image/")) { setPreview(null); return; } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  const fileOk = file && file.size <= 8 * MB && /^(image\/|application\/pdf)/.test(file.type);
  const valid = ready && (f.anonymous || f.name.trim()) && Number(f.amount) > 0 && fileOk && f.agree && state !== "sending"; // (the slip itself shows the date and time)
  // the Bodhi leaf: its metal follows the amount; the name on it is the donor's unless they write another (or none, anonymous)
  const metal = metalFor(f.amount), wantLeaf = f.leaf && !!metal;
  const leafName = (f.leafName.trim() || (f.anonymous ? "" : f.name.trim())).slice(0, 40);
  const submit = async (e) => {
    e.preventDefault(); if (!valid) return;
    setState("sending");
    try {
      const leaf = wantLeaf ? { leaf_id: leafId, leaf_metal: metal, leaf_name: leafName, leaf_dedication: f.leafDed.trim(), leaf_wish: f.leafWish.trim() } : {};
      await sendForm("donation", { name: f.anonymous ? "(anonymous)" : f.name.trim(), amount: f.amount, method, note: f.note.trim(), email: f.email.trim(), thanks: f.anonymous ? "private" : f.thanks, adult: "yes", consent: "yes", lang, ...leaf, "bot-field": "" }, file);
      if (wantLeaf) store.set("my-leaves", [...myLeaves().filter((x) => x !== leafId), leafId]); // (this device remembers its leaves, to mark them on the tree)
      track("donation_sent"); if (wantLeaf) track("leaf_asked");
      setState("sent"); window.scrollTo(0, 0);
    } catch (err) { setState("error"); }
  };
  const waiting = <p className="notice"><Tag kind="unknown" /> {t(UI("รอข้อมูลจริงจากทีมผู้ดูแล ยังไม่ได้ใส่", "Awaiting the real details from the temple team; not filled in yet."))}</p>;
  if (state === "sent") return (
    <section className="zone support">
      <h1 className="zone-title">🙏 {t(UI("ขอบคุณที่ร่วมสมทบทุน", "Thank you for your support"))}</h1>
      <div className="step">
        <p className="lede">{t(UI("ได้รับการแจ้งโอนแล้ว", "We've received your transfer notice."))}</p>
        <ol className="flow-steps"><li className="on">① {t(UI("โอน", "Transfer"))}</li><li className="on">② {t(UI("แจ้งสลิป", "Send slip"))}</li><li className="now">③ {t(UI("รอตรวจสอบ", "Awaiting check"))}</li></ol>
        <p>{t(UI("สถานะ: รอตรวจสอบ ผู้ดูแลจะตรวจยอดกับบัญชีก่อน แล้วจึงขอบคุณตามที่คุณเลือกไว้", "Status: awaiting check. The caretakers verify the amount against the account first, then thank you the way you chose."))}</p>
        {wantLeaf && <div className="leaf-ask">
          <LeafArt metal={metal} name={leafName || t(ANON_LEAF)} dedication={f.leafDed.trim()} wish={f.leafWish.trim()} size={120} />
          <div>
            <p>{t(UI("ใบโพธิ์ของคุณจะแขวนบนต้นเมื่อตรวจยอดแล้ว ลิงก์ของใบนี้ (เก็บไว้หรือแชร์ให้คนที่คุณอุทิศให้ได้):", "Your leaf goes up on the tree once the transfer is checked. Its link (keep it, or share it with the one you dedicated it to):"))}</p>
            <p><a href={"#tree/" + leafId} className="mono">{leafLink(leafId)}</a> <Copy text={leafLink(leafId)} /></p>
          </div>
        </div>}
        <div className="row"><button className="btn" onClick={() => go("gate")}>{t(UI("กลับประตูวัด", "Back to the temple gate"))}</button>{wantLeaf && <button className="btn" onClick={() => go("tree")}>🍃 {t(UI("ไปดูต้นโพธิ์", "See the Bodhi tree"))}</button>}</div>
      </div>
      <CommunityBox />
    </section>
  );
  return (
    <section className="zone support">
      <p className="eyebrow-adult">{t(UI("สำหรับผู้ใหญ่", "For adults"))}</p>
      <h1 className="zone-title">🤲 {t(UI("สมทบทุนพัฒนาและสร้างวัด", "Support the temple's development"))}</h1>
      <p className="lede">{t(UI("วัดสัมโพธายะเปิดให้ทุกคนใช้ฟรีเสมอ ไม่ต้องบริจาคก็เรียนได้ครบทุกอย่าง", "Wat Sambodhaya is always free for everyone. Nothing here requires a donation."))}</p>

      <ol className="flow-steps" aria-label={t(UI("ขั้นตอน", "Steps"))}><li className={stage === 1 ? "now" : "on"}>① {t(UI("โอน", "Transfer"))}</li><li className={stage === 2 ? "now" : ""}>② {t(UI("แจ้งสลิป", "Send slip"))}</li><li>③ {t(UI("รอตรวจสอบ", "Awaiting check"))}</li></ol>

      {stage === 1 && <div className="step">
        <h2>① {t(UI("โอนเงิน", "Make the transfer"))}</h2>
        {/* the QR code and the bank details side by side (stacked on phones): scan, or transfer by account number */}
        <div className="pay-grid">
          <div className="pay-card">
            <h3>📱 PromptPay</h3>
            {S.promptpayQr ? <img className="qr" src={S.promptpayQr} alt={t(UI("คิวอาร์โค้ดพร้อมเพย์ของวัด", "The temple's PromptPay QR code"))} />
              : <div className="qr qr-ph" role="img" aria-label={t(UI("ที่สำหรับคิวอาร์โค้ดพร้อมเพย์ ยังไม่มี", "Place for the PromptPay QR code, not available yet"))}><span aria-hidden="true">▦</span><span>{t(UI("คิวอาร์โค้ดพร้อมเพย์", "PromptPay QR code"))}</span><span className="quiet">{t(UI("เร็ว ๆ นี้", "coming soon"))}</span></div>}
            {S.promptpayId && <p>PromptPay: <strong className="mono">{S.promptpayId}</strong> <Copy text={S.promptpayId} /></p>}
            <p className="quiet">{S.promptpayQr ? t(UI("สแกนด้วยแอปธนาคาร แล้วตรวจชื่อผู้รับให้ตรงก่อนกดยืนยัน", "Scan with your banking app and check the recipient name before confirming.")) : t(UI("ระหว่างนี้โอนผ่านเลขบัญชีได้เลย", "Meanwhile, please transfer by account number."))}</p>
          </div>
          <div className="pay-card">
            <h3>🏦 {t(UI("โอนผ่านธนาคาร", "Bank transfer"))}</h3>
            {S.bank ? <dl className="pay bank">
              <dt>{t(UI("ธนาคาร", "Bank"))}</dt><dd>{t(S.bank.bank)}</dd>
              <dt>{t(UI("ชื่อบัญชี", "Account name"))}</dt><dd>{t(S.bank.name)}</dd>
              <dt>{t(UI("เลขที่บัญชี", "Account number"))}</dt><dd><strong className="mono">{S.bank.number}</strong> <Copy text={S.bank.number.replace(/\D/g, "")} /></dd>
            </dl> : waiting}
          </div>
        </div>
        {S.recipient ? <p className="quiet">{t(UI("ผู้รับเงิน", "Recipient"))}: {t(S.recipient)}</p> : waiting}
        {S.taxNote ? <p className="quiet">{t(S.taxNote)}</p> : <p className="quiet"><Tag kind="unknown" /> {t(UI("ข้อมูลเรื่องใบลดหย่อนภาษี: รอข้อมูลจากทีม", "Tax receipts: awaiting information from the team"))}</p>}
        <p className="leaf-invite">🍃 {t(UI("ร่วมทำบุญแล้วแขวนใบโพธิ์ที่มีชื่อของคุณหรือคนที่คุณรักบนต้นโพธิ์ของวัดได้ ", "With your gift you can hang a leaf with your name, or a loved one's, on the temple's Bodhi tree. "))}<button type="button" className="link" onClick={() => go("tree")}>{t(UI("ดูต้นโพธิ์", "See the tree"))} →</button></p>
        <div className="row"><button type="button" className="btn big" onClick={() => { setStage(2); window.scrollTo(0, 0); }}>{t(UI("โอนเรียบร้อยแล้ว – แนบสลิป", "I've completed the transfer – attach the slip"))} →</button></div>
        <details className="uses-more">
          <summary>{t(UI("เงินสมทบนำไปใช้กับอะไรบ้าง", "What contributions go towards"))}</summary>
          <ul className="uses">
            <li><span aria-hidden="true">🏯</span> {t(UI("สร้างและพัฒนาวัด ทั้งวัดออนไลน์และพื้นที่จริง", "Building and developing the temple, online and physical"))}</li>
            <li><span aria-hidden="true">🤖</span> {t(UI("ค่าเครื่องมือ AI รายเดือน เช่น Claude, Midjourney และ AI APIs", "Monthly AI tools such as Claude, Midjourney and AI APIs"))}</li>
            <li><span aria-hidden="true">📚</span> {t(UI("คอร์สและแหล่งเรียนรู้ที่ทีมต้องใช้", "Courses and learning resources the team needs"))}</li>
            <li><span aria-hidden="true">🖥️</span> {t(UI("เซิร์ฟเวอร์และโฮสติ้ง", "Servers and hosting"))}</li>
          </ul>
        </details>
      </div>}

      {stage === 2 && <form className="step" onSubmit={submit} noValidate>
        <h2>② {t(UI("แจ้งการโอนและแนบสลิป", "Tell us about your transfer"))}</h2>
        <p><button type="button" className="link" onClick={() => setStage(1)}>← {t(UI("ดูข้อมูลการโอนอีกครั้ง", "See the transfer details again"))}</button></p>
        <label className="toggle"><input type="checkbox" checked={f.anonymous} onChange={set("anonymous")} /> <span>{t(UI("ไม่ประสงค์ออกนาม", "I'd like to stay anonymous"))}</span></label>
        {!f.anonymous && <label className="fb-field" htmlFor="d-name">{t(UI("ชื่อผู้สมทบ", "Your name"))} *<input id="d-name" value={f.name} onChange={set("name")} autoComplete="name" /></label>}
        <label className="fb-field" htmlFor="d-amount">{t(UI("จำนวนเงิน (บาท)", "Amount (THB)"))} *<input id="d-amount" type="number" min="1" step="0.01" inputMode="decimal" value={f.amount} onChange={set("amount")} /></label>
        <fieldset className="fb-types leaf-ask-box">
          <legend>🍃 {t(UI("แขวนใบโพธิ์บนต้นโพธิ์เงิน-โพธิ์ทอง", "Hang a leaf on the silver and gold Bodhi tree"))}</legend>
          <label className="toggle"><input type="checkbox" checked={f.leaf} onChange={set("leaf")} /> <span>{t(UI("แขวนใบโพธิ์ที่มีชื่อบนต้นโพธิ์ของวัด", "Hang a leaf with a name on the temple's Bodhi tree"))}</span></label>
          {f.leaf && !metal && <p className="quiet">{t(UI(`ใบโพธิ์นากตั้งแต่ ${SUPPORT.leaves.copper} บาท ใบเงินตั้งแต่ ${SUPPORT.leaves.silver} บาท ใบทองตั้งแต่ ${SUPPORT.leaves.gold} บาท`, `Pink gold (nak) leaves from ${SUPPORT.leaves.copper} baht, silver from ${SUPPORT.leaves.silver}, gold from ${SUPPORT.leaves.gold}.`))}</p>}
          {wantLeaf && <div className="leaf-ask">
            <LeafArt metal={metal} name={leafName || t(ANON_LEAF)} dedication={f.leafDed.trim()} wish={f.leafWish.trim()} size={120} />
            <div className="leaf-fields">
              <p><strong>{t(METAL[metal])}</strong></p>
              <label className="fb-field" htmlFor="l-name">{t(UI("ชื่อบนใบ", "Name on the leaf"))}<input id="l-name" maxLength={40} value={f.leafName} placeholder={f.anonymous ? t(ANON_LEAF) : f.name} onChange={set("leafName")} /></label>
              <label className="fb-field" htmlFor="l-ded">{t(UI("อุทิศส่วนกุศลแด่ (ไม่ใส่ก็ได้)", "Dedicate it to (optional)"))}<input id="l-ded" maxLength={60} value={f.leafDed} placeholder={t(UI("เช่น คุณแม่ หรือชื่อผู้ล่วงลับ", "e.g. my mother, or someone who has passed away"))} onChange={set("leafDed")} /></label>
              <label className="fb-field" htmlFor="l-wish">{t(UI("คำอธิษฐานสั้น ๆ (ไม่ใส่ก็ได้)", "A short wish (optional)"))}<input id="l-wish" maxLength={80} value={f.leafWish} onChange={set("leafWish")} /></label>
            </div>
          </div>}
          {wantLeaf && <p className="notice">{t(UI("โปรดทราบ: ใบโพธิ์เป็นของสาธารณะและเก็บไว้ถาวร เมื่อผู้ดูแลตรวจยอดโอนแล้ว ชื่อ คำอุทิศ และคำอธิษฐานบนใบจะแสดงบนต้นโพธิ์ให้ทุกคนเห็น และอยู่บนต้นตลอดไป ไม่ลบเองเมื่อครบกำหนดเหมือนสลิป (ไม่แสดงจำนวนเงิน) ขอเอาใบลงได้ทุกเมื่อทาง ", "Please note: a leaf is public and permanent. Once the caretakers have checked the transfer, the name, dedication and wish on it are shown on the tree for everyone to see. They stay there permanently and are not deleted after a set time like the slip (the amount is never shown). Ask us to take the leaf down any time through "))}<a href="#feedback">{t(UI("แบบฟอร์มความคิดเห็น", "the feedback form"))}</a></p>}
        </fieldset>
        <label className="fb-field" htmlFor="d-slip">{t(UI("สลิปการโอน (รูปหรือ PDF ไม่เกิน 8 MB)", "Transfer slip (image or PDF, up to 8 MB)"))} *
          <input id="d-slip" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        {file && !fileOk && <p className="notice" role="alert">{t(UI("ใช้ได้เฉพาะรูปหรือ PDF ขนาดไม่เกิน 8 MB", "Only images or PDFs up to 8 MB"))}</p>}
        {preview && <img className="slip-preview" src={preview} alt={t(UI("ตัวอย่างสลิปที่เลือก", "Preview of the chosen slip"))} />}
        <p className="quiet">{t(UI("สลิปมีชื่อและเลขบัญชีของคุณ เราใช้เพื่อยืนยันการโอน การทำบัญชีและการตรวจสอบเท่านั้น", "Your slip shows your name and account number. We use it only to confirm the transfer and for accounting and audit checks."))}</p>
        <label className="fb-field" htmlFor="d-note">{t(UI("ข้อความถึงวัด (ไม่ใส่ก็ได้)", "A message to the temple (optional)"))}<textarea id="d-note" rows={2} maxLength={500} value={f.note} onChange={set("note")} /></label>
        <label className="fb-field" htmlFor="d-email">{t(UI("อีเมลสำหรับแจ้งผลการตรวจ (ไม่ใส่ก็ได้)", "Email to hear when it's verified (optional)"))}<input id="d-email" type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
        {!f.anonymous && (
          <fieldset className="fb-types">
            <legend>{t(UI("การขอบคุณ", "How we thank you"))}</legend>
            <label className={"fb-type" + (f.thanks === "private" ? " on" : "")}><input type="radio" name="d-thanks" value="private" checked={f.thanks === "private"} onChange={set("thanks")} /> {t(UI("ขอบคุณเป็นการส่วนตัว ไม่แสดงชื่อ", "Thank me privately; don't show my name"))}</label>
            <label className={"fb-type" + (f.thanks === "public" ? " on" : "")}><input type="radio" name="d-thanks" value="public" checked={f.thanks === "public"} onChange={set("thanks")} /> {t(UI("แสดงชื่อในรายชื่อผู้สนับสนุน (ไม่แสดงจำนวนเงิน)", "Show my name on the supporters list (never the amount)"))}</label>
          </fieldset>
        )}
        <label className="toggle consent"><input type="checkbox" checked={f.agree} onChange={set("agree")} /> <span>{t(UI("ฉันอายุ 18 ปีขึ้นไป และยินยอมให้เก็บข้อมูลและสลิปไว้เพื่อการตรวจสอบ", "I am 18+ and consent to my slip data being kept for audit purposes"))} ({S.retentionDays ? `${S.retentionDays} ${t(UI("วัน", "days"))}` : "…"}){wantLeaf && t(UI(" และยินยอมให้แสดงชื่อ คำอุทิศ และคำอธิษฐานบนใบโพธิ์ต่อสาธารณะและเก็บไว้ถาวร", ", and to the name, dedication and wish on my leaf being shown publicly on the tree and kept permanently"))} *</span></label>
        <p className="quiet">{t(UI("ข้อมูลและสลิปใช้เพื่อยืนยันการโอน การทำบัญชีและการตรวจสอบ และเพื่อขอบคุณเท่านั้น แล้วลบทิ้ง ขอลบได้ทาง ", "The information and slip are used only to verify the transfer, for accounting and audit checks, and to thank you, then deleted. Request deletion through "))}<a href="#feedback">{t(UI("แบบฟอร์มความคิดเห็น", "the feedback form"))}</a> · <a href="#privacy">{t(UI("ความเป็นส่วนตัว", "Privacy"))}</a></p>
        {!ready && <p className="notice"><Tag kind="unknown" /> {t(UI("ยังส่งไม่ได้: รอข้อมูลจริงจากทีม", "Can't be sent yet: awaiting from the team"))}: {[
          !(S.promptpayQr || S.promptpayId || S.bank) && t(UI("บัญชีรับเงิน", "the account")),
          !S.recipient && t(UI("ชื่อผู้รับเงิน", "the recipient")),
          !S.retentionDays && t(UI("ระยะเวลาเก็บข้อมูล", "the retention period")),
        ].filter(Boolean).join(", ")}</p>}
        {state === "error" && <p className="notice" role="alert">{t(UI("ส่งไม่สำเร็จ ลองอีกครั้ง", "Couldn't send. Please try again."))}</p>}
        <div className="row"><button type="submit" className="btn big" disabled={!valid}>{state === "sending" ? t(UI("กำลังส่ง…", "Sending…")) : t(UI("ส่งการแจ้งโอน", "Send transfer notice"))}</button></div>
        <p className="quiet">* {t(UI("จำเป็นต้องกรอก", "required"))}</p>
      </form>}
      <CommunityBox />
    </section>
  );
}

/* ---------- 🍃 the Bodhi leaf tree (ต้นโพธิ์เงิน-โพธิ์ทอง) ---------- */
// A gift may hang a leaf on the temple's offering tree: copper, silver or gold by the amount (SUPPORT.leaves), with a
// name, a dedication and a short wish. It goes up once the caretakers mark the gift Verified on the records page
// (the database then copies it to the public list, without the amount). Read by this page and the 3D temple.
const METALS = ["gold", "silver", "copper"];
const METAL = {
  gold: { th: "ใบโพธิ์ทอง", en: "Gold leaf", hi: "#fff1b0", mid: "#e2b24c", lo: "#9c6c18" },
  silver: { th: "ใบโพธิ์เงิน", en: "Silver leaf", hi: "#ffffff", mid: "#cfd5dc", lo: "#7c8691" },
  copper: { th: "ใบโพธิ์นาก", en: "Pink gold leaf", hi: "#ffdcd2", mid: "#c98674", lo: "#7a4234" },
};
const metalFor = (amount) => { const a = Number(amount) || 0, L = SUPPORT.leaves; return a >= L.gold ? "gold" : a >= L.silver ? "silver" : a >= L.copper ? "copper" : null; };
const newLeafId = () => { const A = "abcdefghijkmnpqrstuvwxyz23456789", r = new Uint8Array(10); crypto.getRandomValues(r); return Array.from(r, (b) => A[b % A.length]).join(""); };
const leafLink = (id) => `${location.origin}/#tree/${id}`;
const ANON_LEAF = UI("ผู้ไม่ประสงค์ออกนาม", "Anonymous");
const myLeaves = () => store.get("my-leaves", []);
let leavesCache = null;
function useLeaves() {
  const [st, setSt] = useState(leavesCache ? { list: leavesCache, state: "ok" } : { list: [], state: "loading" });
  useEffect(() => {
    let live = true;
    fetch("/.netlify/functions/leaves").then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list) => { leavesCache = Array.isArray(list) ? list : []; if (live) setSt({ list: leavesCache, state: "ok" }); })
      .catch(() => { if (live) setSt((s) => (s.state === "ok" ? s : { list: [], state: "error" })); });
    return () => { live = false; };
  }, []);
  return st;
}
// a Bodhi leaf, point down: heart-shaped with a long drip tip (the same outline as the leaves in the 3D temple)
const LEAF_PATH = "M0,-46 C14,-58 40,-50 38,-24 C36,-4 14,14 0,52 C-14,14 -36,-4 -38,-24 C-40,-50 -14,-58 0,-46 Z";
function LeafGrad({ id, metal }) {
  const m = METAL[metal];
  return <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={m.hi} /><stop offset=".45" stopColor={m.mid} /><stop offset="1" stopColor={m.lo} /></linearGradient>;
}
// one leaf drawn large, with its words: the preview on the support page and the leaf card on the tree page
function LeafArt({ metal = "gold", name, dedication, wish, size = 180 }) {
  const { t } = useApp();
  const id = "lg-" + metal, ink = metal === "copper" ? "#fff6ea" : "#3a2a1d";
  const line = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s);
  return (
    <svg className="leaf-art" viewBox="-50 -64 100 124" width={size} height={size * 1.24} role="img"
      aria-label={[t(METAL[metal]), name, dedication && t(UI("อุทิศแด่ ", "Dedicated to ")) + dedication, wish].filter(Boolean).join(" · ")}>
      <defs><LeafGrad id={id} metal={metal} /></defs>
      <line x1="0" y1="-64" x2="0" y2="-46" stroke="#8a6a3a" strokeWidth="1.2" />
      <path d={LEAF_PATH} fill={`url(#${id})`} stroke={METAL[metal].lo} strokeWidth="1.2" />
      <path d="M0,-44 L0,46 M0,-20 L-22,-34 M0,-20 L22,-34 M0,0 L-24,-12 M0,0 L24,-12" stroke={METAL[metal].lo} strokeOpacity=".35" strokeWidth=".8" fill="none" />
      <g fill={ink} textAnchor="middle" fontFamily="Itim, Mali, sans-serif">
        <text y="-18" fontSize="9">{line(name, 18)}</text>
        {dedication && <><text y="-4" fontSize="5">{t(UI("อุทิศส่วนกุศลแด่", "dedicated to"))}</text><text y="5" fontSize="6.5">{line(dedication, 22)}</text></>}
        {wish && <text y={dedication ? 17 : 0} fontSize="5.5">{line(wish, 26)}</text>}
      </g>
    </svg>
  );
}
// The tree on this page: a gilded tree in three tiers, gold at the top, silver in the middle and copper below, like
// the temple's offering trees. Each tier has hooks along its branches; leaves take the hooks in a fixed scattered
// order, and once every hook of a tier is taken, the next leaves hang beneath the earlier ones on the same hooks.
const TIERS = { gold: [[150, 62], [122, 50]], silver: [[262, 104], [228, 92], [196, 80]], copper: [[392, 150], [356, 138], [322, 126], [290, 114]] };
const HOOKS = (() => {
  const out = {};
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const k of METALS) {
    const list = [], n = k === "gold" ? 5 : k === "silver" ? 7 : 9;
    TIERS[k].forEach(([y, span]) => [-1, 1].forEach((s) => {
      for (let i = 0; i < n; i++) {
        const u = 0.22 + 0.74 * i / (n - 1), x = 200 + s * span * u, by = y - 34 * u * u; // along the branch as it sweeps up
        list.push([x, by]);
      }
    }));
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    out[k] = list;
  }
  return out;
})();
const branchPath = ([y, span], s) => `M200,${y + 6} Q${200 + s * span * 0.55},${y + 4} ${200 + s * span},${y - 34} q${s * 6},-14 ${-s * 4},-16`;
function placeLeaves(list) {
  const seen = { gold: 0, silver: 0, copper: 0 };
  return list.filter((l) => METAL[l.metal]).map((l) => {
    const H = HOOKS[l.metal], i = seen[l.metal]++, [x, y] = H[i % H.length], depth = Math.floor(i / H.length);
    return { ...l, x, y: y + 10 + depth * 15, top: y + depth * 15 };
  });
}
function TreeSvg({ leaves, sel, mine, onPick }) {
  const { t } = useApp();
  return (
    <svg className="leaf-tree" viewBox="0 0 400 500" role="group" aria-label={t(UI("ต้นโพธิ์เงิน-โพธิ์ทองของวัด", "The temple's silver and gold Bodhi tree"))}>
      <defs>{METALS.map((k) => <LeafGrad key={k} id={"tg-" + k} metal={k} />)}
        <linearGradient id="tg-trunk" x1="0" x2="1"><stop offset="0" stopColor="#9c6c18" /><stop offset=".5" stopColor="#f2cf6a" /><stop offset="1" stopColor="#9c6c18" /></linearGradient></defs>
      <path d="M200,22 L206,60 L194,60 Z" fill="url(#tg-trunk)" />
      <rect x="194" y="58" width="12" height="372" rx="5" fill="url(#tg-trunk)" />
      {METALS.map((k) => TIERS[k].map((b, i) => [-1, 1].map((s) => <path key={k + i + s} d={branchPath(b, s)} fill="none" stroke="url(#tg-trunk)" strokeWidth={k === "copper" ? 5 : 4} strokeLinecap="round" />)))}
      <path d="M128,452 Q140,420 200,424 Q260,420 272,452 Z" fill="#e6e1d6" stroke="#b9ae9c" />
      {[-56, -28, 0, 28, 56].map((dx) => <ellipse key={dx} cx={200 + dx} cy="430" rx="16" ry="20" fill="#f4f0e8" stroke="#c9bfae" />)}
      <rect x="96" y="450" width="208" height="16" rx="4" fill="#d8d2c8" /><rect x="76" y="466" width="248" height="18" rx="4" fill="#c9c1b4" />
      {leaves.map((l) => {
        const on = sel === l.id, own = mine.includes(l.id), sc = on ? 0.36 : 0.2;
        return (
          <g key={l.id} className={"tree-leaf" + (on ? " on" : "") + (own ? " mine" : "")} transform={`translate(${l.x},${l.y})`} onClick={() => onPick(l.id)}
            role="button" tabIndex={0} aria-label={(l.name || t(ANON_LEAF)) + " · " + t(METAL[l.metal])} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(l.id); } }}>
            <line x1="0" y1={l.top - l.y} x2="0" y2={-46 * sc} stroke="#8a6a3a" strokeWidth=".6" />
            {on && <circle r="26" fill="#fff4c8" opacity=".7" />}
            <path d={LEAF_PATH} transform={`scale(${sc})`} fill={`url(#tg-${l.metal})`} stroke={own ? "#a5560f" : METAL[l.metal].lo} strokeWidth={own ? 10 : 3} />
          </g>
        );
      })}
    </svg>
  );
}
function TreePage({ focus }) {
  const { t, go } = useApp();
  const { list, state } = useLeaves();
  const [sel, setSel] = useState(focus || null);
  const [q, setQ] = useState("");
  useEffect(() => { if (focus) setSel(focus); }, [focus]);
  const mine = myLeaves();
  const placed = placeLeaves(list);
  const leaf = placed.find((l) => l.id === sel);
  const pending = sel && state === "ok" && !leaf;
  const pick = (id) => { setSel(id); try { history.replaceState(null, "", "#tree/" + id); } catch (e) { quiet(e); } };
  const words = q.trim().toLowerCase();
  const found = words ? placed.filter((l) => [l.name, l.dedication, l.wish].some((s) => s && s.toLowerCase().includes(words))).slice(-40).reverse() : [];
  const count = (k) => placed.filter((l) => l.metal === k).length;
  const [copied, setCopied] = useState(false);
  return (
    <section className="zone tree-page">
      <h1 className="zone-title">🍃 {t(UI("ต้นโพธิ์เงิน-โพธิ์ทอง", "The silver and gold Bodhi tree"))}</h1>
      <p className="lede">{t(UI("ทุกใบคือการร่วมสร้างวัดของใครสักคน บางใบอุทิศส่วนกุศลให้คนที่รัก", "Every leaf is someone's gift to the temple's building; some are dedicated to someone they love."))}</p>
      <div className="tree-wrap">
        <TreeSvg leaves={placed} sel={sel} mine={mine} onPick={pick} />
        <div className="tree-side">
          {state === "loading" && <p className="quiet">{t(UI("กำลังโหลดใบโพธิ์…", "Loading the leaves…"))}</p>}
          {state === "error" && <p className="notice">{t(UI("ตอนนี้โหลดใบโพธิ์ไม่ได้ ลองใหม่ภายหลัง", "The leaves can't be loaded right now. Please try again later."))}</p>}
          {state === "ok" && <p className="tree-count">{METALS.map((k) => <span key={k}><svg viewBox="-50 -64 100 124" width="14" height="17" aria-hidden="true"><defs><LeafGrad id={"tc-" + k} metal={k} /></defs><path d={LEAF_PATH} fill={`url(#tc-${k})`} /></svg> {t(METAL[k])} {count(k)}</span>)}</p>}
          {state === "ok" && !placed.length && <p>{t(UI("ยังไม่มีใบโพธิ์บนต้น ใบแรกอาจเป็นของคุณ", "No leaves on the tree yet. The first could be yours."))}</p>}
          {leaf && <div className="leaf-card">
            <LeafArt metal={leaf.metal} name={leaf.name || t(ANON_LEAF)} dedication={leaf.dedication} wish={leaf.wish} size={150} />
            <div>
              <p className="leaf-name">{leaf.name || t(ANON_LEAF)}</p>
              {leaf.dedication && <p>{t(UI("อุทิศส่วนกุศลแด่ ", "Dedicated to "))}{leaf.dedication}</p>}
              {leaf.wish && <p>“{leaf.wish}”</p>}
              <p className="quiet">{t(METAL[leaf.metal])} · {leaf.hung}</p>
              <div className="row">
                <button type="button" className="chip" onClick={() => { const u = leafLink(leaf.id); (navigator.share ? navigator.share({ title: t(UI("ใบโพธิ์ของฉันที่วัดสัมโพธายะ", "My Bodhi leaf at Sambodhaya")), url: u }) : navigator.clipboard.writeText(u).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })).catch(() => {}); }}>{copied ? "✓ " + t(UI("คัดลอกแล้ว", "Copied")) : "🔗 " + t(UI("แชร์ใบนี้", "Share this leaf"))}</button>
                <a className="chip" href={`world.html#leaf=${leaf.id}`}>🏯 {t(UI("ดูในวัด 3 มิติ", "See it in the 3D temple"))}</a>
              </div>
            </div>
          </div>}
          {pending && <p className="notice">{t(UI("ใบนี้ยังไม่ขึ้นต้น จะแขวนเมื่อผู้ดูแลตรวจยอดโอนแล้ว", "This leaf isn't on the tree yet. It goes up once the caretakers have checked the transfer."))}</p>}
          <label className="fb-field" htmlFor="leaf-q">{t(UI("หาใบโพธิ์ (ชื่อหรือคำอุทิศ)", "Find a leaf (a name or a dedication)"))}<input id="leaf-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {words && <ul className="leaf-found">{found.length ? found.map((l) => <li key={l.id}><button type="button" className="link" onClick={() => pick(l.id)}>{l.name || t(ANON_LEAF)}{l.dedication ? ` → ${l.dedication}` : ""}</button></li>) : <li className="quiet">{t(UI("ไม่พบ", "Nothing found"))}</li>}</ul>}
          <div className="row"><button type="button" className="btn" onClick={() => go("support")}>🍃 {t(UI("ร่วมแขวนใบโพธิ์", "Hang a leaf"))}</button></div>
          <p className="quiet">{t(UI(`ใบโพธิ์นากตั้งแต่ ${SUPPORT.leaves.copper} บาท ใบเงินตั้งแต่ ${SUPPORT.leaves.silver} บาท ใบทองตั้งแต่ ${SUPPORT.leaves.gold} บาท ไม่แสดงจำนวนเงินบนใบ`, `Pink gold (nak) leaves from ${SUPPORT.leaves.copper} baht, silver from ${SUPPORT.leaves.silver}, gold from ${SUPPORT.leaves.gold}. The amount is never shown on a leaf.`))}</p>
        </div>
      </div>
    </section>
  );
}

/* ---------- app shell & router ---------- */
// If a page breaks (for example a bad content shape from the CMS), show a calm page with a way back instead of a blank screen.
// Keyed by the route in App, so going to another page clears it.
class ErrorBoundary extends React.Component {
  static contextType = Ctx;
  constructor(p) { super(p); this.state = { broken: false }; }
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(error, info) { console.error("Sambodhaya: a page could not be shown", error, info && info.componentStack); }
  render() {
    if (!this.state.broken) return this.props.children;
    const c = this.context || {}, t = c.t || ((x) => (typeof x === "string" ? x : x.th));
    const to = (v) => (c.go ? c.go(v) : (location.hash = v));
    return (
      <section className="zone rest" role="alert">
        <h1 className="zone-title"><span aria-hidden="true">🌿</span> {t(UI("หน้านี้ยังเปิดไม่ได้", "This page can't open right now"))}</h1>
        <p className="rest-line">{t(UI("ไม่เป็นไร พักตรงนี้ก่อนได้", "That's all right. You can rest here first."))}</p>
        <p className="quiet center">{t(UI("มีบางอย่างในหน้านี้ผิดพลาด ไม่ใช่ความผิดของคุณ ลองกลับไปที่พื้นที่พักสงบหรือประตูวัด แล้วค่อยลองใหม่", "Something on this page went wrong. It isn't your fault. Go back to the quiet rest area or the temple gate, and try again later."))}</p>
        <div className="row center">
          <button className="btn" onClick={() => to("rest")}>🌿 {t(UI("ไปพื้นที่พักสงบ", "Go to the rest area"))}</button>
          <button className="chip" onClick={() => to("gate")}>↩️ {t(UI("กลับประตูวัด", "Back to the temple gate"))}</button>
        </div>
      </section>
    );
  }
}
const VIEWS = ["gate", "yard", "learn", "unit", "library", "media", "access", "rest", "care", "exit", "garden", "journey", "support", "feedback", "tree", "privacy", "parents"];
function parseHash() {
  const h = (location.hash || "").replace("#", "");
  const tr = h.match(/^tree\/([a-z0-9]{8,16})$/); if (tr) return { view: "tree", arg: tr[1] };
  const m = h.match(/^u0([1-8])$/); if (m) return { view: "unit", arg: +m[1] - 1 };
  if (h === "wheel") return { view: "media", arg: "wheel" };
  return { view: VIEWS.includes(h) ? h : "gate", arg: null };
}
function App() {
  const [route, setRoute] = useState(parseHash);
  const [settings, setSettings] = useState(() => ({ lang: "th", size: "m", contrast: false, calmMotion: false, textOnly: false, mute: false, guide: true, ...store.get("settings", {}) }));
  const [remember, setRememberState] = useState(() => store.get("remember", false));
  const [trail, setTrail] = useState(() => (store.get("remember", false) ? store.get("trail", []) : []));
  const [seed, setSeed] = useState(null);
  const main = useRef(null);
  useEffect(() => { const f = () => setRoute(parseHash()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  useEffect(() => { store.set("settings", settings); const r = document.documentElement; r.lang = settings.lang; r.dataset.size = settings.size; r.dataset.contrast = settings.contrast ? "on" : "off"; r.dataset.motion = settings.calmMotion ? "calm" : "normal"; if (settings.mute) hush(); }, [settings]);
  useEffect(() => { if (remember) store.set("trail", trail); }, [trail, remember]);
  useEffect(() => { if (main.current) { main.current.focus({ preventScroll: true }); window.scrollTo(0, 0); } }, [route.view, route.arg]);
  useEffect(() => { track("s_" + route.view); }, [route.view]);
  useEffect(() => { document.documentElement.dataset.area = ADULT_VIEWS.includes(route.view) ? "adult" : "child"; }, [route.view]);
  const go = (view, arg = null) => { hush(); location.hash = view === "unit" ? "u0" + (arg + 1) : view === "media" && arg === "wheel" ? "wheel" : view; };
  const setRemember = (v) => { setRememberState(v); store.set("remember", v); if (!v) { store.del("trail"); } else store.set("trail", trail); };
  const addTrail = (u) => setTrail((tr) => (tr.length && tr[tr.length - 1].u === u ? tr : [...tr.filter((f) => f.u !== u), { u, code: UNITS[u].code }]));
  const forgetOpened = () => { setTrail([]); setSeed(null); store.del("trail"); }; // (the seed is a question from an opened story)
  const lang = settings.lang;
  const t = (x) => (x == null ? "" : typeof x === "string" ? x : x[lang] ?? x.th);
  const ctx = { view: route.view, go, t, lang, settings, setSettings, remember, setRemember, trail, addTrail, forgetOpened, seed, setSeed };
  const V = route.view;
  const ADULT = ADULT_VIEWS.includes(V);
  return (
    <Ctx.Provider value={ctx}>
      <a className="skip" href="#main">{t(UI("ข้ามไปที่เนื้อหา", "Skip to content"))}</a>
      {ADULT && <AdultBar />}
      {V !== "gate" && !ADULT && (
        <header className="top">
          <button className="brand" onClick={() => go("yard")} aria-label={t(UI("ลานกลาง", "Courtyard"))}>
            <span className="brand-mark" aria-hidden="true">☸</span><span>วัดสัมโพธายะ</span>
          </button>
          <Wayfinding />
        </header>
      )}
      {!ADULT && <Prototype />}
      <main id="main" ref={main} tabIndex={-1}>
        <ErrorBoundary key={V + ":" + route.arg}>
          {V === "gate" && <Gate />}
          {V === "yard" && <Yard />}
          {V === "learn" && <Learn />}
          {V === "unit" && <Unit key={route.arg} k={route.arg} />}
          {V === "library" && <Library />}
          {V === "media" && <Media focus={route.arg} />}
          {V === "access" && <Access />}
          {V === "rest" && <Rest />}
          {V === "care" && <Care />}
          {V === "exit" && <Exit />}
          {V === "garden" && <Garden />}
          {V === "journey" && <Journey />}
          {V === "support" && <Support />}
          {V === "tree" && <TreePage focus={route.arg} />}
          {V === "feedback" && <FeedbackPage />}
          {V === "privacy" && <Privacy />}
          {V === "parents" && <Parents />}
        </ErrorBoundary>
      </main>
      {!ADULT && <FeedbackWidget />}
      {ADULT
        ? <footer className="foot"><Prototype /></footer>
        : <footer className="foot">{V === "gate" ? <Wayfinding /> : <p className="rights">{t(UI("ที่นี่คุณ ถามได้ • ไม่เชื่อได้ • ตรวจได้ • ข้ามได้ • พักได้ • ออกได้", "Here you may ask • disagree • check • skip • rest • leave"))}</p>}<a className="adult-link" href="#parents">{t(UI("สำหรับผู้ปกครองและครู", "For parents & teachers"))}</a></footer>}
    </Ctx.Provider>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
