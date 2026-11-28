import { assetUrl } from "./assets.js";
import { write, tx } from "./settings.js";
import { quiet } from "./debug.js";
import { $, esc, openDialog } from "./ui.js";

// Avatar maker.
export function createAvatarMaker($w) {
  const { KIDS, buildAvatar, buildBlocky, loadModelFile } = $w;
  const SK = ["#f5d0b0", "#e8b48a", "#c98e62", "#a06a43", "#7a4b2c", "#4f3020"];
  const SH = ["#e98a2b", "#4f9a5d", "#3d8fd1", "#f27aa0", "#f2cc62", "#fffdf8", "#5d5752"];
  const PA = ["#5e4a3a", "#2f3b55", "#3f6b3a", "#7a2f2f", "#d9c7a5"];
  const HA = ["#2b1d14", "#6b3e1f", "#c98e3a", "#9aa0a6"];
  // what each colour is called, for screen readers (in palette order)
  const SW_NAMES = {
    skin: [["ผิวขาวอมชมพู", "very light"], ["ผิวขาวเหลือง", "light"], ["ผิวสองสี", "medium"], ["ผิวน้ำผึ้ง", "tan"], ["ผิวคล้ำ", "brown"], ["ผิวเข้ม", "dark brown"]],
    shirt: [["สีส้มจีวร", "saffron"], ["สีเขียว", "green"], ["สีฟ้า", "blue"], ["สีชมพู", "pink"], ["สีเหลือง", "yellow"], ["สีขาว", "white"], ["สีเทาเข้ม", "dark grey"]],
    pants: [["สีน้ำตาล", "brown"], ["สีกรมท่า", "navy"], ["สีเขียวเข้ม", "dark green"], ["สีแดงเข้ม", "dark red"], ["สีกากี", "khaki"]],
    hair: [["สีดำ", "black"], ["สีน้ำตาลเข้ม", "dark brown"], ["สีน้ำตาลทอง", "golden brown"], ["สีเทา", "grey"]],
  };
  function swatches(field, list) {
    // one Tab stop per palette (the chosen colour); the arrow keys move within it (see openAvatar)
    const on = list.includes($w.avatarCfg[field]) ? $w.avatarCfg[field] : list[0];
    return `<div class="swatches" role="radiogroup">${list.map((c, i) => `<button class="sw${$w.avatarCfg[field] === c ? " on" : ""}" style="background:${c}" data-sw="${field}" data-c="${c}" aria-label="${esc(SW_NAMES[field] && SW_NAMES[field][i] ? tx(...SW_NAMES[field][i]) : c)}" role="radio" aria-checked="${$w.avatarCfg[field] === c}" tabindex="${c === on ? 0 : -1}"></button>`).join("")}</div>`;
  }
  function openAvatar(tab = KIDS[$w.avatarCfg.kind] ? $w.avatarCfg.kind : "build") {
    const tabs = `<div class="tabs" role="tablist">
      <button class="chip${tab === "boy" ? " on" : ""}" data-tab="boy">🧒 ${tx("เด็กชายสัมโพธายะ", "Sambodhaya boy")}</button>
      <button class="chip${tab === "girl" ? " on" : ""}" data-tab="girl">👧 ${tx("เด็กหญิงสัมโพธายะ", "Sambodhaya girl")}</button>
      <button class="chip${tab === "build" ? " on" : ""}" data-tab="build">🧱 ${tx("สร้างเอง", "Build")}</button>
      <button class="chip${tab === "photo" ? " on" : ""}" data-tab="photo">🖼️ ${tx("รูปเป็นหน้า", "Picture face")}</button>
      <button class="chip${tab === "model" ? " on" : ""}" data-tab="model">🧩 ${tx("ไฟล์ 3 มิติ", "3D file")}</button></div>`;
    let body = "";
    if (tab === "boy") body = `
      <div class="row"><img class="preview" src="${assetUrl("img/avatar-boy.jpg")}" alt="" style="object-fit:contain;background:#fff"><p>${tx("เด็กชายจากภาพยนตร์สั้นของวัดสัมโพธายะ เดินได้ ยืนพักได้ สะพายกระเป๋านักเรียน", "The boy from the Sambodhaya film. He walks, stands at ease and carries his school bag.")}</p></div>
      <div class="row"><button class="btn" id="use-boy" ${$w.avatarCfg.kind === "boy" ? "disabled" : ""}>${$w.avatarCfg.kind === "boy" ? tx("กำลังใช้อยู่ ✓", "In use ✓") : tx("ใช้ตัวละครนี้", "Use this character")}</button></div>`;
    if (tab === "girl") body = `
      <div class="row"><img class="preview" src="${assetUrl("img/avatar-girl.jpg")}" alt="" style="object-fit:contain;background:#fff"><p>${tx("เด็กหญิงสัมโพธายะ เพื่อนร่วมชั้นของเด็กชาย ในชุดนักเรียนที่สุภาพสำหรับไปวัด กระโปรงยาวคลุมเข่า เดินได้ ยืนพักได้ สะพายกระเป๋านักเรียน", "The Sambodhaya girl, the boy's classmate, in a school uniform fit for the temple, her skirt well below the knee. She walks, stands at ease and carries her school bag.")}</p></div>
      <div class="row"><button class="btn" id="use-girl" ${$w.avatarCfg.kind === "girl" ? "disabled" : ""}>${$w.avatarCfg.kind === "girl" ? tx("กำลังใช้อยู่ ✓", "In use ✓") : tx("ใช้ตัวละครนี้", "Use this character")}</button></div>`;
    if (tab === "build") body = `
      <div class="field"><span>${tx("สีผิว", "Skin")}</span>${swatches("skin", SK)}</div>
      <div class="field"><span>${tx("เสื้อ", "Shirt")}</span>${swatches("shirt", SH)}</div>
      <div class="field"><span>${tx("กางเกง", "Trousers")}</span>${swatches("pants", PA)}</div>
      <div class="field"><span>${tx("ผม", "Hair")}</span>${swatches("hair", HA)}
        <div class="row">${[["none", tx("ไม่มี", "None")], ["short", tx("สั้น", "Short")], ["long", tx("ยาว", "Long")]].map(([v, l]) => `<button class="chip${$w.avatarCfg.hairStyle === v ? " on" : ""}" data-hs="${v}">${l}</button>`).join("")}</div></div>
      <div class="field"><span>${tx("หน้า", "Face")}</span><div class="row">${[["smile", "🙂"], ["calm", "😌"], ["wow", "😮"], ["sleepy", "😴"]].map(([v, l]) => `<button class="chip${$w.avatarCfg.face === v ? " on" : ""}" data-face="${v}">${l}</button>`).join("")}</div></div>
      <p class="quiet">${tx("ตัวละครแบบนี้จำไว้ในเครื่องนี้เท่านั้น", "This character is remembered on this device only.")}</p>`;
    if (tab === "photo") body = `
      <p class="warn">${tx("แนะนำให้ใช้รูปวาดหรือรูปการ์ตูน ไม่ใช่รูปถ่ายใบหน้าจริง โดยเฉพาะสำหรับเด็ก", "We suggest a drawing or cartoon rather than a real photo of a face, especially for children.")}</p>
      <div class="row"><img class="preview" id="face-prev" alt="" ${$w.faceImage ? `src="${$w.faceImage}"` : ""}><label class="btn" for="face-file">${tx("เลือกรูป", "Choose a picture")}</label><input id="face-file" type="file" accept="image/*" hidden></div>
      <label class="row"><input type="checkbox" id="face-remember"> ${tx("จำรูปนี้ไว้ในเครื่องนี้ (ไม่ติ๊กก็ได้ รูปจะหายเมื่อปิดหน้า)", "Remember this picture on this device (optional; otherwise it's gone when you close the page)")}</label>
      <p class="note">${tx("รูปอยู่ในเครื่องของคุณเท่านั้น ไม่ถูกส่งไปไหน", "The picture stays on your device. It isn't sent anywhere.")}</p>`;
    if (tab === "model") body = `
      <p>${tx("อัปโหลดตัวละคร 3 มิติแบบ .glb หรือ .vrm เช่น จาก Ready Player Me หรือ VRoid Studio", "Upload a 3D character as .glb or .vrm, for example from Ready Player Me or VRoid Studio.")}</p>
      <div class="row"><label class="btn" for="model-file">${tx("เลือกไฟล์ 3 มิติ", "Choose a 3D file")}</label><input id="model-file" type="file" accept=".glb,.gltf,.vrm" hidden><span class="quiet" id="model-status"></span></div>
      <div class="row"><button class="chip" id="model-flip" ${$w.player.model && !$w.player.model.userData.limbs ? "" : "disabled"}>↻ ${tx("หันกลับ (ถ้าตัวละครเดินถอยหลัง)", "Turn around (if your character walks backwards)")}</button></div>
      <p class="note">${tx("ไฟล์อยู่ในเครื่องของคุณเท่านั้น ไม่ถูกส่งไปไหน และไม่ถูกเก็บไว้ เมื่อเปิดหน้าใหม่จะกลับเป็นตัวละครที่สร้างเอง", "The file stays on your device. It isn't sent anywhere or stored; next time the page opens you'll be your built character again.")}</p>`;
    openDialog(tx("🧍 ตัวละครของฉัน", "🧍 My avatar"), tabs + body + `<div class="row"><button class="btn" data-close>${tx("เสร็จแล้ว", "Done")}</button></div>`);
    const dlg = $("dlg");
    const ub = $("use-boy"); if (ub) ub.addEventListener("click", () => { $w.avatarCfg.kind = "boy"; write("avatar", $w.avatarCfg); buildAvatar(); openAvatar("boy"); });
    const ug = $("use-girl"); if (ug) ug.addEventListener("click", () => { $w.avatarCfg.kind = "girl"; write("avatar", $w.avatarCfg); buildAvatar(); openAvatar("girl"); });
    dlg.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => openAvatar(b.dataset.tab)));
    dlg.querySelectorAll(".swatches").forEach((g) => g.addEventListener("keydown", (e) => { // arrows choose the next colour
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return;
      const all = [...g.querySelectorAll("[data-sw]")], i = all.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault(); const next = all[(i + step + all.length) % all.length]; next.click();
      requestAnimationFrame(() => { const again = $("dlg").querySelector(`[data-sw="${next.dataset.sw}"][data-c="${next.dataset.c}"]`); if (again) again.focus(); }); // (the dialog is drawn anew)
    }));
    dlg.querySelectorAll("[data-sw]").forEach((b) => b.addEventListener("click", () => { $w.avatarCfg = { ...$w.avatarCfg, kind: $w.avatarCfg.kind === "photo" ? "photo" : "blocky", [b.dataset.sw]: b.dataset.c }; write("avatar", $w.avatarCfg); buildBlocky(); openAvatar("build"); }));
    dlg.querySelectorAll("[data-hs]").forEach((b) => b.addEventListener("click", () => { $w.avatarCfg.hairStyle = b.dataset.hs; if (KIDS[$w.avatarCfg.kind]) $w.avatarCfg.kind = "blocky"; write("avatar", $w.avatarCfg); buildBlocky(); openAvatar("build"); }));
    dlg.querySelectorAll("[data-face]").forEach((b) => b.addEventListener("click", () => { $w.avatarCfg.face = b.dataset.face; if ($w.avatarCfg.kind === "photo" || KIDS[$w.avatarCfg.kind]) { $w.avatarCfg.kind = "blocky"; } write("avatar", $w.avatarCfg); buildBlocky(); openAvatar("build"); }));
    const ff = $("face-file");
    if (ff) ff.addEventListener("change", () => {
      const f = ff.files[0]; if (!f) return;
      const img = new Image(); const url = URL.createObjectURL(f);
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
        const s = Math.min(img.width, img.height); g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
        URL.revokeObjectURL(url); $w.faceImage = c.toDataURL("image/jpeg", 0.85);
        $("face-prev").src = $w.faceImage; $w.avatarCfg.kind = "photo"; buildBlocky();
        const keep = $("face-remember").checked; write("avatar", $w.avatarCfg);
        if (keep) write("avatar-face", $w.faceImage); else { try { localStorage.removeItem("sambodhaya-avatar-face"); } catch (e) { quiet(e); } write("avatar", { ...$w.avatarCfg, kind: "blocky" }); }
      };
      img.src = url;
    });
    const fr = $("face-remember");
    if (fr) fr.addEventListener("change", () => { if (fr.checked && $w.faceImage) { write("avatar-face", $w.faceImage); write("avatar", { ...$w.avatarCfg, kind: "photo" }); } else { try { localStorage.removeItem("sambodhaya-avatar-face"); } catch (e) { quiet(e); } write("avatar", { ...$w.avatarCfg, kind: "blocky" }); } });
    const flip = $("model-flip");
    if (flip) flip.addEventListener("click", () => { const inner = $w.player.model && $w.player.model.children[0]; if (inner) inner.rotation.y += Math.PI; });
    const mf = $("model-file");
    if (mf) mf.addEventListener("change", () => {
      const f = mf.files[0]; if (!f) return;
      if (f.size > 40 * 1024 * 1024) { $("model-status").textContent = tx("ไฟล์ใหญ่เกิน 40 MB", "File is larger than 40 MB"); return; }
      $("model-status").textContent = tx("กำลังโหลด…", "Loading…");
      loadModelFile(f, (err) => { $("model-status").textContent = err ? tx("เปิดไฟล์นี้ไม่ได้ ลองไฟล์ .glb หรือ .vrm อื่น", "Couldn't open this file. Try another .glb or .vrm.") : tx("ใส่ตัวละครแล้ว ✓", "Avatar applied ✓"); if (!err && $("model-flip")) $("model-flip").disabled = false; });
    });
  }
  $("btn-avatar").addEventListener("click", () => openAvatar());

  return {  };
}
