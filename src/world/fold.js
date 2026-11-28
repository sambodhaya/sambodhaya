import * as THREE from "three";
import { tx } from "./settings.js";
import { $, esc } from "./ui.js";

// Folding a lotus (พับกลีบบัว).
// In the Universal Hall a mat lies on the floor, with a brass tray of lotus buds. Sitting there, the child folds a bud
// for the altar the Thai way (as a former monk in Thailand described it): each petal of the two outer rows is folded
// in half lengthwise and its tip tucked in, the outer row first; the bud in the middle stays closed. The folded lotus
// then goes with the next offering of incense, candles and a lotus: into the vase, kneeling, and three bows.
export function createFold($w) {
  const { MAT, S, add, lotusMat, putBroomBack, putCanBack, salas, scene, standUp, stemMat } = $w;
  const FOLD_PETALS = 8; // two rows of four
  const FOLD_PLACE = { id: "fold", icon: "🪷", th: "พับกลีบบัว", en: "Fold a lotus", sub: ["นั่งพับดอกบัวไว้ถวายพระ", "Sit and fold a lotus for the altar"] };
  const petalMat = S(0xf2a3b8, { roughness: 0.7 }), petalInnerMat = S(0xf8c6d4, { roughness: 0.75 });
  // a lotus with its first `folded` petals folded: unfolded petals hug the bud; folded ones, narrower and paler (their
  // inside shows), open outward with their tips tucked
  function foldedLotus(folded) {
    const g = new THREE.Group();
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 5), stemMat, 0, -0.17, 0, g, false);
    const bud = add(new THREE.SphereGeometry(0.05, 10, 8), lotusMat, 0, 0.06, 0, g, false); bud.scale.y = 1.7;
    for (let i = 0; i < FOLD_PETALS; i++) {
      const outer = i < 4, done = i < folded;
      const piv = new THREE.Group(); piv.rotation.y = (i % 4) * Math.PI / 2 + (outer ? Math.PI / 4 : 0); piv.position.y = -0.015; g.add(piv);
      const tilt = new THREE.Group(); tilt.rotation.x = done ? (outer ? 1.2 : 0.8) : (outer ? 0.3 : 0.16); piv.add(tilt);
      const m = add(new THREE.SphereGeometry(0.05, 8, 6), done ? petalInnerMat : petalMat, 0, done ? 0.068 : 0.075, outer ? 0.04 : 0.03, tilt, false);
      m.scale.set(done ? 0.45 : 0.8, done ? 1.4 : 1.55, done ? 0.28 : 0.32);
    }
    return g;
  }
  {
    const h = salas.access, lx = 4.4, lz = 1.6, [x, z] = h.toWorld(lx, lz);
    $w.fold.spot = { x, z, top: 0.03, yaw: h.g.rotation.y + Math.PI }; // facing the shrine, as the cushions do
    add(new THREE.BoxGeometry(1.2, 0.02, 1.5), S(0xc9a66b, { roughness: 1 }), lx, h.FY + 0.045, lz - 0.25, h.g); // a woven mat (เสื่อ)
    const tray = add(new THREE.CylinderGeometry(0.24, 0.2, 0.04, 20), MAT.gold, lx, h.FY + 0.075, lz - 0.7, h.g);
    [[-0.08, 0.6], [0.06, -0.4], [0.1, 1.9], [-0.05, 2.8]].forEach(([dz, a], i) => { // buds lying on the tray
      const b = add(new THREE.SphereGeometry(0.045, 10, 8), lotusMat, (i - 1.5) * 0.09, 0.06, dz, tray, false); b.scale.set(1, 1, 1.7); b.rotation.y = a * 0.2;
    });
  }
  function foldHere() { return $w.fold.spot && !$w.fold.on && !$w.heldElsewhere("fold") && $w.fromPlayer($w.fold.spot) < 1.3; }
  function startFold() {
    if ($w.fold.on || $w.kraap.t >= 0 || $w.alms.t >= 0 || $w.merit.t >= 0) return;
    putBroomBack(); putCanBack(); $w.wai.t = -1;
    $w.sit.spot = $w.fold.spot; $w.sit.on = true; $w.sit.rise = 0; $w.sit.faceYaw = $w.fold.spot.yaw;
    if ($w.player.mixer && $w.player.clips.sit) $w.playClip($w.phabphiap() ? "idle" : "sit", 1.2);
    $w.fold.on = true; $w.fold.done = 0; $w.fold.order = []; $w.fold.lotus = foldedLotus(0); scene.add($w.fold.lotus);
    renderFold();
  }
  function endFold() {
    $w.fold.on = false; if ($w.fold.lotus) { scene.remove($w.fold.lotus); $w.fold.lotus = null; }
    $("fold").hidden = true;
  }
  function foldPetal(i) {
    if (!$w.fold.on || $w.fold.order.includes(i) || Math.floor(i / 4) !== ($w.fold.done < 4 ? 0 : 1)) return; // the outer row first, any order within a row
    $w.fold.order.push(i); $w.fold.done++;
    scene.remove($w.fold.lotus); $w.fold.lotus = foldedLotus($w.fold.done); scene.add($w.fold.lotus);
    if ($w.fold.done === FOLD_PETALS) { $w.fold.ready = true; $w.stamp("fold"); }
    renderFold();
  }
  // the panel: the lotus seen from the front, each petal a button; folded ones narrower, paler, the tip tucked in
  function renderFold() {
    const el = $("fold"); el.hidden = false;
    const order = $w.fold.order, isDone = (i) => order.includes(i), row = $w.fold.done < 4 ? 0 : 1;
    const petal = (i, ang, L, w) => {
      const d = `M0,0 C${w},${-L * 0.25} ${w * 0.9},${-L * 0.7} 0,${-L} C${-w * 0.9},${-L * 0.7} ${-w},${-L * 0.25} 0,0 Z`, done = isDone(i), live = !done && Math.floor(i / 4) === row && $w.fold.done < FOLD_PETALS;
      return `<g transform="translate(120 206) rotate(${ang})"><g class="petal${done ? " folded" : ""}${live ? " live" : ""}" style="--open:${ang < 0 ? -14 : 14}deg" ${live ? `data-petal="${i}" role="button" tabindex="0" aria-label="${esc(tx("พับกลีบนี้", "Fold this petal"))}"` : ""}><path d="${d}"/><line x1="0" y1="-4" x2="0" y2="${-L + 6}"/><circle cx="0" cy="${-L + 4}" r="5"/></g></g>`;
    };
    const inner = [-40, -15, 15, 40].map((a, k) => petal(4 + k, a, 140, 24)).join(""), outer = [-62, -36, 36, 62].map((a, k) => petal(k, a, 118, 30)).join("");
    const bud = `<path class="bud" d="M120,206 C146,170 140,96 120,52 C100,96 94,170 120,206 Z"/>`;
    const msg = $w.fold.done === FOLD_PETALS
      ? tx("🪷 พับเสร็จแล้ว! นำไปถวายที่โต๊ะบูชาหน้าพระในศาลานี้ คุกเข่า จุดเทียน จุดธูป ใส่ดอกบัวในแจกัน แล้วกราบ", "🪷 Done! Take it to the incense table before the Buddha in this hall: kneel, light the candles and incense, put the lotus in the vase, and bow.")
      : row === 0 ? tx("แตะกลีบชั้นนอกทีละกลีบ: พับครึ่งตามยาว แล้วสอดปลายกลีบเข้าไป", "Tap each petal of the outer row: fold it in half lengthwise and tuck the tip in.")
      : tx("ต่อด้วยกลีบชั้นที่สอง ดอกตูมตรงกลางปล่อยไว้นะ", "Now the second row. The bud in the middle stays closed.");
    el.innerHTML = `<svg viewBox="0 0 240 216" aria-hidden="false" role="group" aria-label="${esc(tx("ดอกบัว", "The lotus"))}">${inner}${bud}${outer}</svg>
      <p>${esc(msg)} <span class="quiet">${$w.fold.done}/${FOLD_PETALS}</span></p>
      <div class="row"><button class="chip" id="fold-stop">${esc($w.fold.done === FOLD_PETALS ? tx("ลุกขึ้น", "Stand up") : tx("หยุด", "Stop"))}</button></div>`;
  }
  function foldStep() {
    if ($w.fold.on && !$w.sit.on) endFold(); // he stood up
    if ($w.fold.on && $w.fold.lotus && !$w.player.mixer) { $w.fold.lotus.position.set($w.player.x + Math.sin($w.player.yaw) * 0.4, $w.player.y + 0.35, $w.player.z + Math.cos($w.player.yaw) * 0.4); }
  }
  // in his hands, resting in his lap
  function placeFoldLotus(B) {
    if (!$w.fold.on || !$w.fold.lotus || !B.Hips || !B.LeftLeg) return;
    const fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw));
    $w.fold.lotus.position.copy($w.lapCentre(B)).addScaledVector(fwd, 0.08).add(new THREE.Vector3(0, 0.12, 0));
    $w.fold.lotus.rotation.set(0, $w.player.yaw, 0); $w.fold.lotus.rotateX(-0.35); // tipped a little toward him
  }
  $("fold").addEventListener("click", (e) => {
    const p = e.target.closest("[data-petal]"); if (p) { foldPetal(+p.dataset.petal); return; }
    if (e.target.closest("#fold-stop")) standUp();
  });
  $("fold").addEventListener("keydown", (e) => { const p = e.target.closest("[data-petal]"); if (p && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); foldPetal(+p.dataset.petal); } });

  return { FOLD_PETALS, FOLD_PLACE, foldedLotus, foldHere, startFold, foldPetal, foldStep, placeFoldLotus };
}
