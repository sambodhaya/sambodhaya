import { assetUrl } from "./assets.js";
import * as THREE from "three";
import { read, write, settings, L, tx } from "./settings.js";
import { smooth, basisQuat } from "./math.js";
import { openDialog } from "./ui.js";

// The teachers speak.
// A child greets a seated monk kneeling with a wai (always, before a seated monk). He looks up at the child and says a
// few words: a different line each time, in turn (the lines checked by a former monk in Thailand). The child bows the
// head a little and stands. Recorded voices, heard from where he sits; his words shown beneath.
export function createTeachers($w) {
  const { BLESS_DIPS, BLESS_FLICKS, BW, HIGH, KATHIN_RELEASE, armTo, curlSeated, groundAt, handShape, joinKraap, playClip, questEvent, recite, salas, scene, sound, stamp, teacherEat, teacherEatAfter, turnBone, waiBegin, waiLevelHere, waiMark } = $w;
  const TEACHER_TALK = {
    "monk-elder": { file: "senior", lines: [
      ["เจริญพร หนูมาวัดวันนี้ ดีแล้วนะ", "Blessings to you. It is good that you came to the temple today."],
      ["ใจที่สงบ เหมือนน้ำที่นิ่ง มองเห็นทุกอย่างได้ชัด", "A calm mind is like still water: in it you can see everything clearly."],
      ["คิดดี พูดดี ทำดี แล้วความสุขจะตามไปเหมือนเงาตามตัว", "Think good thoughts, speak kindly, do good, and happiness follows you like your shadow."],
      ["ก่อนนอนคืนนี้ ลองนึกถึงความดีที่ทำวันนี้สักหนึ่งอย่างนะ", "Before you sleep tonight, remember one good thing you did today."]] },
    "monk": { file: "middle", lines: [
      ["เจริญพร วันนี้ช่วยงานพ่อแม่แล้วหรือยัง", "Blessings. Have you helped your parents today?"],
      ["เวลาโกรธ ลองหายใจเข้าช้า ๆ สามครั้งก่อนพูดนะ", "When you feel angry, breathe in slowly three times before you speak."],
      ["การให้ไม่จำเป็นต้องเป็นสิ่งของ รอยยิ้มและคำพูดดี ๆ ก็เป็นการให้", "Giving doesn't have to be things: a smile and kind words are gifts too."],
      ["ศีลข้อแรก คือไม่ทำร้ายสิ่งมีชีวิต แม้แต่มดตัวเล็ก ๆ", "The first precept is not to harm living beings, not even a tiny ant."]] },
    "monk-young": { file: "junior", lines: [
      ["เจริญพร ชอบอ่านหนังสือไหม ห้องสมุดของวัดมีนิทานชาดกเยอะเลย", "Blessings. Do you like reading? The temple library has many Jataka tales."],
      ["ความเพียรเหมือนน้ำหยดลงหิน ทีละนิด แต่ไม่หยุด", "Effort is like water dripping on stone: a little at a time, but it never stops."],
      ["พระพุทธเจ้าสอนให้คบเพื่อนดี เพราะเพื่อนดีพาเราไปในทางที่ดี", "The Buddha taught us to keep good friends, because good friends lead us on a good path."],
      ["ลองนั่งสมาธิดูไหม แค่รู้ว่าหายใจเข้า และหายใจออก", "Would you like to try meditation? Just know: breathing in, breathing out."]] },
  };
  // each recording's length in seconds (audio/talk-<file>-<n>-<th|en>.mp3)
  const TALK_DUR = {
    senior: { th: [4.31, 5.78, 6.29, 4.88], en: [4.58, 4.88, 7.53, 4.04] }, // Alistair
    middle: { th: [3.05, 3.86, 5.09, 4.88], en: [2.97, 3.91, 4.42, 4.75] }, // Harrison
    junior: { th: [5.52, 4.29, 5.74, 5.71], en: [6.61, 5.82, 5.26, 7.66] }, // Brooks
  };
  const GREET_BACK = 1.3; // where the child kneels: this far before the platform
  function greetSpot(h, s) { const [x, z] = h.toWorld(s.lx, s.edge + GREET_BACK); return { x, z }; }
  const talkTurn = read("talk", {});
  // the child's greeting to a monk: the polite words a Thai child uses (as a former monk in Thailand gave them), said aloud
  // (with the sound on) and shown beneath; the same Thai words in either language, with what they mean in English
  const GREET = {
    boy: { url: assetUrl("audio/greet-boy.mp3"), secs: 0.9, th: "นมัสการครับ", en: "นมัสการครับ · Namassakan krab (a respectful greeting to a monk)" },
    girl: { url: assetUrl("audio/greet-girl.mp3"), secs: 1.1, th: "นมัสการค่ะ", en: "นมัสการค่ะ · Namassakan kha (a respectful greeting to a monk)" },
  };
  function startGreet(h, s) {
    if ($w.busyElsewhere()) return; // (the other child is in a ceremony)
    const T = TEACHER_TALK[s.name]; if ($w.kraap.t >= 0 || $w.alms.t >= 0 || !T) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    const i = (talkTurn[s.name] || 0) % T.lines.length; talkTurn[s.name] = i + 1; write("talk", talkTurn);
    const secs = ((TALK_DUR[T.file] || {})[L] || [])[i] || 5, sp = greetSpot(h, s), [mx, mz] = h.toWorld(s.lx, s.lz);
    // kneeling with the high wai (a monk receives the highest wai: thumbs between the eyebrows, fingertips at the
    // hairline), the child first greets him (นมัสการครับ, a girl นมัสการค่ะ), then he answers
    const g = GREET[$w.boyKits.kind === "girl" ? "girl" : "boy"], k0 = 1.4, said = k0 + 0.2 + g.secs + 0.5, end = said + secs + 0.6; // kneel, greet, listen, a small bow of the head, and up
    $w.kraap.merit = null; $w.kraap.kathin = null; $w.kraap.greet = true;
    $w.kraap.keys = [[0, 0, 0, 0, 0, 0], [0.3, 0, 0, 1, 0, 0], [k0, 1, 0, 1, 0, 0], [end, 1, 0, 1, 0, 0], [end + 0.5, 1, 0, 1, 0, 0.3], [end + 1.2, 1, 0, 1, 0, 0], [end + 2.7, 0, 0, 0, 0, 0]];
    $w.kraap.dur = end + 2.7; $w.kraap.spot = sp; $w.kraap.faceYaw = Math.atan2(mx - sp.x, mz - sp.z); $w.kraap.floorY = groundAt(sp.x, sp.z); $w.kraap.t = 0;
    const from = s.rig ? s.rig.B.Head.getWorldPosition(new THREE.Vector3()) : s.lean.getWorldPosition(new THREE.Vector3());
    $w.kraap.say = { at: k0 + 0.2, url: g.url, text: tx(g.th, g.en), secs: g.secs };
    $w.kraap.recite = { at: said, url: assetUrl(`audio/talk-${T.file}-${i + 1}-${L}.mp3`), from, inside: true, text: tx(...T.lines[i]), who: s, secs };
    if ($w.player.mixer) playClip("idle", 0.4);
    questEvent("waiMonk"); stamp(s.name);
    joinKraap();
  }
  const dropGeo = new THREE.SphereGeometry(0.02, 6, 4), dropMat = new THREE.MeshBasicMaterial({ color: 0xd9f2ff, transparent: true, opacity: 0.85 });
  const drops = [];
  // At rest a teacher sits as the unrigged monks do: head a little bowed with the eyes lowered, hands resting in the
  // lap, palms up, the right on the left. Points are in his seat's space (the lean group: x to his left, y up from the
  // cushion, z the way he faces).
  const LAP_RISE = 0.03; // the right hand that much above the left
  function teacherSit(R, s) {
    const B = R.B, L = (v) => s.lean.localToWorld(new THREE.Vector3(...v));
    const qL = s.lean.getWorldQuaternion(new THREE.Quaternion());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(qL), left = new THREE.Vector3(1, 0, 0).applyQuaternion(qL);
    R.obj.updateMatrixWorld(true);
    turnBone(B.Head, $w._q2.setFromAxisAngle(left, 0.1)); // eyes lowered
    const shape = handShape(R.obj); if (!shape) return;
    const lap = L(R.lap), scale = R.obj.getWorldScale($w._v1).y;
    [["Left", 1, 0], ["Right", -1, LAP_RISE]].forEach(([sd, sg, dy]) => {
      const hs = shape[sd], Q = basisQuat(hs.finger, hs.palm, left.clone().multiplyScalar(-sg), up); // fingers across, palm up
      const centroid = hs.points.reduce((acc, q) => acc.add(q), new THREE.Vector3()).multiplyScalar(1 / hs.points.length).applyQuaternion(Q).multiplyScalar(scale);
      const o = s.settle && s.settle.off && s.settle.off.side === sd ? s.settle.off : null, fwdL = new THREE.Vector3().crossVectors(left, up); // (the monk's forward)
      armTo(B, sd, lap.clone().sub(centroid).addScaledVector(up, dy + centroid.dot(up) + (o ? o.up * scale : 0)).addScaledVector(fwdL, o ? o.fwd * scale : 0), Q, left.clone().multiplyScalar(sg * 0.8).addScaledVector(up, -0.6), 1);
    });
  }
  // the wrist's turn about the forearm, half of it taken by the forearm (so the wrist doesn't wring)
  function spreadTwist(B, sd) {
    const tw = B[sd + "ForeArmTwist"], hand = B[sd + "Hand"]; if (!tw || !hand) return;
    const ax = hand.position.clone().normalize(), q = hand.quaternion, d = ax.x * q.x + ax.y * q.y + ax.z * q.z;
    const half = new THREE.Quaternion().slerp(new THREE.Quaternion(ax.x * d, ax.y * d, ax.z * d, q.w).normalize(), 0.5);
    tw.quaternion.copy(half); hand.quaternion.premultiply(half.invert());
  }
  const BLESS_GRIP = [0.045, 0.03]; // where the whisk handle lies in his hand: along the fingers from the wrist, out from the palm
  // Now and then a teacher's head turns a little, and when the child is close before him he looks at the child.
  const GAZE_NEAR = 5, GAZE_MAX = 0.5; // how close the child must be; how far the head turns (radians)
  function teacherGaze(s, R, dt, fwd, left, up) {
    const G = s.gaze || (s.gaze = { yaw: 0, aim: 0, next: 2 + Math.random() * 6 });
    const at = R.B.Head.getWorldPosition(new THREE.Vector3()), dx = $w.player.x - at.x, dz = $w.player.z - at.z;
    const ahead = dx * fwd.x + dz * fwd.z, side = dx * left.x + dz * left.z;
    if (Math.hypot(dx, dz) < GAZE_NEAR && ahead > 0.3) G.aim = Math.max(-GAZE_MAX, Math.min(GAZE_MAX, Math.atan2(side, ahead)));
    else if ((G.next -= dt) < 0) { G.next = 5 + Math.random() * 8; G.aim = settings.calmMotion ? 0 : (Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 0.4); }
    G.yaw += (G.aim - G.yaw) * Math.min(1, dt * 1.2);
    if (R.B.Spine) turnBone(R.B.Spine, $w._q2.setFromAxisAngle(up, G.yaw * 0.12)); // the shoulders follow a little
    turnBone(R.B.neck, $w._q2.setFromAxisAngle(up, G.yaw * 0.35)); turnBone(R.B.Head, $w._q2.setFromAxisAngle(up, G.yaw * 0.53));
  }
  // breathing: the chest rises and the back straightens a little with each slow breath (about 4.5 s); the hands stay in the
  // lap because teacherSit places them after this. Calm motion keeps it, smaller.
  function teacherBreathe(s, R, left) {
    const b = Math.sin($w.monkTime * 1.4 + (s.lx || 0)) * (settings.calmMotion ? 0.5 : 1);
    if (R.B.Spine01) turnBone(R.B.Spine01, $w._q2.setFromAxisAngle(left, -0.018 * b));
    if (R.B.Spine) turnBone(R.B.Spine, $w._q2.setFromAxisAngle(left, -0.014 * b));
    if (R.B.neck) turnBone(R.B.neck, $w._q2.setFromAxisAngle(left, 0.02 * b)); // the head stays level
  }
  // now and then (every 20-45 s, not with calm motion) one hand lifts a little in the lap and settles again, as a
  // sitting person adjusts; s.settle.off is read by teacherSit
  function teacherSettle(s, dt) {
    const S = s.settle || (s.settle = { next: 8 + Math.random() * 20, t: -1, side: "Right", off: null });
    if (S.t < 0) { if (!settings.calmMotion && (S.next -= dt) < 0) { S.t = 0; S.side = Math.random() < 0.5 ? "Left" : "Right"; } S.off = null; return; }
    S.t += dt; const u = Math.min(1, S.t / 2.6), e = Math.sin(Math.PI * u) ** 2;
    S.off = { side: S.side, up: 0.045 * e, fwd: 0.03 * e };
    if (u >= 1) { S.t = -1; S.next = 20 + Math.random() * 25; S.off = null; }
  }
  // every frame, each rigged teacher: at rest as the others sit, looking about; the senior monk also receives the
  // Kathina robe and blesses with holy water
  function teachersStep(dt) {
    const h = salas.learn; if (!h || !h.teachers) return;
    for (const s of h.teachers) if (s.rig) teacherStep(h, s, dt);
  }
  function teacherStep(h, s, dt) {
    const R = s.rig; R.B.LeftForeArmTwist.quaternion.identity(); R.B.RightForeArmTwist.quaternion.identity(); R.holder.updateMatrixWorld(true);
    const k = s === h.senior && $w.kraap.kathin && $w.kraap.kathin.monk === s ? $w.kraap.kathin : null, t = k ? $w.kraap.t : -1;
    const mk = $w.kraap.meal && $w.kraap.meal.monk === s ? $w.kraap.meal : null, rk = k || mk, rel = k ? KATHIN_RELEASE : mk ? mk.release : 0;
    const shape = handShape(R.obj), RB = R.B; if (!shape || !RB.RightArm) return;
    const g = h.g, toW = (v) => g.localToWorld(v.clone()), dirW = (v) => v.clone().transformDirection(g.matrixWorld);
    const fwd = dirW(new THREE.Vector3(0, 0, 1)), left = dirW(new THREE.Vector3(1, 0, 0)), up = new THREE.Vector3(0, 1, 0);
    waiBegin(RB); teacherBreathe(s, R, left); teacherSettle(s, dt); teacherSit(R, s); teacherGaze(s, R, dt, fwd, left, up); teacherEat(s, R, shape, fwd, left, up, dt);
    if (s.talking > 0) { s.talking -= dt; s.talkT = (s.talkT || 0) + dt; turnBone(RB.Head, $w._q2.setFromAxisAngle(left, -0.1 + 0.035 * Math.sin(s.talkT * 4.2) * Math.sin(s.talkT * 1.3))); } // looking up at the child as he speaks
    // receiving the robe: both hands reach out and rest on the tray's rim a moment
    const rt = rk ? $w.kraap.t : -1, recv = rk ? smooth(rel - 0.6, rel, rt) * (1 - smooth(rel + 1.4, rel + 2.1, rt)) : 0;
    if (recv > 0.001 && rk.tray) {
      const c = rk.tray.getWorldPosition(new THREE.Vector3()).addScaledVector(up, mk ? 0.06 : 0.22);
      [["Left", 1], ["Right", -1]].forEach(([sd, sg]) => {
        const hs = shape[sd], Q = basisQuat(hs.finger, hs.palm, fwd.clone().addScaledVector(up, -0.4).normalize(), up.clone().negate().addScaledVector(left, -sg * 0.3).normalize());
        armTo(RB, sd, c.clone().addScaledVector(left, sg * 0.2).addScaledVector(fwd, -0.2 * R.k / 1.94), Q, left.clone().multiplyScalar(sg).addScaledVector(up, -0.6), recv);
      });
    }
    // the blessing: his right hand takes the whisk from the bowl, dips it and flicks it toward the child
    const Bl = s === h.senior ? s.bless : null;
    if (Bl) {
      const [b0, b1] = $w.KATHIN_BLESS, u = t >= 0 ? (t - b0) / (b1 - b0) : -9;
      const reach = smooth(-0.12 * BW, 0.0, u) * (1 - smooth(1.0, 1 + 0.14 * BW, u));
      if (reach > 0.001) {
        const gg = (c, wd) => Math.exp(-(((u - c) / wd) ** 2));
        const dip = Math.max(...BLESS_DIPS.map((c) => gg(c, 0.05 * BW)), 1 - smooth(0.02 * BW, 0.12 * BW, u), smooth(1 - 0.08 * BW, 1 + 0.05 * BW, u));
        const flick = Math.max(...BLESS_FLICKS.map((c) => gg(c, 0.035 * BW)));
        const grip = toW(Bl.hold.clone().lerp(Bl.dip, dip).add(new THREE.Vector3(0, 0, 0.12 * flick)));
        // (his hand has no finger joints: the palm faces in against the handle, the fingers across it, pointing forward)
        const hs = shape.Right, axis = dirW(new THREE.Vector3(0, 1, 0).applyQuaternion(Bl.whisk.quaternion));
        const fingers = fwd.clone().addScaledVector(axis, -fwd.dot(axis)).normalize(), palm = left.clone().addScaledVector(fingers, -left.dot(fingers)).normalize();
        armTo(RB, "Right", grip.clone().addScaledVector(fingers, -BLESS_GRIP[0] * R.k / 1.94).addScaledVector(palm, -BLESS_GRIP[1] * R.k / 1.94), basisQuat(hs.finger, hs.palm, fingers, palm), left.clone().multiplyScalar(-1).addScaledVector(up, -0.7).addScaledVector(fwd, -0.2), reach);
      }
      Bl.handHeld = reach > 0.5;
      if (s.lids) s.lids.want = u > 0.02 && u < 0.98 ? 1 : 0; // eyes closed while he blesses
    }
    spreadTwist(RB, "Left"); spreadTwist(RB, "Right");
    waiMark(RB);
    R.obj.updateMatrixWorld(true);
    teacherEatAfter(s, R, shape);
    // the fingers: straight at rest in the lap (as sculpted); the right hand closes round the whisk while he holds it;
    // both curve a little to receive
    if (RB.fingers) {
      const hold = Bl && Bl.handHeld ? 1 : 0;
      curlSeated(RB, "Left", [0.35, 0.4, 0.25], recv);
      curlSeated(RB, "Right", hold ? [1.0, 1.1, 0.7] : [0.35, 0.4, 0.25], hold || recv);
    }
    if (Bl && Bl.handHeld) { // the whisk sits in his hand: its grip where his fingers close
      const hand = RB.RightHand.getWorldPosition(new THREE.Vector3()), hs = shape.Right;
      const fq = RB.RightHand.getWorldQuaternion(new THREE.Quaternion()), fdir = hs.finger.clone().applyQuaternion(fq).normalize(), pdir = hs.palm.clone().applyQuaternion(fq).normalize();
      Bl.whisk.position.copy(g.worldToLocal(hand.addScaledVector(fdir, BLESS_GRIP[0] * R.k / 1.94).addScaledVector(pdir, BLESS_GRIP[1] * R.k / 1.94)));
    }
  }
  function blessStep(s, t) {
    const B = s.bless; if (!B) return;
    const [b0, b1] = $w.KATHIN_BLESS, u = (t - b0) / (b1 - b0);
    const w = B.whisk;
    if (t < b0 - 0.6 || u > 1 + 0.15 * BW) { w.position.copy(B.rest.pos); w.rotation.copy(B.rest.rot); B.flicked = []; B.recited = false; return; }
    if (u >= 0 && !B.recited) { B.recited = true; recite(assetUrl("audio/bless-hall.mp3"), s.rig ? s.rig.B.Head.getWorldPosition(new THREE.Vector3()) : s.lean.getWorldPosition(new THREE.Vector3()), true, null, 11.0); }
    const rise = smooth(-0.1 * BW, 0.12 * BW, u) * (1 - smooth(1 - 0.08 * BW, 1 + 0.1 * BW, u));
    const g = (c, wd) => Math.exp(-(((u - c) / wd) ** 2));
    const dip = Math.max(...BLESS_DIPS.map((c) => g(c, 0.05 * BW)), 1 - smooth(0.02 * BW, 0.12 * BW, u), smooth(1 - 0.08 * BW, 1 + 0.05 * BW, u));
    const flick = Math.max(...BLESS_FLICKS.map((c) => g(c, 0.035 * BW)));
    const hold = B.hold.clone().lerp(B.dip, dip);
    if (!B.handHeld) w.position.copy(B.rest.pos).lerp(hold, rise); // (with the rigged monk, his hand carries it)
    // held up and a little back; flicked forward over the child; dipped straw-end down into the bowl
    const ex = -0.35 + 1.45 * flick, dipRot = new THREE.Euler(Math.PI - 0.25, 0, 0);
    const held = new THREE.Euler(ex * (1 - dip) + dipRot.x * dip, 0, 0);
    w.quaternion.setFromEuler(B.rest.rot).slerp(new THREE.Quaternion().setFromEuler(held), rise);
    s.lean.rotation.x = 0.07 * smooth(0.0, 0.12 * BW, u) * (1 - smooth(1 - 0.12 * BW, 1.0, u)) + 0.03 * flick;
    // the drops leave the straw at the height of each flick
    BLESS_FLICKS.forEach((c, i) => {
      if (u >= c && !B.flicked[i]) {
        B.flicked[i] = true;
        w.updateMatrixWorld(true);
        const tip = w.localToWorld(new THREE.Vector3(0, 0.5, 0)), head = new THREE.Vector3($w.player.x, groundAt($w.player.x, $w.player.z) + 1.25, $w.player.z);
        for (let n = 0; n < (HIGH ? 26 : 14); n++) {
          const m = new THREE.Mesh(dropGeo, dropMat); m.position.copy(tip);
          const target = head.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.3) * 0.6, (Math.random() - 0.5) * 0.9));
          const T = 0.55 + Math.random() * 0.2, G = 9;
          m.userData = { v: target.sub(tip).multiplyScalar(1 / T).add(new THREE.Vector3(0, 0.5 * G * T, 0)), G, life: 0 };
          scene.add(m); drops.push(m);
        }
        sound.sprinkle(tip.x, tip.y, tip.z, true);
      }
    });
  }
  function dropsStep(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
      const m = drops[i], d = m.userData; d.life += dt;
      d.v.y -= d.G * dt; m.position.addScaledVector(d.v, dt);
      if (m.position.y < (d.floor != null ? d.floor : groundAt(m.position.x, m.position.z) + 0.01) || d.life > 1.6) { scene.remove(m); drops.splice(i, 1); }
    }
  }
  function startKraap() {
    if ($w.busyElsewhere()) return; // (the other child is in a ceremony)
    if ($w.kraap.t >= 0) return;
    const here = waiLevelHere();
    if (here.level !== "buddha" || !here.face || !here.face.spot) {
      openDialog(tx("🙇 กราบพระ", "🙇 Pay tribute"), `<p>${tx("กราบพระได้ที่หน้าพระพุทธรูป ในศาลาเรียนรู้หรือศาลาสากล", "You can pay tribute in front of a Buddha image, in the Learning Hall or the Universal Hall.")}</p>
        <div class="row"><button class="chip" data-close>${tx("ตกลง", "OK")}</button></div>`);
      return;
    }
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    $w.kraap.keys = null; $w.kraap.kathin = null; $w.kraap.merit = null;
    $w.kraap.spot = here.face.spot; $w.kraap.faceYaw = Math.atan2(here.face.x - here.face.spot.x, here.face.z - here.face.spot.z);
    $w.kraap.floorY = groundAt(here.face.spot.x, here.face.spot.z);
    $w.kraap.t = 0;
    if ($w.player.mixer) playClip("idle", 0.4);
    joinKraap();
  }

  return { TEACHER_TALK, greetSpot, startGreet, dropGeo, dropMat, drops, teachersStep, blessStep, dropsStep, startKraap };
}
