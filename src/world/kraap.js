import { tx } from "./settings.js";
import { smooth } from "./math.js";
import { esc } from "./ui.js";

// Sitting: cross-legged, for meditation and for listening to a teacher.
// He lowers himself into a cross-legged sit (ขัดสมาธิ) with his hands resting in his lap, palms up, the
// right hand on the left. Near a cushion in a hall he sits on it, facing the front (the altar and the
// teachers' platform); before a Buddha image he faces the image. The temple dog comes and sits beside
// him. Walking (or the button again) stands him up; a wai while sitting is fine.
export function createKraap($w) {
  const { cushionSpots, groundAt, scene } = $w;
  function startSit() {
    if ($w.sit.on || $w.player.y > groundAt($w.player.x, $w.player.z) + 0.05) return;
    let best = null, bd = 1.6;
    for (const c of cushionSpots) { const d = Math.hypot(c.x - $w.player.x, c.z - $w.player.z); if (d < bd && !$w.seatTaken(c)) { bd = d; best = c; } }
    $w.sit.spot = best; $w.sit.on = true; $w.sit.rise = 0;
    if (best) $w.sit.faceYaw = best.yaw;
    else { const here = $w.waiLevelHere(); $w.sit.faceYaw = here.face ? Math.atan2(here.face.x - $w.player.x, here.face.z - $w.player.z) : null; }
    if ($w.player.mixer && $w.player.clips.sit) $w.playClip($w.phabphiap() ? "idle" : "sit", 1.2);
  }
  function standUp() {
    if (!$w.sit.on) return;
    $w.sit.on = false; $w.sit.rise = 1.1; $w.sit.faceYaw = null;
    if ($w.player.mixer) $w.playClip("idle", 1.0);
  }
  const toggleSit = () => ($w.sit.on ? standUp() : startSit());

  // ---- the kraap (กราบ): paying tribute to the Buddha, three times ----
  // The five-point prostration (เบญจางคประดิษฐ์), made in front of a Buddha image: he kneels sitting back on
  // his heels with his hands in a wai at the chest, raises them to the high wai, then three times lowers his
  // hands flat onto the floor, a hand's width apart, and bows until his forehead touches the floor between
  // them, coming back up into the high wai each time. Then he lowers his hands and stands. No animation for
  // this exists, so it is posed on his skeleton: the knee, hip and forehead heights come from his measured
  // body, and the bow is solved so the forehead really reaches the floor.
  // keyframes: [time, kneel, chest wai, high wai, palms on the floor, bow]
  const KRAAP_KEYS = (() => {
    const k = [[0, 0, 0, 0, 0, 0], [0.6, 0, 0, 0, 0, 0], [2.0, 1, 1, 0, 0, 0], [2.7, 1, 0, 1, 0, 0], [3.0, 1, 0, 1, 0, 0]];
    let t = 3.0;
    for (let i = 0; i < 3; i++) {
      t += 1.0; k.push([t, 1, 0, 0, 1, 1]);   // down: palms flat, forehead to the floor
      t += 0.6; k.push([t, 1, 0, 0, 1, 1]);   // rest there
      t += 1.0; k.push([t, 1, 0, 1, 0, 0]);   // up again into the high wai
      t += 0.6; k.push([t, 1, 0, 1, 0, 0]);
    }
    t += 0.7; k.push([t, 1, 1, 0, 0, 0]);     // hands down to the chest
    t += 1.5; k.push([t, 0, 0, 0, 0, 0]);     // stand
    return k;
  })();
  const KRAAP_DUR = KRAAP_KEYS[KRAAP_KEYS.length - 1][0];
  function kraapState(t) {
    const K = $w.kraap.keys || KRAAP_KEYS; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], u = smooth(a[0], b[0], t);
    const v = (j) => (a[j] || 0) + ((b[j] || 0) - (a[j] || 0)) * u;
    return { kneel: v(1), chest: v(2), high: v(3), floor: v(4), bow: v(5), tray: v(6), lift: v(7), place: v(8), back: v(9), reach: v(10) };
  }

  // ---- Kathina (ทอดกฐิน): offering the robe to the Sangha ----
  // In the Learning Hall, the temple's main hall, the boy brings the Kathina robe on a gold tray to the senior monk, who receives it
  // for the community of monks. He kneels close to the platform holding the tray, raises it to his forehead,
  // sets it on the edge of the platform before the monk (who leans in and draws it to himself), brings his hands
  // to a wai at the chest and moves back on his knees. Then he pays respect to the monk exactly as to the Buddha:
  // the high wai and three bows, forehead and palms to the floor (the kraap above). No chant text is shown.
  // keyframes as the kraap's, plus: [.., holding the tray, raised to the forehead, set on the platform, moved back]
  const KATHIN_NEAR = 0.6, KATHIN_RELEASE = 4.65, KATHIN_BACK = 4.7; // kneel this far from the platform edge to reach it
  const BLESS_DUR = 11.5;
  const BW = 6 / BLESS_DUR; // the gestures' own pace (each dip, flick, reach) in parts of the blessing: they were made for a 6-second one
  const KATHIN_KEYS = (() => {
    const k = [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [2.2, 1, 0, 0, 0, 0, 1, 0, 0, 0],            // kneeling with the tray in both hands
      [3.0, 1, 0, 0, 0, 0, 1, 1, 0, 0], [3.5, 1, 0, 0, 0, 0, 1, 1, 0, 0],   // raised to the forehead
      [4.5, 1, 0, 0, 0, 0, 1, 0, 1, 0], [4.8, 1, 0, 0, 0, 0, 1, 0, 1, 0],   // set on the platform before the monk
      [5.5, 1, 1, 0, 0, 0, 0, 0, 0, 0],            // hands to a wai at the chest
      [6.7, 1, 1, 0, 0, 0, 0, 0, 0, 1],            // back on his knees, room to bow
    ];
    // then the kraap from its kneeling chest wai: the high wai, three bows; then, still kneeling with the wai at the
    // chest and the head a little bowed, the monk's blessing with holy water; then up
    const tail = KRAAP_KEYS.filter((q) => q[0] > 2.0).map((q) => [q[0] + KATHIN_BACK, ...q.slice(1), 0, 0, 0, 1]);
    const stand = tail.pop(), b0 = tail[tail.length - 1][0];
    tail.forEach((q) => k.push(q));
    $w.KATHIN_BLESS = [b0 + 0.6, b0 + 0.6 + BLESS_DUR];
    k.push([b0 + 0.6, 1, 1, 0, 0, 0.14, 0, 0, 0, 1], [b0 + 0.6 + BLESS_DUR, 1, 1, 0, 0, 0.14, 0, 0, 0, 1], [b0 + 1.4 + BLESS_DUR, 1, 1, 0, 0, 0, 0, 0, 0, 1]);
    k.push([b0 + 1.4 + BLESS_DUR + (stand[0] - b0), ...stand.slice(1)]);
    return k;
  })();
  function kathinSpots(h) { // where he kneels to offer, and where he bows (as far from the platform as before the Buddha)
    const s = h.senior, [nx, nz] = h.toWorld(s.lx, s.edge + KATHIN_NEAR), [fx, fz] = h.toWorld(s.lx, s.edge + 1.75);
    return { near: { x: nx, z: nz }, far: { x: fx, z: fz } };
  }
  function startKathin(h) {
    if ($w.busyElsewhere()) return; // (the other child is in a ceremony)
    if ($w.kraap.t >= 0 || $w.alms.t >= 0 || !h || !h.senior) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    const sp = kathinSpots(h), s = h.senior;
    const [mx, mz] = h.toWorld(s.lx, s.lz);
    if (h.kathinTray && h.kathinTray.parent) h.kathinTray.parent.remove(h.kathinTray); // one robe at a time before the monk
    const tray = $w.kathinTray(); tray.visible = false; scene.add(tray); h.kathinTray = tray;
    $w.kraap.merit = null; $w.kraap.kathin = { h, near: sp.near, far: sp.far, tray, released: false, monk: s };
    $w.kraap.spot = sp.near; $w.kraap.faceYaw = Math.atan2(mx - sp.near.x, mz - sp.near.z);
    $w.kraap.floorY = groundAt(sp.near.x, sp.near.z);
    $w.kraap.keys = KATHIN_KEYS; $w.kraap.dur = KATHIN_KEYS[KATHIN_KEYS.length - 1][0];
    $w.kraap.t = 0;
    if ($w.player.mixer) $w.playClip("idle", 0.4);
    if ($w.phabphiap()) $w.hint("women");
    $w.joinKraap();
  }
  const TRAY_GRIP = 0.21, TRAY_HALF = 0.27; // where his hands hold the tray: height above its foot, half its width
  // after he lets go: the senior monk leans in and draws the tray to himself
  function kathinStep() {
    const k = $w.kraap.kathin; if (!k) return;
    const s = k.monk, t = $w.kraap.t;
    if (!k.released && t >= KATHIN_RELEASE) { k.released = true; $w.questEvent("kathinOffer"); k.h.g.attach(k.tray); k.from = k.tray.position.clone(); }
    if (k.released) { // it stays where he set it, before the monk's cushion; the monk leans in and touches it to receive it
      k.tray.rotation.set(0, 0, 0);
      s.lean.rotation.x = 0.08 * smooth(KATHIN_RELEASE, KATHIN_RELEASE + 0.7, t) * (1 - smooth(KATHIN_RELEASE + 1.6, KATHIN_RELEASE + 2.4, t));
    }
    $w.blessStep(s, t);
  }
  // The blessing (ประพรมน้ำมนต์): the monk takes the whisk from the bowl, and three times dips it and flicks holy water
  // over the one kneeling before him; then lays it back across the bowl. (The seated monks are single models, so he
  // leans in and the whisk moves from his hand; the drops fly to the child.)
  const BLESS_FLICKS = [0.3, 0.55, 0.8], BLESS_DIPS = [0.17, 0.43, 0.68];
  // The monks' blessing: the Abhivādana verse (Dhammapada 109), the closing verse of the anumodana, recited after the
  // Kathina and after alms are given, with its meaning shown beneath while it plays.
  const BLESSING_TEXT = () => tx(
    ["อะภิวาทะนะสีลิสสะ นิจจัง วุฑฒาปะจายิโน จัตตาโร ธัมมา วัฑฒันติ อายุ วัณโณ สุขัง พะลัง", "ผู้ที่กราบไหว้และอ่อนน้อมต่อผู้ใหญ่อยู่เป็นนิตย์ ธรรมสี่ประการย่อมเจริญแก่เขา คือ อายุ วรรณะ สุขะ พละ"],
    ["Abhivādanasīlissa niccaṃ vuḍḍhāpacāyino, cattāro dhammā vaḍḍhanti: āyu vaṇṇo sukhaṃ balaṃ", "For one who always honours and respects the elders, four things grow: long life, beauty, happiness and strength."]);
  let subtitleOff = 0;
  // (the words are shown whether or not the sound is on; the voice is heard only with it on)
  function recite(url, at, inside, text = null, length = 11) {
    $w.sound.blessing(url, at.x, at.y, at.z, inside).then((secs) => {
      const el = document.getElementById("subtitle"); if (!el) return;
      if (text) el.innerHTML = `<span>${esc(text)}</span>`;
      else { const [pali, meaning] = BLESSING_TEXT(); el.innerHTML = `<span class="pali">${pali}</span><span>${meaning}</span>`; }
      el.hidden = false;
      clearTimeout(subtitleOff); subtitleOff = setTimeout(() => { el.hidden = true; }, ((secs || length) + 0.8) * 1000);
    });
  }

  return { startSit, standUp, toggleSit, KRAAP_KEYS, KRAAP_DUR, kraapState, KATHIN_RELEASE, BW, kathinSpots, startKathin, TRAY_GRIP, TRAY_HALF, kathinStep, BLESS_FLICKS, BLESS_DIPS, recite };
}
