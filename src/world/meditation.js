import { assetUrl } from "./assets.js";
import * as THREE from "three";
import { L, tx } from "./settings.js";
import { $, esc } from "./ui.js";

// The meditation corner.
// Sitting on a cushion in a hall, or anywhere in the Practice Garden, the child may follow a short guided sitting:
// about one minute or three. A calm voice (Mark) says a few lines with long quiet between them, a small bowl is rung
// at the start and the end, the world outside grows quieter and the light a little warmer. The breath is never held
// or counted: only known, as it is. Standing up (or walking) ends it at any time; there is nothing to score.
export function createMeditation($w) {
  const { PLACES, fromPlayerXZ, insideHall, recite, sound, stamp } = $w;
  const MEDI_TEXT = [
    ["ลองนั่งให้สบาย หลังตรง แต่ไม่ต้องเกร็งนะ", "Sit comfortably, back straight, but not stiff."],
    ["ค่อย ๆ หลับตา หรือมองต่ำลงก็ได้", "Gently close your eyes, or just look down."],
    ["ไม่ต้องบังคับลมหายใจ ปล่อยให้หายใจไปตามธรรมชาติ", "You don't need to control your breath. Let it come and go by itself."],
    ["หายใจเข้า… รู้ว่าหายใจเข้า หายใจออก… รู้ว่าหายใจออก", "Breathing in… know you are breathing in. Breathing out… know you are breathing out."],
    ["รู้สึกถึงลมที่ปลายจมูก เย็นเมื่อเข้า อุ่นเมื่อออก", "Feel the air at the tip of your nose: cool coming in, warm going out."],
    ["ถ้าใจลอยไป ไม่เป็นไรเลย แค่กลับมารู้ลมหายใจใหม่", "If your mind wanders, that's fine. Just come back to the breath."],
    ["ใจที่สงบ เหมือนน้ำที่นิ่ง", "A calm mind is like still water."],
    ["ค่อย ๆ ลืมตาขึ้นช้า ๆ ขอบคุณที่นั่งด้วยกันนะ", "Slowly open your eyes. Thank you for sitting together."],
  ];
  const MEDI_DUR = { th: [3.96, 3.24, 3.54, 5.07, 3.75, 4.52, 2.5, 3.8], en: [3.24, 3.0, 3.41, 6.9, 3.75, 3.75, 1.96, 3.58] }; // audio/medi-<n>-<th|en>.mp3
  // [what, quiet after it (s)]: "bell", or a line's number
  const MEDI_PLAN = {
    1: [["bell", 2.5], [1, 3], [2, 4], [3, 4], [4, 20], [6, 15], [8, 1.5], ["bell", 4]],
    3: [["bell", 2.5], [1, 4], [2, 6], [3, 6], [4, 30], [5, 25], [4, 30], [6, 25], [7, 20], [8, 1.5], ["bell", 4]],
  };
  const medi = { on: false, plan: null, i: 0, next: 0, t: 0 };
  const mediPlace = () => { const g = PLACES.find((p) => p.id === "garden"); return insideHall($w.player.x, $w.player.z) || (g && fromPlayerXZ(g.pos[0], g.pos[1]) < g.r); };
  const mediReady = () => $w.sit.on && $w.sit.w > 0.9 && $w.kraap.t < 0 && !$w.fold.on && mediPlace();
  function startMedi(min) {
    if (!mediReady() || medi.on) return;
    Object.assign(medi, { on: true, kid: $w.kid, plan: MEDI_PLAN[min], i: 0, next: 0, t: 0 });
    sound.duck(true); $("medi-glow").classList.add("on"); renderMedi();
  }
  function stopMedi() {
    if (!medi.on) return;
    medi.on = false; sound.duck(false); $("medi-glow").classList.remove("on");
    const el = $("subtitle"); if (el) el.hidden = true;
    renderMedi();
  }
  function mediStep(dt) {
    const show = mediReady() || medi.on; if (show !== !$("medi").hidden) { $("medi").hidden = !show; renderMedi(); }
    if (!medi.on) return;
    if (!$w.sit.on) { stopMedi(); return; } // he stood up
    medi.t += dt;
    while (medi.on && medi.t >= medi.next) {
      const step = medi.plan[medi.i]; if (!step) { stopMedi(); stamp("medi"); return; }
      const [what, quiet] = step; let len = 0.5;
      if (what === "bell") sound.chime();
      else { len = MEDI_DUR[L][what - 1]; recite(assetUrl(`audio/medi-${what}-${L}.mp3`), new THREE.Vector3($w.player.x, $w.player.y + 1.4, $w.player.z), true, tx(...MEDI_TEXT[what - 1]), len); }
      medi.next = medi.t + len + quiet; medi.i++;
    }
  }
  function renderMedi() {
    $("medi").innerHTML = medi.on
      ? `🧘 <span>${esc(tx("กำลังนั่งสมาธิ…", "Sitting in meditation…"))}</span> <button class="chip" id="medi-stop">${esc(tx("หยุด", "Stop"))}</button>`
      : `🧘 <span>${esc(tx("ฝึกนั่งสมาธิ", "Practise sitting"))}</span> <button class="chip" data-medi="1">${esc(tx("1 นาที", "1 min"))}</button> <button class="chip" data-medi="3">${esc(tx("3 นาที", "3 min"))}</button>`;
  }

  return { medi, startMedi, stopMedi, mediStep };
}
