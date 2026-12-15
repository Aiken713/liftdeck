// =====================================================
// FOUR-SQUARE MODE
// =====================================================
let fs = null;          // the running four-square session
let fsTickTimer = null; // repeating timer check
let fsEl = null;        // full-screen overlay
let fsDraft = null;     // layout being created or edited
const FS_DEFAULT_NAMES = ["Warm-up", "Strength", "Conditioning", "Cooldown"];

// ---------- Helpers ----------
function getFsLayouts() { return Store.load("fsLayouts", []); }

function itemsSeconds(items) {
  return items.reduce((total, it) => {
    const sets = Number(it.sets) || 0, amount = Number(it.amount) || 0, rest = Number(it.rest) || 0;
    const work = it.type === "time" ? amount : amount * 4;
    return total + sets * work + Math.max(sets - 1, 0) * rest;
  }, 0);
}
function fsEstimateText(l) {
  const sec = l.sections.reduce((n, s) => n + itemsSeconds(s.items), 0) + (Number(l.countdownSeconds) || 0) * 4;
  return sec < 60 ? "under 1 min" : "about " + Math.round(sec / 60) + " min";
}
function fsCount(l) { return l.sections.reduce((n, s) => n + s.items.length, 0); }
function fsKey(si, i, n) { return si + "-" + i + "-" + n; }
function fsTotalSets(items) { return items.reduce((n, i) => n + i.sets, 0); }
function fsSec(s) { return s.sections[s.secIdx]; }
function fsItem(s) { return fsSec(s).items[s.idx]; }
function fsSecDone(s, si) {
  let n = 0;
  s.sections[si].items.forEach((it, i) => {
    for (let k = 1; k <= it.sets; k++) if (s.logs[fsKey(si, i, k)]) n++;
  });
  return n;
}
function fsClearLogs(s, si) {
  Object.keys(s.logs).forEach(k => { if (k.startsWith(si + "-")) delete s.logs[k]; });
}

// =====================================================
// LAYOUT PAGE (list)
// =====================================================
function renderFourSquare() { return fsDraft ? fsBuilderHTML() : fsListHTML(); }
function initFourSquare() { if (fsDraft) initFsBuilder(); else initFsList(); }

function newFsDraft() {
  return {
    id: null, name: "", description: "", countdownSeconds: 5,
    sections: FS_DEFAULT_NAMES.map(n => ({ name: n, items: [] }))
  };
}

function fsListHTML() {
  return `
    <h1 class="page-title">Four-Square Mode</h1>
    <p class="page-sub">One athlete, four training squares, all on one screen.</p>
    <div class="toolbar">
      <button class="btn btn-primary" id="fsNew">+ New layout</button>
      <button class="btn" id="fsSamples">+ Add sample layouts</button>
    </div>
    <div class="muted" id="fsMsg" style="margin-bottom:14px" hidden></div>
    <div id="fsList"></div>`;
}

function drawFsList() {
  const all = getFsLayouts();
  const box = document.getElementById("fsList");
  if (!all.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">▦</div>
      <h3>No four-square layouts yet</h3>
      Add the sample layouts to try it right away, or create your own.</div></div>`;
    return;
  }
  box.innerHTML = `<div class="grid">${all.map(l => `
    <div class="card ex-card">
      <div class="ex-top"><h3>${esc(l.name)}</h3><span class="badge badge-accent">Four-square</span></div>
      <div class="ex-target">${fsCount(l)} exercises <span class="muted">· ${fsEstimateText(l)}</span></div>
      <div class="fs-mini">${l.sections.map(s => `<span class="badge">${esc(s.name)} · ${s.items.length}</span>`).join("")}</div>
      ${l.description ? `<p class="ex-instr" style="margin-top:12px">${esc(l.description)}</p>` : ""}
      <div class="ex-actions">
        <button class="btn btn-primary" data-fsact="start" data-id="${l.id}">▶ Start</button>
                <button class="btn btn-primary" data-fsact="start" data-id="${l.id}">▶ Start</button>
        <button class="btn btn-ghost" data-schedule="fs:${l.id}">📅 Schedule</button>
                <button class="btn btn-ghost" data-schedule="fs:${l.id}">📅 Schedule</button>
        <button class="btn btn-ghost" data-totemplate="fs:${l.id}">💾 Save as template</button>
        <button class="btn btn-ghost" data-fsact="edit" data-id="${l.id}">Edit</button>
        <button class="btn btn-ghost" data-fsact="dup" data-id="${l.id}">Duplicate</button>
        <button class="btn btn-danger" data-fsact="delete" data-id="${l.id}">Delete</button>
      </div>
    </div>`).join("")}</div>`;
}

function initFsList() {
  document.getElementById("fsNew").addEventListener("click", () => { fsDraft = newFsDraft(); showPage(); });
  document.getElementById("fsSamples").addEventListener("click", () => {
    const n = addSampleLayouts();
    const msg = document.getElementById("fsMsg");
    msg.textContent = n ? `Added ${n} sample layout${n === 1 ? "" : "s"}.` : "Sample layouts are already in your list.";
    msg.hidden = false;
    drawFsList();
  });
  document.getElementById("fsList").addEventListener("click", e => {
    const b = e.target.closest("[data-fsact]");
    if (!b) return;
    const all = getFsLayouts();
    const l = all.find(x => x.id === b.dataset.id);
    if (!l) return;
    const act = b.dataset.fsact;
    if (act === "start") startFourSquare(l.id);
    else if (act === "edit") { fsDraft = JSON.parse(JSON.stringify(l)); showPage(); }
    else if (act === "dup") {
      const copy = JSON.parse(JSON.stringify(l));
      let name = l.name + " (copy)", n = 2;
      while (all.some(x => x.name.toLowerCase() === name.toLowerCase())) name = `${l.name} (copy ${n++})`;
      copy.id = "fs_" + Date.now(); copy.name = name;
      copy.sections.forEach(sec => sec.items.forEach(it => { it.uid = newUid(); }));
      if (Store.save("fsLayouts", [...all, copy])) drawFsList();
    } else if (act === "delete" && confirm(`Delete "${l.name}"? This can't be undone.`)) {
      Store.save("fsLayouts", all.filter(x => x.id !== l.id));
      drawFsList();
    }
  });
  drawFsList();
}

// =====================================================
// LAYOUT BUILDER
// =====================================================
function fsBuilderHTML() {
  return `
    <h1 class="page-title">${fsDraft.id ? "Edit layout" : "New four-square layout"}</h1>
    <p class="page-sub">Name your four squares and fill each one. They run in order: 1, 2, 3, then 4.</p>
    <div class="card builder-top">
      <label class="field">Layout name
        <input class="input" id="fbName" maxlength="60" value="${esc(fsDraft.name)}" placeholder="Example: Upper Body Circuit">
      </label>
      <label class="field">Get-ready countdown when entering each square (seconds)
        <input class="input" id="fbCountdown" type="number" min="0" max="60" value="${esc(fsDraft.countdownSeconds)}">
      </label>
      <label class="field">Description
        <textarea class="input" id="fbDesc" rows="2" maxlength="300">${esc(fsDraft.description)}</textarea>
      </label>
    </div>
    <div id="fbSections"></div>
    <div class="card summary-bar" id="fbSummary"></div>
    <div class="form-error" id="fbError" hidden></div>
    <div class="modal-buttons">
      <button class="btn btn-ghost" id="fbCancel">Cancel</button>
      <button class="btn btn-primary" id="fbSave">Save layout</button>
    </div>`;
}

function drawFbSections() {
  document.getElementById("fbSections").innerHTML = fsDraft.sections.map((sec, si) => {
    const body = sec.items.length
      ? sec.items.map((it, i) => itemHTML(String(si), it, i, sec.items.length)).join("")
      : `<div class="empty">No exercises yet. Each square needs at least one.</div>`;
    return `
      <div class="card section-card">
        <div class="section-head fs-head">
          <div class="fs-num">${si + 1}</div>
          <input class="input" data-sname="${si}" maxlength="30" value="${esc(sec.name)}" placeholder="Square name">
          <button class="btn btn-ghost" data-fbadd="${si}">+ Add exercise</button>
        </div>
        ${body}
      </div>`;
  }).join("");
  updateFbSummary();
}

function updateFbSummary() {
  const box = document.getElementById("fbSummary");
  if (box) box.innerHTML = `<span><strong>${fsCount(fsDraft)}</strong> exercises</span>
    <span>Estimated time: <strong>${fsEstimateText(fsDraft)}</strong></span>
    <span class="muted">A rough estimate</span>`;
}

function initFsBuilder() {
  const $ = id => document.getElementById(id);
  $("fbName").addEventListener("input", e => { fsDraft.name = e.target.value; });
  $("fbCountdown").addEventListener("input", e => { fsDraft.countdownSeconds = e.target.value; });
  $("fbDesc").addEventListener("input", e => { fsDraft.description = e.target.value; });
  $("fbCancel").addEventListener("click", () => { fsDraft = null; showPage(); });
  $("fbSave").addEventListener("click", saveFsDraft);

  const secs = $("fbSections");
  secs.addEventListener("input", e => {
    if (e.target.dataset.sname !== undefined) {
      fsDraft.sections[Number(e.target.dataset.sname)].name = e.target.value;
      return;
    }
    const field = e.target.dataset.field;
    if (!field) return;
    const row = e.target.closest(".item");
    const item = fsDraft.sections[Number(row.dataset.sec)].items.find(x => x.uid === row.dataset.uid);
    if (item) item[field] = e.target.value;
    updateFbSummary();
  });
  secs.addEventListener("click", e => {
    const add = e.target.closest("[data-fbadd]");
    if (add) { openFsPicker(Number(add.dataset.fbadd)); return; }
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const row = btn.closest(".item");
    const list = fsDraft.sections[Number(row.dataset.sec)].items;
    const i = list.findIndex(x => x.uid === row.dataset.uid);
    if (i < 0) return;
    const act = btn.dataset.act;
    if (act === "up" && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
    else if (act === "down" && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
    else if (act === "dup") list.splice(i + 1, 0, { ...list[i], uid: newUid() });
    else if (act === "remove") list.splice(i, 1);
    drawFbSections();
  });
  drawFbSections();
}

function openFsPicker(si) {
  const overlay = document.createElement("div");
  overlay.className = "modal";
  overlay.innerHTML = `
    <div class="modal-panel">
      <h2>Add to square ${si + 1}: ${esc(fsDraft.sections[si].name || "Untitled")}</h2>
      <div class="toolbar">
        <input type="search" class="input" id="pSearch" placeholder="Search exercises...">
        <select class="input" id="pCat"><option value="All">All categories</option>${optionsHTML(EXERCISE_CATEGORIES, "All")}</select>
      </div>
      <div class="picker-list" id="pList"></div>
      <div class="modal-buttons"><button class="btn btn-primary" id="pDone">Done</button></div>
    </div>`;
  document.body.appendChild(overlay);
  const $ = id => overlay.querySelector("#" + id);

  function drawPicker() {
    const q = $("pSearch").value.trim().toLowerCase(), cat = $("pCat").value;
    const list = getAllExercises().filter(e =>
      (cat === "All" || e.category === cat) &&
      (!q || e.name.toLowerCase().includes(q) || e.group.toLowerCase().includes(q)));
    $("pList").innerHTML = list.length ? list.map(e => `
      <div class="picker-row">
        <div><div class="picker-name">${esc(e.name)}</div>
        <div class="muted picker-sub">${esc(e.category)} · ${targetText(e)}</div></div>
        <button class="btn btn-ghost" data-id="${e.id}">Add</button>
      </div>`).join("") : `<div class="empty">No exercises found.</div>`;
  }
  $("pSearch").addEventListener("input", drawPicker);
  $("pCat").addEventListener("change", drawPicker);
  $("pList").addEventListener("click", e => {
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;
    const ex = getAllExercises().find(x => x.id === btn.dataset.id);
    if (!ex) return;
    fsDraft.sections[si].items.push(makeItem(ex));
    drawFbSections();
    btn.textContent = "Added ✓";
  });
  $("pDone").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", e => { if (e.target === overlay) overlay.remove(); });
  drawPicker();
  $("pSearch").focus();
}

function fsItemError(prefix, it) {
  const sets = Number(it.sets), amt = Number(it.amount), rest = Number(it.rest);
  const max = it.type === "time" ? 3600 : 999;
  if (!Number.isInteger(sets) || sets < 1 || sets > 20) return `${prefix}: sets must be a whole number from 1 to 20.`;
  if (!Number.isInteger(amt) || amt < 1 || amt > max)
    return `${prefix}: ${it.type === "time" ? "seconds" : "reps"} must be a whole number from 1 to ${max}.`;
  if (!Number.isInteger(rest) || rest < 0 || rest > 600) return `${prefix}: rest must be a whole number from 0 to 600 seconds.`;
  if (it.weight !== "" && (isNaN(Number(it.weight)) || Number(it.weight) < 0 || Number(it.weight) > 2000))
    return `${prefix}: weight must be from 0 to 2000 lbs.`;
  return "";
}

function fsValidate() {
  const d = fsDraft;
  if (!d.name.trim()) return "Please name your layout.";
  if (getFsLayouts().filter(l => l.id !== d.id).some(l => l.name.toLowerCase() === d.name.trim().toLowerCase()))
    return "You already have a layout with that name.";
  const cd = Number(d.countdownSeconds);
  if (d.countdownSeconds === "" || !Number.isInteger(cd) || cd < 0 || cd > 60)
    return "The countdown must be a whole number from 0 to 60 seconds.";
  for (let i = 0; i < 4; i++) {
    const sec = d.sections[i];
    if (!sec.name.trim()) return `Square ${i + 1} needs a name.`;
    if (!sec.items.length) return `Square ${i + 1} (${sec.name.trim()}) needs at least one exercise.`;
    for (const it of sec.items) {
      const err = fsItemError(`${sec.name.trim()} → ${it.name}`, it);
      if (err) return err;
    }
  }
  return "";
}

function saveFsDraft() {
  const error = fsValidate();
  const box = document.getElementById("fbError");
  if (error) { box.textContent = error; box.hidden = false; box.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  box.hidden = true;
  const d = fsDraft;
  const clean = {
    id: d.id || "fs_" + Date.now(), name: d.name.trim(), description: d.description.trim(),
    countdownSeconds: Number(d.countdownSeconds), updatedAt: new Date().toISOString(),
    sections: d.sections.map(sec => ({
      name: sec.name.trim(),
      items: sec.items.map(it => ({
        uid: it.uid, exerciseId: it.exerciseId, name: it.name, type: it.type,
        sets: Number(it.sets), amount: Number(it.amount),
        weight: it.weight === "" ? "" : Number(it.weight),
        rest: Number(it.rest), instructions: it.instructions || "", notes: (it.notes || "").trim()
      }))
    }))
  };
  const all = getFsLayouts();
  const updated = d.id ? all.map(l => (l.id === clean.id ? clean : l)) : [...all, clean];
  if (Store.save("fsLayouts", updated)) { fsDraft = null; showPage(); }
}

// =====================================================
// SAMPLE LAYOUTS
// =====================================================
function fsSampleLayouts() {
  const mk = (id, o) => {
    const e = getAllExercises().find(x => x.id === id);
    return e ? Object.assign(makeItem(e), o || {}) : null;
  };
  const L = a => a.filter(Boolean);
  return [
    { name: "Four-Square Quick Test (about 3 min)", countdownSeconds: 3,
      description: "A short layout to test the four squares, timers, and automatic progression.",
      sections: [
        { name: "Warm-up", items: L([mk("w_arm", { amount: 20, rest: 5 }), mk("w_bwsquat", { sets: 2, amount: 6, rest: 5 })]) },
        { name: "Strength", items: L([mk("s_bench", { sets: 2, amount: 5, weight: 45, rest: 10 }), mk("s_curl", { sets: 2, amount: 8, weight: 15, rest: 10 })]) },
        { name: "Conditioning", items: L([mk("c_rope", { sets: 2, amount: 20, rest: 5 }), mk("ag_shuffle", { sets: 1, amount: 20, rest: 5 })]) },
        { name: "Cooldown", items: L([mk("cd_child", { amount: 20, rest: 5 }), mk("cd_hamstring", { sets: 1, amount: 20, rest: 0 })]) }
      ] },
    { name: "Lifting Four-Square", countdownSeconds: 10,
      description: "Warm-up, lower body, upper body, then core and stretching.",
      sections: [
        { name: "Warm-up", items: L([mk("w_cardio", { amount: 180 }), mk("w_arm"), mk("w_bwsquat"), mk("w_pullapart")]) },
        { name: "Lower Body", items: L([mk("s_squat", { rest: 150 }), mk("s_rdl", { rest: 120 }), mk("s_calf", { rest: 45 })]) },
        { name: "Upper Body", items: L([mk("s_bench", { rest: 120 }), mk("s_row", { rest: 90 }), mk("s_ohp", { rest: 90 })]) },
        { name: "Core and Cooldown", items: L([mk("s_plank", { rest: 45 }), mk("s_hangknee", { rest: 45 }), mk("cd_hamstring"), mk("cd_child")]) }
      ] },
    { name: "Boxing Four-Square", countdownSeconds: 10,
      description: "Wrap your hands and wear bag gloves. Four stations on the heavy bag.",
      sections: [
        { name: "Warm-up", items: L([mk("b_wrist"), mk("b_shadow", { sets: 2 })]) },
        { name: "Technique", items: L([mk("b_jabcross"), mk("b_123"), mk("b_bag_easy", { sets: 2 })]) },
        { name: "Power and Speed", items: L([mk("b_power"), mk("b_speed"), mk("b_bag_hard", { sets: 2 })]) },
        { name: "Cooldown", items: L([mk("b_cooldown"), mk("cd_chest")]) }
      ] }
  ];
}

function addSampleLayouts() {
  const all = getFsLayouts();
  let added = 0;
  fsSampleLayouts().forEach((l, n) => {
    if (all.some(x => x.name.toLowerCase() === l.name.toLowerCase())) return;
    all.push(Object.assign({ id: "fs_" + Date.now() + "_" + n, updatedAt: new Date().toISOString() }, l));
    added++;
  });
  if (added) Store.save("fsLayouts", all);
  return added;
}

// =====================================================
// RUNNING A FOUR-SQUARE WORKOUT
// (reuses timing helpers from live.js)
// =====================================================
function startFourSquare(id, schedId) {
  if (live || fs) return;
  const l = getFsLayouts().find(x => x.id === id);
  if (!l) { alert("That layout could not be found."); return; }

  fs = {
    layout: l,
    sections: l.sections.map(sec => ({ name: sec.name, items: sec.items.map(it => ({ ...it })) })),
    secIdx: 0, idx: 0, setNum: 1, phase: "idle",
    phaseStart: 0, phasePaused: 0, phaseDur: 0, pausedAt: null,
    startedAt: 0, totalPaused: 0,
    secAccum: [0, 0, 0, 0], secSince: 0, secPause: 0, left: [false, false, false, false],
    logs: {}, input: { weight: "", reps: "" },
        sessionBest: {}, prs: {}, record: null, flash: false, modalPaused: false, autoMode: getAutoPref(l.id)
  };

  fsEl = document.createElement("div");
  fsEl.className = "live fs";
  fsEl.innerHTML = `<div id="fsBody"></div><div class="live-toast" id="fsToast" hidden></div>`;
  document.body.appendChild(fsEl);
  document.body.classList.add("no-scroll");
  fsEl.addEventListener("click", onFsClick);
  fsEl.addEventListener("input", onFsInput);
  fsTickTimer = setInterval(fsTickRun, 250);
    fsTickTimer = setInterval(fsTickRun, 250);
  fs.schedId = schedId || null;
  window.onbeforeunload = () =>
    (fs && fs.phase !== "idle" && fs.phase !== "done") ? "A workout is in progress." : undefined;
  renderFs();
}

function closeFs() {
  clearInterval(fsTickTimer);
  releaseWake();
  if (fsEl) fsEl.remove();
  fsEl = null; fs = null;
  document.body.classList.remove("no-scroll");
  window.onbeforeunload = null;
  showPage();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && fs) {
    if (fs.phase !== "idle" && fs.phase !== "done") requestWake();
    fsTickRun();
  }
});

function fsToast(msg) {
  const t = fsEl && fsEl.querySelector("#fsToast");
  if (!t) return;
  t.textContent = msg; t.hidden = false;
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.hidden = true; }, 2800);
}

// ---------- Phase logic ----------
function fsStartWork(s, at) {
  const it = fsItem(s);
  startPhase(s, "work", it.type === "time" ? it.amount : autoSecsFor(it, s.autoMode), at);
}

function fsEnterSection(s, i, at, withReady, clear) {
  if (s.secSince) s.secAccum[s.secIdx] += Math.max(0, at - s.secSince - s.secPause);
  s.secIdx = i; s.idx = 0; s.setNum = 1;
  s.secSince = at; s.secPause = 0; s.left[i] = false;
  if (clear) fsClearLogs(s, i);
  const cd = Number(s.layout.countdownSeconds) || 0;
  if (withReady && cd > 0) startPhase(s, "ready", cd, at); else fsStartWork(s, at);
}

function fsNextWork(s, at) {
  const it = fsItem(s);
  if (s.setNum < it.sets) s.setNum++; else { s.idx++; s.setNum = 1; }
  fsStartWork(s, at);
}

function fsRecordSet(s, extra) {
  s.logs[fsKey(s.secIdx, s.idx, s.setNum)] = Object.assign({ done: true }, extra || {});
}

function fsAdvanceAfterSet(s, at) {
  const it = fsItem(s);
  const lastSet = s.setNum >= it.sets, lastItem = s.idx >= fsSec(s).items.length - 1;
  if (lastSet && lastItem) {
    if (s.secIdx < s.sections.length - 1) fsEnterSection(s, s.secIdx + 1, at, true, false);
    else fsFinish(s, at);
    return;
  }
  if (it.rest > 0) startPhase(s, "rest", it.rest, at); else fsNextWork(s, at);
}

function fsAutoAdvance(s, endAt) {
  if (s.phase === "ready") fsStartWork(s, endAt);
  else if (s.phase === "work") {
    const it = fsItem(s);
    if (it.type === "reps") {
      const r = readInputs(s);
      if (r.error) fsRecordSet(s, {});
      else { fsRecordSet(s, { weight: r.weight, reps: r.reps }); fsCheckPR(s, it, r.weight); }
    } else fsRecordSet(s, { secs: s.phaseDur });
    fsAdvanceAfterSet(s, endAt);
  }
  else if (s.phase === "rest") fsNextWork(s, endAt);
}

function fsTickRun() {
  const s = fs;
  if (!s || !fsEl || s.phase === "idle" || s.phase === "done") return;
  let changed = false, guard = 0;
  if (s.pausedAt === null) {
    while (fs === s && s.phase !== "done" && s.phaseDur > 0 &&
           phaseElapsedMs(s) >= s.phaseDur * 1000 && guard++ < 60) {
      const endAt = s.phaseStart + s.phasePaused + s.phaseDur * 1000;
      fsAutoAdvance(s, endAt);
      changed = true;
    }
  }
  if (changed) renderFs(); else fsUpdateClocks();
}

function fsSecMs(s, i) {
  let ms = s.secAccum[i];
  if (i === s.secIdx && s.phase !== "idle" && s.phase !== "done")
    ms += Math.max(0, effNow(s) - s.secSince - s.secPause);
  return ms;
}

function fsUpdateClocks() {
  const s = fs;
  if (!s || !fsEl) return;
  const o = fsEl.querySelector("#fsOverall");
  if (o) o.textContent = fmtClock(overallMs(s) / 1000);
  const t = fsEl.querySelector("#fsTime");
  if (t && (s.phase === "ready" || s.phase === "work" || s.phase === "rest")) {
    const el = phaseElapsedMs(s) / 1000;
    if (s.phaseDur > 0) {
      const rem = Math.max(0, Math.ceil(s.phaseDur - el));
      t.textContent = fmtClock(rem);
      t.classList.toggle("urgent", rem <= 3 && s.pausedAt === null);
    } else {
      t.textContent = fmtClock(el);
    }
  }
  fsEl.querySelectorAll(".fs-sectime").forEach(el => {
    el.textContent = fmtClock(fsSecMs(s, Number(el.dataset.i)) / 1000);
  });
  fsEl.querySelectorAll(".fs-bar").forEach(el => {
    const si = Number(el.dataset.i);
    const total = fsTotalSets(s.sections[si].items);
    el.style.width = Math.round(fsSecDone(s, si) / total * 100) + "%";
  });
  const bar = fsEl.querySelector("#fsBar");
  if (bar) {
    const total = s.sections.reduce((n, sec) => n + fsTotalSets(sec.items), 0);
    bar.style.width = Math.round(Object.keys(s.logs).length / total * 100) + "%";
  }
}

function fsTogglePause(s) {
  if (s.pausedAt === null) {
    s.pausedAt = Date.now();
  } else {
    const d = Date.now() - s.pausedAt;
    s.phasePaused += d; s.totalPaused += d; s.secPause += d; s.pausedAt = null;
  }
}

function fsCheckPR(s, it, weight) {
  if (typeof weight !== "number" || weight <= 0) return;
  const hist = bestWeight(it.exerciseId);
  const prior = Math.max(hist, s.sessionBest[it.exerciseId] || 0);
  if (hist > 0 && weight > prior) {
    s.prs[it.exerciseId] = { name: it.name, weight };
    fsToast("🏆 New PR! " + it.name + " — " + weight + " lbs");
  }
  s.sessionBest[it.exerciseId] = Math.max(prior, weight);
}

// ---------- Finishing ----------
function fsFinish(s, endMs) {
  if (s.phase === "done") return;
  if (s.secSince) s.secAccum[s.secIdx] += Math.max(0, endMs - s.secSince - s.secPause);
  s.phase = "done"; s.phaseDur = 0;
  const durationSec = Math.max(0, Math.round((endMs - s.startedAt - s.totalPaused) / 1000));
  let volume = 0, totalSets = 0;
  const exercises = [];

  s.sections.forEach((sec, si) => sec.items.forEach((it, i) => {
    const sets = [];
    for (let n = 1; n <= it.sets; n++) {
      totalSets++;
      const l = s.logs[fsKey(si, i, n)];
      if (l) {
        const weight = typeof l.weight === "number" ? l.weight : null;
        const reps = typeof l.reps === "number" ? l.reps : null;
        if (weight !== null && reps !== null) volume += weight * reps;
        sets.push({ set: n, done: true, weight, reps, secs: typeof l.secs === "number" ? l.secs : null });
      } else sets.push({ set: n, done: false });
    }
    exercises.push({
      exerciseId: it.exerciseId, name: it.name, section: sec.name, type: it.type,
      plannedSets: it.sets, plannedAmount: it.amount,
      plannedWeight: (it.weight === "" || it.weight == null) ? null : it.weight,
      sets, completed: sets.filter(x => x.done).length >= it.sets
    });
  }));

  const setsDone = exercises.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0);
  const itemsDone = exercises.filter(e => e.completed).length;

  s.record = {
    id: "h_" + Date.now(), mode: "four-square",
    workoutId: s.layout.id, workoutName: s.layout.name, category: "Four-square",
    date: new Date().toISOString(), durationSeconds: durationSec,
    totalSets, setsDone, itemsTotal: exercises.length, itemsCompleted: itemsDone,
    completionPct: Math.round(setsDone / totalSets * 100),
    status: itemsDone === exercises.length ? "Completed" : "Ended early",
    volume: Math.round(volume), prs: Object.values(s.prs), notes: "",
    squares: s.sections.map((sec, si) => ({
      name: sec.name, seconds: Math.round(s.secAccum[si] / 1000),
      setsDone: fsSecDone(s, si), totalSets: fsTotalSets(sec.items)
    })),
    exercises
  };
  s.pausedAt = null;
    Store.save("history", [...getHistory(), s.record]);
  linkSchedule(s.record, s.schedId);
  releaseWake();
  window.onbeforeunload = null;
}

// ---------- Clicks and typing ----------
function onFsInput(e) {
  const s = fs; if (!s) return;
    if (e.target.dataset && e.target.dataset.fsauto !== undefined) { s.autoMode = e.target.value; setAutoPref(s.layout.id, e.target.value); return; }
  if (e.target.id === "fsWeight") s.input.weight = e.target.value;
  else if (e.target.id === "fsReps") s.input.reps = e.target.value;
  else if (e.target.id === "fsNotes" && s.record) {
    s.record.notes = e.target.value;
    Store.save("history", getHistory().map(h => (h.id === s.record.id ? s.record : h)));
  }
}

function fsShowEndModal(s) {
  if (fsEl.querySelector("#fsEndModal")) return;
  if (s.pausedAt === null) { fsTogglePause(s); s.modalPaused = true; renderFs(); }
  const done = Object.keys(s.logs).length;
  const m = document.createElement("div");
  m.className = "modal"; m.id = "fsEndModal";
  m.innerHTML = `
    <div class="modal-panel">
      <h2>End workout?</h2>
      <p class="muted" style="margin-bottom:18px">
        ${done ? `You've completed ${done} set${done === 1 ? "" : "s"}. Save your progress to History?`
               : "You haven't completed any sets yet, so there is nothing to save."}
      </p>
      <div class="lv-endbtns">
        ${done ? `<button class="btn btn-primary" data-fs="endsave">Save and finish</button>` : ""}
        <button class="btn btn-danger" data-fs="enddiscard">Discard workout</button>
        <button class="btn btn-ghost" data-fs="endcancel">Keep going</button>
      </div>
    </div>`;
  fsEl.appendChild(m);
}

function fsGoNextSquare(s) {
  if (s.secIdx < s.sections.length - 1) {
    s.left[s.secIdx] = true;
    fsEnterSection(s, s.secIdx + 1, effNow(s), true, false);
    renderFs();
  } else fsShowEndModal(s);
}

function onFsClick(e) {
  const b = e.target.closest("[data-fs]");
  const s = fs;
  if (!b || !s) return;
  const a = b.dataset.fs;
  const active = s.phase === "ready" || s.phase === "work" || s.phase === "rest";

  if (a === "cancel") { closeFs(); return; }
  if (a === "start") {
    s.startedAt = Date.now();
    requestWake();
    fsEnterSection(s, 0, s.startedAt, true, false);
    renderFs();
    return;
  }
  if (a === "dash") { closeFs(); location.hash = "dashboard"; return; }
  if (a === "repeat") { const id = s.layout.id; closeFs(); startFourSquare(id); return; }
  if (a === "edit") {
    const copy = JSON.parse(JSON.stringify(s.layout));
    closeFs();
    fsDraft = copy;
    if (location.hash.slice(1) !== "foursquare") location.hash = "foursquare"; else showPage();
    return;
  }
  if (a === "endsave") { fsFinish(s, effNow(s)); fsEl.querySelector("#fsEndModal")?.remove(); renderFs(); return; }
  if (a === "enddiscard") { closeFs(); return; }
  if (a === "endcancel") {
    fsEl.querySelector("#fsEndModal")?.remove();
    if (s.modalPaused) { s.modalPaused = false; fsTogglePause(s); renderFs(); }
    return;
  }
  if (!active) return;

  switch (a) {
    case "pause": fsTogglePause(s); renderFs(); break;
    case "end": fsShowEndModal(s); break;
    case "add":
      if (s.phaseDur > 0) { s.phaseDur += 15; fsUpdateClocks(); fsToast("+15 seconds"); }
      else fsToast("Add time works on countdown timers.");
      break;
    case "skipphase":
      if (s.phase === "ready") fsStartWork(s, effNow(s));
      else if (s.phase === "rest") fsNextWork(s, effNow(s));
      renderFs(); break;
    case "skipex":
      if (s.idx < fsSec(s).items.length - 1) { s.idx++; s.setNum = 1; fsStartWork(s, effNow(s)); renderFs(); }
      else fsGoNextSquare(s);
      break;
    case "next": fsGoNextSquare(s); break;
    case "prev":
      if (s.secIdx > 0) { s.left[s.secIdx] = true; fsEnterSection(s, s.secIdx - 1, effNow(s), true, true); }
      else fsEnterSection(s, 0, effNow(s), false, true);
      renderFs(); break;
    case "restart":
      fsEnterSection(s, s.secIdx, effNow(s), false, true);
      s.secAccum[s.secIdx] = 0;
      renderFs(); break;
    case "setdone": {
      if (s.phase !== "work") return;
      const it = fsItem(s), now = effNow(s);
      if (it.type === "time") {
        fsRecordSet(s, { secs: Math.round(phaseElapsedMs(s) / 1000) });
      } else {
        const r = readInputs(s);
        if (r.error) { fsToast(r.error); return; }
        fsRecordSet(s, { weight: r.weight, reps: r.reps });
        fsCheckPR(s, it, r.weight);
      }
      fsAdvanceAfterSet(s, now);
      renderFs();
      break;
    }
  }
}

// ---------- Drawing ----------
function renderFs() {
  const s = fs;
  if (!s || !fsEl) return;
  fsEl.querySelector("#fsBody").innerHTML =
    s.phase === "idle" ? fsIdleHTML(s) : s.phase === "done" ? fsSummaryHTML(s) : fsActiveHTML(s);
  if (s.flash) {
    s.flash = false;
    fsEl.classList.remove("flash"); void fsEl.offsetWidth; fsEl.classList.add("flash");
  }
  fsUpdateClocks();
}

function fsNextTarget(s) {
  const sec = fsSec(s), it = sec.items[s.idx];
  if (s.setNum < it.sets) return { item: it, setNum: s.setNum + 1 };
  if (s.idx < sec.items.length - 1) return { item: sec.items[s.idx + 1], setNum: 1 };
  const ns = s.sections[s.secIdx + 1];
  return ns ? { item: ns.items[0], setNum: 1, square: ns.name } : null;
}

function fsLiveBlock(s) {
  const it = fsItem(s);
  const pill = { ready: "GET READY", work: "WORK", rest: "REST" }[s.phase];
  let main = "", action = "";

  if (s.phase === "ready") {
    main = `<div class="fs-exname">${esc(it.name)}</div>
            <div class="fs-exsub">${it.sets} × ${esc(plannedText(it))}</div>`;
    action = `<button class="btn" data-fs="skipphase">Skip countdown</button>`;
  } else if (s.phase === "work") {
    const last = lastTimeText(it.exerciseId);
    main = `<div class="fs-exname">${esc(it.name)}</div>
            <div class="fs-exsub">Set ${s.setNum} of ${it.sets} · ${esc(plannedText(it))}</div>
            ${last ? `<div class="fs-last muted">Last time: ${esc(last)}</div>` : ""}`;
    action = it.type === "reps"
      ? `<div class="fs-logrow">
           <input id="fsWeight" class="input" type="number" inputmode="decimal" min="0" step="2.5"
                  placeholder="${esc(it.weight === "" ? "lbs" : it.weight + " lbs")}" value="${esc(s.input.weight)}">
           <input id="fsReps" class="input" type="number" inputmode="numeric" min="1"
                  placeholder="${esc(it.amount)} reps" value="${esc(s.input.reps)}">
           <button class="btn btn-primary" data-fs="setdone">✓ Set done</button>
         </div>`
      : `<button class="btn btn-primary" data-fs="setdone">Finish early</button>`;
  } else {
    const nx = fsNextTarget(s);
    main = `<div class="fs-exname">Rest</div>
            <div class="fs-exsub">${nx ? `Up next: ${esc(nx.item.name)} · set ${nx.setNum}` : ""}</div>`;
    action = `<button class="btn" data-fs="skipphase">Skip rest</button>`;
  }

  return `<div class="fs-live phase-${s.phase}">
      <span class="lv-pill">${pill}</span>
      ${main}
      <div class="fs-time" id="fsTime">0:00</div>
      ${action}
    </div>`;
}

function fsSquareHTML(s, sec, si) {
  const active = si === s.secIdx;
  const total = fsTotalSets(sec.items), done = fsSecDone(s, si);
  let status = "WAITING", cls = "";
  if (done >= total) { status = "DONE"; cls = "st-done"; }
  else if (s.left[si]) { status = "SKIPPED"; cls = "st-skipped"; }
  if (active) { status = "ACTIVE"; cls = "st-active"; }

  const list = sec.items.map((it, i) => {
    let d = 0;
    for (let k = 1; k <= it.sets; k++) if (s.logs[fsKey(si, i, k)]) d++;
    const complete = d >= it.sets, current = active && i === s.idx;
    return `<li class="${complete ? "ok" : ""} ${current ? "cur" : ""}">
      <span>${complete ? "✓" : current ? "▶" : "•"} ${esc(it.name)}</span>
      <span class="muted">${d}/${it.sets}</span></li>`;
  }).join("");

  return `
    <div class="fs-sq ${cls}">
      <div class="fs-sqhead">
        <div class="fs-num">${si + 1}</div>
        <div class="fs-sqname">${esc(sec.name)}</div>
        <span class="fs-status">${status}</span>
        <span class="fs-sectime" data-i="${si}">0:00</span>
      </div>
      <div class="fs-sqbar"><div class="fs-bar" data-i="${si}"></div></div>
      <div class="fs-sqmeta muted">${done}/${total} sets</div>
      ${active ? fsLiveBlock(s) : ""}
      <ul class="lv-list fs-list">${list}</ul>
    </div>`;
}

function fsActiveHTML(s) {
  const paused = s.pausedAt !== null;
  return `
    <div class="fs-inner">
      <div class="fs-top">
        <div>
          <div class="lv-name">${esc(s.layout.name)}</div>
          <div class="muted">Square ${s.secIdx + 1} of ${s.sections.length} · ${esc(fsSec(s).name)}</div>
        </div>
        ${paused ? `<div class="lv-paused">⏸ PAUSED</div>` : ""}
        <div class="lv-overall"><span id="fsOverall">0:00</span><small>WORKOUT TIME</small></div>
      </div>
      <div class="lv-progress"><div id="fsBar"></div></div>
      <div class="fs-grid">${s.sections.map((sec, si) => fsSquareHTML(s, sec, si)).join("")}</div>
      <div class="fs-controls">
        <button class="btn" data-fs="prev">⏮ Previous square</button>
        <button class="btn" data-fs="pause">${paused ? "▶ Resume" : "⏸ Pause"}</button>
        <button class="btn" data-fs="skipex">Skip exercise</button>
        <button class="btn" data-fs="next">Next square ⏭</button>
        <button class="btn" data-fs="restart">↺ Restart square</button>
        <button class="btn" data-fs="add">+15s</button>
        <button class="btn btn-danger" data-fs="end">End workout</button>
      </div>
    </div>`;
}

function fsIdleHTML(s) {
  const l = s.layout;
  const squares = s.sections.map((sec, si) => `
    <div class="lv-group"><h4>${si + 1}. ${esc(sec.name)}</h4><ul class="lv-list">
      ${sec.items.map(i => `<li><span>${esc(i.name)}</span><span class="muted">${i.sets} × ${esc(plannedText(i))}</span></li>`).join("")}
    </ul></div>`).join("");
  return `
    <div class="fs-center">
      <div class="lv-card">
        <span class="badge badge-accent">Four-square</span>
        <h1 class="lv-title">${esc(l.name)}</h1>
        <p class="muted">${fsCount(l)} exercises · ${fsEstimateText(l)} · ${Number(l.countdownSeconds) || 0}s countdown between squares</p>
        ${l.description ? `<p class="lv-info">${esc(l.description)}</p>` : ""}
                ${autoSelectHTML(s.autoMode, "data-fsauto")}
        <button class="btn btn-primary lv-big" data-fs="start">▶ Start workout</button>
        <button class="btn btn-ghost lv-big" data-fs="cancel" style="margin-top:10px">Cancel</button>
      </div>
      <div class="card">${squares}</div>
    </div>`;
}

function fsSummaryHTML(s) {
  const r = s.record;
  const squares = r.squares.map(q => `<li><span>${esc(q.name)}</span>
      <span>${fmtClock(q.seconds)} · ${q.setsDone}/${q.totalSets} sets</span></li>`).join("");
  const exList = r.exercises.map(e => {
    const done = e.sets.filter(x => x.done);
    const logged = done.filter(x => typeof x.weight === "number");
    let extra = "";
    if (logged.length) {
      const top = logged.reduce((a, b) => (b.weight > a.weight ? b : a));
      extra = ` · top ${top.weight} lbs` + (top.reps ? " × " + top.reps : "");
    }
    return `<li class="${e.completed ? "" : "muted"}"><span>${e.completed ? "✓" : "•"} ${esc(e.name)} <span class="muted">(${esc(e.section)})</span></span>
      <span>${done.length}/${e.plannedSets} sets${extra}</span></li>`;
  }).join("");
  const prs = r.prs.length
    ? `<div class="card lv-prcard"><h3>🏆 New personal records</h3><ul class="lv-list">
        ${r.prs.map(p => `<li><span>${esc(p.name)}</span><strong>${p.weight} lbs</strong></li>`).join("")}</ul></div>` : "";
  return `
    <div class="fs-center">
      <div class="lv-card">
        <span class="badge ${r.status === "Completed" ? "badge-accent" : ""}">${r.status}</span>
        <h1 class="lv-title">${esc(r.workoutName)}</h1>
        <p class="muted">${new Date(r.date).toLocaleString()}</p>
        <div class="lv-stats">
          <div class="lv-stat"><strong>${fmtClock(r.durationSeconds)}</strong><span>Total time</span></div>
          <div class="lv-stat"><strong>${r.itemsCompleted}/${r.itemsTotal}</strong><span>Exercises completed</span></div>
          <div class="lv-stat"><strong>${r.setsDone}/${r.totalSets}</strong><span>Sets done</span></div>
          <div class="lv-stat"><strong>${r.completionPct}%</strong><span>Completion</span></div>
          ${r.volume > 0 ? `<div class="lv-stat"><strong>${r.volume.toLocaleString()}</strong><span>Logged volume (lbs)</span></div>` : ""}
        </div>
      </div>
      ${prs}
      <div class="card"><h3>Time in each square</h3><ul class="lv-list">${squares}</ul></div>
      <div class="card"><h3>Exercises</h3><ul class="lv-list">${exList}</ul></div>
      <div class="card">
        <h3>Workout notes</h3>
        <textarea class="input" id="fsNotes" rows="3" maxlength="500" placeholder="How did it feel?">${esc(r.notes)}</textarea>
        <p class="muted" style="font-size:13px;margin-top:8px">Saved automatically. This workout is already in your History.</p>
      </div>
      <div class="lv-controls">
        <button class="btn btn-primary" data-fs="dash">Back to dashboard</button>
        <button class="btn" data-fs="repeat">↻ Repeat workout</button>
        <button class="btn" data-fs="edit">✎ Edit layout</button>
      </div>
    </div>`;
}