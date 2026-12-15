// =====================================================
// LIVE WORKOUT MODE
// =====================================================
const esc = escapeHTML;
let live = null;        // the current workout session
let liveTick = null;    // the repeating timer check
let liveEl = null;      // the full-screen overlay
let wakeLock = null;    // keeps the screen awake

// ---------- Small helpers ----------
function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return (h ? h + ":" : "") + mm + ":" + String(s).padStart(2, "0");
}

function plannedText(it) {
  if (it.type === "time") return fmtSeconds(it.amount);
  const w = (it.weight === "" || it.weight == null) ? "" : " @ " + it.weight + " lbs";
  return it.amount + " reps" + w;
}

function getHistory() { return Store.load("history", []); }
function getAutoPref(id) { const m = Store.load("autoPrefs", {}) || {}; return m[id] || "0"; }
function setAutoPref(id, v) { const m = Store.load("autoPrefs", {}) || {}; m[id] = v; Store.save("autoPrefs", m); }
function autoSecsFor(it, mode) {
  if (!mode || mode === "0") return 0;
  if (mode === "smart") return Math.max(20, Math.round((Number(it.amount) || 0) * 4));
  const n = Number(mode);
  return Number.isFinite(n) ? n : 0;
}
function autoSelectHTML(mode, attr) {
  const opts = [["0", "Off (I tap Set done)"], ["smart", "Smart (about 4 seconds per rep)"], ["30", "30 seconds per set"],
                ["45", "45 seconds per set"], ["60", "60 seconds per set"], ["90", "90 seconds per set"]];
  return `<label class="field">Auto-advance sets
      <select class="input" ${attr}>${opts.map(([v, l]) =>
        `<option value="${v}" ${String(mode) === v ? "selected" : ""}>${l}</option>`).join("")}</select>
    </label>
    <p class="muted rm-p">Rep exercises get a countdown and move on by themselves. You can still tap Set done to go early.</p>`;
}

// Best logged weight ever for an exercise (0 if none).
function bestWeight(exId) {
  let best = 0;
  getHistory().forEach(h => (h.exercises || []).forEach(e => {
    if (e.exerciseId !== exId) return;
    e.sets.forEach(x => { if (x.done && typeof x.weight === "number" && x.weight > best) best = x.weight; });
  }));
  return best;
}

// Text like "185 lbs × 6 (11/20/2026)" for the most recent logged lift.
function lastTimeText(exId) {
  const hist = getHistory();
  for (let i = hist.length - 1; i >= 0; i--) {
    for (const e of (hist[i].exercises || [])) {
      if (e.exerciseId !== exId) continue;
      const logged = e.sets.filter(x => x.done && typeof x.weight === "number");
      if (logged.length) {
        const top = logged.reduce((a, b) => (b.weight > a.weight ? b : a));
        return top.weight + " lbs" + (typeof top.reps === "number" ? " × " + top.reps : "") +
               " (" + new Date(hist[i].date).toLocaleDateString() + ")";
      }
    }
  }
  return "";
}

function flattenWorkout(w) {
  const items = [];
  SECTIONS.forEach(sec => (w[sec.key] || []).forEach(it => items.push({ ...it, section: sec.label })));
  return items;
}

function nextTarget(s) {
  const it = s.items[s.idx];
  if (s.setNum < it.sets) return { item: it, setNum: s.setNum + 1 };
  const n = s.items[s.idx + 1];
  return n ? { item: n, setNum: 1 } : null;
}

// ---------- Timer math (based on real clock time, so it never drifts) ----------
function effNow(s) { return s.pausedAt !== null ? s.pausedAt : Date.now(); }
function phaseElapsedMs(s) { return effNow(s) - s.phaseStart - s.phasePaused; }
function overallMs(s) { return s.startedAt ? effNow(s) - s.startedAt - s.totalPaused : 0; }

function startPhase(s, phase, dur, startAt) {
  s.phase = phase; s.phaseDur = dur; s.phaseStart = startAt; s.phasePaused = 0;
    if (phase === "work") {
    const key = (s.secIdx || 0) + "-" + s.idx;
    if (s.inputKey !== key) { s.input = { weight: "", reps: "" }; s.inputKey = key; }
  }
  s.flash = true;
}
function startWork(s, startAt) {
  const it = s.items[s.idx];
  startPhase(s, "work", it.type === "time" ? it.amount : autoSecsFor(it, s.autoMode), startAt);
}
function nextWork(s, startAt) {
  const it = s.items[s.idx];
  if (s.setNum < it.sets) { s.setNum++; } else { s.idx++; s.setNum = 1; }
  startWork(s, startAt);
}
function recordSet(s, extra) { s.logs[s.idx + "-" + s.setNum] = Object.assign({ done: true }, extra || {}); }
function advanceAfterSet(s, startAt) {
  const it = s.items[s.idx];
  const lastSet = s.setNum >= it.sets, lastItem = s.idx >= s.items.length - 1;
  if (lastSet && lastItem) { finishWorkout(s, startAt); return; }
  if (it.rest > 0) startPhase(s, "rest", it.rest, startAt); else nextWork(s, startAt);
}
function autoAdvance(s, endAt) {
  if (s.phase === "ready") startWork(s, endAt);
  else if (s.phase === "work") {
    const it = s.items[s.idx];
    if (it.type === "reps") {
      const r = readInputs(s);
      if (r.error) recordSet(s, {});
      else { recordSet(s, { weight: r.weight, reps: r.reps }); checkPR(s, it, r.weight); }
    } else recordSet(s, { secs: s.phaseDur });
    advanceAfterSet(s, endAt);
  }
  else if (s.phase === "rest") nextWork(s, endAt);
}

function tickLive() {
  const s = live;
  if (!s || !liveEl || s.phase === "idle" || s.phase === "done") return;
  let changed = false, guard = 0;
  if (s.pausedAt === null) {
    while (live === s && s.phase !== "done" && s.phaseDur > 0 &&
           phaseElapsedMs(s) >= s.phaseDur * 1000 && guard++ < 60) {
      const endAt = s.phaseStart + s.phasePaused + s.phaseDur * 1000;
      autoAdvance(s, endAt);
      changed = true;
    }
  }
  if (changed) renderLive(); else updateClocks();
}

function updateClocks() {
  const s = live;
  if (!s || !liveEl) return;
  const o = liveEl.querySelector("#lvOverall");
  if (o) o.textContent = fmtClock(overallMs(s) / 1000);
  const t = liveEl.querySelector("#lvTime");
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
  const bar = liveEl.querySelector("#lvBar");
  if (bar) {
    const total = s.items.reduce((n, i) => n + i.sets, 0);
    bar.style.width = Math.round(Object.keys(s.logs).length / total * 100) + "%";
  }
}

// ---------- Screen wake lock ----------
async function requestWake() {
  try {
    if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
  } catch (err) { console.log("Wake lock not available:", err); }
}
function releaseWake() {
  try { if (wakeLock) wakeLock.release(); } catch (e) {}
  wakeLock = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && live) {
    if (live.phase !== "idle" && live.phase !== "done") requestWake();
    tickLive();
  }
});

// ---------- Opening and closing ----------
function startWorkout(id, schedId) {
  if (live) return;
  const w = Store.load("workouts", []).find(x => x.id === id);
  if (!w) { alert("That workout could not be found."); return; }
  const items = flattenWorkout(w);
  if (!items.length) { alert("That workout has no exercises."); return; }

  live = {
    workout: w, items, idx: 0, setNum: 1, phase: "idle",
    phaseStart: 0, phasePaused: 0, phaseDur: 0, pausedAt: null,
    startedAt: 0, totalPaused: 0, logs: {}, input: { weight: "", reps: "" },
        sessionBest: {}, prs: {}, record: null, flash: false, modalPaused: false, autoMode: getAutoPref(w.id)
  };

  liveEl = document.createElement("div");
  liveEl.className = "live";
  liveEl.innerHTML = `<div class="live-inner" id="lvBody"></div><div class="live-toast" id="lvToast" hidden></div>`;
  document.body.appendChild(liveEl);
  document.body.classList.add("no-scroll");
  liveEl.addEventListener("click", onLiveClick);
  liveEl.addEventListener("input", onLiveInput);
   liveTick = setInterval(tickLive, 250);
  live.schedId = schedId || null;
  window.onbeforeunload = () =>
    (live && live.phase !== "idle" && live.phase !== "done") ? "A workout is in progress." : undefined;
  renderLive();
}

function closeLive() {
  clearInterval(liveTick);
  releaseWake();
  if (liveEl) liveEl.remove();
  liveEl = null; live = null;
  document.body.classList.remove("no-scroll");
  window.onbeforeunload = null;
  showPage(); // refresh whatever page is behind (dashboard, library...)
}

function liveToast(msg) {
  const t = liveEl && liveEl.querySelector("#lvToast");
  if (!t) return;
  t.textContent = msg; t.hidden = false;
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.hidden = true; }, 2800);
}

// ---------- Logging helpers ----------
function readInputs(s) {
  const wRaw = String(s.input.weight).trim(), rRaw = String(s.input.reps).trim();
  let weight = null, reps = null;
  if (wRaw !== "") {
    const w = Number(wRaw);
    if (isNaN(w) || w < 0 || w > 2000) return { error: "Weight must be from 0 to 2000 lbs." };
    weight = w;
  }
  if (rRaw !== "") {
    const r = Number(rRaw);
    if (!Number.isInteger(r) || r < 1 || r > 999) return { error: "Reps must be a whole number from 1 to 999." };
    reps = r;
  }
  return { weight, reps };
}

function checkPR(s, it, weight) {
  if (typeof weight !== "number" || weight <= 0) return;
  const hist = bestWeight(it.exerciseId);
  const prior = Math.max(hist, s.sessionBest[it.exerciseId] || 0);
  if (hist > 0 && weight > prior) {
    s.prs[it.exerciseId] = { name: it.name, weight };
    liveToast("🏆 New PR! " + it.name + " — " + weight + " lbs");
  }
  s.sessionBest[it.exerciseId] = Math.max(prior, weight);
}

function clearLogsFor(s, i) {
  Object.keys(s.logs).forEach(k => { if (k.startsWith(i + "-")) delete s.logs[k]; });
}

// ---------- Finishing ----------
function finishWorkout(s, endMs) {
  if (s.phase === "done") return;
  s.phase = "done"; s.phaseDur = 0;
  const durationSec = Math.max(0, Math.round((endMs - s.startedAt - s.totalPaused) / 1000));
  const totalSets = s.items.reduce((n, i) => n + i.sets, 0);
  let volume = 0;

  const exercises = s.items.map((it, i) => {
    const sets = [];
    for (let n = 1; n <= it.sets; n++) {
      const l = s.logs[i + "-" + n];
      if (l) {
        const weight = typeof l.weight === "number" ? l.weight : null;
        const reps = typeof l.reps === "number" ? l.reps : null;
        if (weight !== null && reps !== null) volume += weight * reps;
        sets.push({ set: n, done: true, weight, reps, secs: typeof l.secs === "number" ? l.secs : null });
      } else {
        sets.push({ set: n, done: false });
      }
    }
    return {
      exerciseId: it.exerciseId, name: it.name, section: it.section, type: it.type,
      plannedSets: it.sets, plannedAmount: it.amount,
      plannedWeight: (it.weight === "" || it.weight == null) ? null : it.weight,
      sets, completed: sets.filter(x => x.done).length >= it.sets
    };
  });

  const setsDone = exercises.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0);
  const itemsDone = exercises.filter(e => e.completed).length;

  s.record = {
    id: "h_" + Date.now(),
    workoutId: s.workout.id, workoutName: s.workout.name, category: s.workout.category,
    date: new Date().toISOString(),
    durationSeconds: durationSec,
    totalSets, setsDone,
    itemsTotal: exercises.length, itemsCompleted: itemsDone,
    completionPct: Math.round(setsDone / totalSets * 100),
    status: itemsDone === exercises.length ? "Completed" : "Ended early",
    volume: Math.round(volume),
    prs: Object.values(s.prs),
    notes: "",
    exercises
  };

  s.pausedAt = null;
   Store.save("history", [...getHistory(), s.record]);
  linkSchedule(s.record, s.schedId);
  releaseWake();
  window.onbeforeunload = null;
}

// ---------- Clicks and typing ----------
function onLiveInput(e) {
  const s = live; if (!s) return;
    if (e.target.dataset && e.target.dataset.lvauto !== undefined) { s.autoMode = e.target.value; setAutoPref(s.workout.id, e.target.value); return; }
  if (e.target.id === "lvWeight") s.input.weight = e.target.value;
  else if (e.target.id === "lvReps") s.input.reps = e.target.value;
  else if (e.target.id === "lvNotes" && s.record) {
    s.record.notes = e.target.value;
    Store.save("history", getHistory().map(h => (h.id === s.record.id ? s.record : h)));
  }
}

function togglePause(s) {
  if (s.pausedAt === null) {
    s.pausedAt = Date.now();
  } else {
    const d = Date.now() - s.pausedAt;
    s.phasePaused += d; s.totalPaused += d; s.pausedAt = null;
  }
}

function showEndModal(s) {
  if (liveEl.querySelector("#lvEndModal")) return;
  if (s.pausedAt === null) { togglePause(s); s.modalPaused = true; renderLive(); }
  const done = Object.keys(s.logs).length;
  const m = document.createElement("div");
  m.className = "modal"; m.id = "lvEndModal";
  m.innerHTML = `
    <div class="modal-panel">
      <h2>End workout?</h2>
      <p class="muted" style="margin-bottom:18px">
        ${done ? `You've completed ${done} set${done === 1 ? "" : "s"}. Save your progress to History?`
               : "You haven't completed any sets yet, so there is nothing to save."}
      </p>
      <div class="lv-endbtns">
        ${done ? `<button class="btn btn-primary" data-lv="endsave">Save and finish</button>` : ""}
        <button class="btn btn-danger" data-lv="enddiscard">Discard workout</button>
        <button class="btn btn-ghost" data-lv="endcancel">Keep going</button>
      </div>
    </div>`;
  liveEl.appendChild(m);
}

function onLiveClick(e) {
  const b = e.target.closest("[data-lv]");
  const s = live;
  if (!b || !s) return;
  const a = b.dataset.lv;
  const active = s.phase === "ready" || s.phase === "work" || s.phase === "rest";

    if (a === "more") { s.sheet = true; renderLive(); return; }
  if (a === "closesheet") { s.sheet = false; renderLive(); return; }
  if (s.sheet && ["prev", "restart", "end", "next"].includes(a)) { s.sheet = false; renderLive(); }

  if (a === "cancel") { closeLive(); return; }
  if (a === "start") {
    s.startedAt = Date.now();
    requestWake();
    const cd = Number(s.workout.countdownSeconds) || 0;
    if (cd > 0) startPhase(s, "ready", cd, s.startedAt); else startWork(s, s.startedAt);
    renderLive();
    return;
  }

  // Summary buttons
  if (a === "dash") { closeLive(); location.hash = "dashboard"; return; }
  if (a === "repeat") { const id = s.workout.id; closeLive(); startWorkout(id); return; }
  if (a === "edit") {
    const copy = JSON.parse(JSON.stringify(s.workout));
    closeLive(); draft = copy; location.hash = "create"; return;
  }

  // End-workout modal buttons
  if (a === "endsave") { finishWorkout(s, effNow(s)); liveEl.querySelector("#lvEndModal")?.remove(); renderLive(); return; }
  if (a === "enddiscard") { closeLive(); return; }
  if (a === "endcancel") {
    liveEl.querySelector("#lvEndModal")?.remove();
    if (s.modalPaused) { s.modalPaused = false; togglePause(s); renderLive(); }
    return;
  }

  if (!active) return;

  switch (a) {
    case "pause": togglePause(s); renderLive(); break;
    case "end": showEndModal(s); break;
    case "add":
      if (s.phaseDur > 0) { s.phaseDur += 15; updateClocks(); liveToast("+15 seconds"); }
      else liveToast("Add time works on countdown timers.");
      break;
    case "restart":
      s.phaseStart = effNow(s); s.phasePaused = 0; s.flash = true; renderLive(); break;
    case "skipphase":
      if (s.phase === "ready") startWork(s, effNow(s));
      else if (s.phase === "rest") nextWork(s, effNow(s));
      renderLive(); break;
    case "next":
      if (s.idx >= s.items.length - 1) { showEndModal(s); }
      else { s.idx++; s.setNum = 1; startWork(s, effNow(s)); renderLive(); }
      break;
    case "prev":
      if (s.idx > 0) s.idx--;
      clearLogsFor(s, s.idx); s.setNum = 1;
      startWork(s, effNow(s)); renderLive(); break;
    case "setdone": {
      if (s.phase !== "work") return;
      const it = s.items[s.idx], now = effNow(s);
      if (it.type === "time") {
        recordSet(s, { secs: Math.round(phaseElapsedMs(s) / 1000) });
      } else {
        const r = readInputs(s);
        if (r.error) { liveToast(r.error); return; }
        recordSet(s, { weight: r.weight, reps: r.reps });
        checkPR(s, it, r.weight);
      }
      advanceAfterSet(s, now);
      renderLive();
      break;
    }
  }
}

// ---------- Drawing the screens ----------
function renderLive() {
  const s = live;
  if (!s || !liveEl) return;
  const body = liveEl.querySelector("#lvBody");
    body.innerHTML = s.phase === "idle" ? idleHTML(s) : s.phase === "done" ? summaryHTML(s) : activeHTML(s);
    body.classList.toggle("is-lx", s.phase !== "idle" && s.phase !== "done");
  if (s.flash) {
    s.flash = false;
    liveEl.classList.remove("flash"); void liveEl.offsetWidth; liveEl.classList.add("flash");
  }
  updateClocks();
}

function idleHTML(s) {
  const w = s.workout;
  const groups = SECTIONS.map(sec => {
    const list = s.items.filter(i => i.section === sec.label);
    if (!list.length) return "";
    return `<div class="lv-group"><h4>${sec.icon} ${sec.label}</h4><ul class="lv-list">
      ${list.map(i => `<li><span>${esc(i.name)}</span><span class="muted">${i.sets} × ${esc(plannedText(i))}</span></li>`).join("")}
    </ul></div>`;
  }).join("");
  return `
    <div class="lv-card">
      <span class="badge badge-accent">${esc(w.category)}</span>
      <h1 class="lv-title">${esc(w.name)}</h1>
      <p class="muted">${s.items.length} exercises · ${estimateText(w)} · ${Number(w.countdownSeconds) || 0}s get-ready countdown</p>
      ${w.description ? `<p class="lv-info">${esc(w.description)}</p>` : ""}
      ${autoSelectHTML(s.autoMode, "data-lvauto")}
      <button class="btn btn-primary lv-big" data-lv="start">▶ Start workout</button>
      <button class="btn btn-ghost lv-big" data-lv="cancel" style="margin-top:10px">Cancel</button>
    </div>
    <div class="card">${groups}</div>`;
}

function activeHTML(s) {
  const it = s.items[s.idx], paused = s.pausedAt !== null;
  const nx = nextTarget(s);
  const label = { ready: "Get ready", work: "Work", rest: "Rest" }[s.phase];
  let name = it.name, sub = "", hint = "", log = "", primary;

  if (s.phase === "ready") {
    sub = `${it.sets} × ${plannedText(it)}`;
    primary = ["skipphase", "Skip countdown"];
  } else if (s.phase === "work") {
    sub = `Set ${s.setNum} of ${it.sets} · ${plannedText(it)}`;
    const last = lastTimeText(it.exerciseId);
    if (last) hint = `Last time: ${last}`;
        if (it.type === "reps" && s.phaseDur > 0) hint = (hint ? hint + " · " : "") + "Moves on when the timer ends";
    if (it.type === "reps") {
      log = `<div class="lx-log">
        <input id="lvWeight" class="input" type="number" inputmode="decimal" min="0" step="2.5"
               placeholder="${esc(it.weight === "" ? "lbs" : it.weight + " lbs")}" value="${esc(s.input.weight)}">
        <input id="lvReps" class="input" type="number" inputmode="numeric" min="1"
               placeholder="${esc(it.amount)} reps" value="${esc(s.input.reps)}">
      </div>`;
    }
    primary = ["setdone", it.type === "time" ? "Finish early" : "Set done"];
  } else {
    name = "Rest";
    sub = nx ? `Next: ${nx.item.name} · set ${nx.setNum} of ${nx.item.sets}` : "Last set done";
    const nl = nx ? lastTimeText(nx.item.exerciseId) : "";
    if (nl) hint = `Last time: ${nl}`;
    primary = ["skipphase", "Skip rest"];
  }

  const upcoming = s.items.slice(s.idx + 1, s.idx + 5);
  const sheet = `
    <div class="lx-sheet ${s.sheet ? "open" : ""}">
      <div class="lx-backdrop" data-lv="closesheet"></div>
      <div class="lx-sheetp">
        <button class="lx-btn wide" data-lv="prev">Previous exercise</button>
        <button class="lx-btn wide" data-lv="restart">Restart timer</button>
         ${autoSelectHTML(s.autoMode, "data-lvauto")}
        <div class="lx-up">
          <div class="muted lx-uphead">COMING UP</div>
          ${upcoming.length
            ? `<ul class="lv-list">${upcoming.map(x =>
                `<li><span>${esc(x.name)}</span><span class="muted">${x.sets} × ${esc(plannedText(x))}</span></li>`).join("")}</ul>`
            : `<div class="muted">This is the last exercise.</div>`}
        </div>
        <button class="lx-btn wide danger" data-lv="end">End workout</button>
        <button class="lx-btn wide" data-lv="closesheet">Close</button>
      </div>
    </div>`;

  return `
    <div class="lx phase-${s.phase} ${paused ? "paused" : ""}">
      <div class="lx-top">
        <span>${esc(it.section)} · ${s.idx + 1}/${s.items.length}</span>
        <span class="lx-over" id="lvOverall">0:00</span>
      </div>
      <div class="lx-bar"><div id="lvBar"></div></div>

      <div class="lx-main">
        <div class="lx-phase">${label}${paused ? " · Paused" : ""}</div>
        <h1 class="lx-name">${esc(name)}</h1>
        <div class="lx-sub">${esc(sub)}</div>
        <div class="lx-time" id="lvTime">0:00</div>
        ${log}
        ${hint ? `<div class="lx-hint">${esc(hint)}</div>` : ""}
      </div>

      <div class="lx-foot">
        <button class="lx-primary" data-lv="${primary[0]}">${primary[1]}</button>
        <div class="lx-row">
          <button class="lx-btn" data-lv="pause">${paused ? "Resume" : "Pause"}</button>
          <button class="lx-btn" data-lv="add">+15s</button>
          <button class="lx-btn" data-lv="next">Skip</button>
          <button class="lx-btn" data-lv="more">More</button>
        </div>
      </div>
      ${sheet}
    </div>`;
}

function summaryHTML(s) {
  const r = s.record;
  const list = r.exercises.map(e => {
    const done = e.sets.filter(x => x.done);
    const logged = done.filter(x => typeof x.weight === "number");
    let extra = "";
    if (logged.length) {
      const top = logged.reduce((a, b) => (b.weight > a.weight ? b : a));
      extra = ` · top ${top.weight} lbs` + (top.reps ? " × " + top.reps : "");
    }
    return `<li class="${e.completed ? "" : "muted"}">
      <span>${e.completed ? "✓" : "•"} ${esc(e.name)}</span>
      <span>${done.length}/${e.plannedSets} sets${extra}</span></li>`;
  }).join("");

  const prs = r.prs.length
    ? `<div class="card lv-prcard"><h3>🏆 New personal records</h3>
         <ul class="lv-list">${r.prs.map(p => `<li><span>${esc(p.name)}</span><strong>${p.weight} lbs</strong></li>`).join("")}</ul></div>`
    : "";

  return `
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
    <div class="card"><h3>Exercises</h3><ul class="lv-list">${list}</ul></div>
    <div class="card">
      <h3>Workout notes</h3>
      <textarea class="input" id="lvNotes" rows="3" maxlength="500" placeholder="How did it feel? Anything to remember next time?">${esc(r.notes)}</textarea>
      <p class="muted" style="font-size:13px;margin-top:8px">Saved automatically. This workout is already in your History.</p>
    </div>
    <div class="lv-controls">
      <button class="btn btn-primary" data-lv="dash">Back to dashboard</button>
      <button class="btn" data-lv="repeat">↻ Repeat workout</button>
      <button class="btn" data-lv="edit">✎ Edit workout</button>
    </div>`;
}

// =====================================================
// START WORKOUT PAGE + SAMPLE WORKOUTS
// =====================================================
function sampleWorkouts() {
  const mk = (id, o) => {
    const e = getAllExercises().find(x => x.id === id);
    if (!e) return null;
    return Object.assign(makeItem(e), o || {});
  };
  const L = a => a.filter(Boolean);
  return [
    { name: "Quick Test (about 3 min)", category: "Strength", countdownSeconds: 3,
      description: "A short workout to test timers, rest, and logging.",
      warmup: L([mk("w_arm", { amount: 10, rest: 5 })]),
      main: L([mk("s_bench", { sets: 2, amount: 5, weight: 45, rest: 10 }),
               mk("c_rope", { sets: 2, amount: 15, rest: 5 }),
               mk("s_plank", { sets: 1, amount: 10, rest: 5 })]),
      cooldown: L([mk("cd_child", { sets: 1, amount: 10, rest: 0 })]) },

    { name: "Push Day", category: "Strength", countdownSeconds: 5,
      description: "Chest, shoulders, and triceps.",
      warmup: L([mk("w_cardio"), mk("w_arm"), mk("w_pullapart")]),
      main: L([mk("s_bench", { sets: 4, amount: 6, rest: 150 }), mk("s_incdb", { rest: 90 }),
               mk("s_ohp", { rest: 90 }), mk("s_latraise", { rest: 60 }), mk("s_pushdown", { rest: 60 })]),
      cooldown: L([mk("cd_chest"), mk("cd_child")]) },

    { name: "Pull Day", category: "Strength", countdownSeconds: 5,
      description: "Back and biceps.",
      warmup: L([mk("w_cardio"), mk("w_catcow"), mk("w_pullapart")]),
      main: L([mk("s_deadlift", { rest: 180 }), mk("s_pullup", { rest: 120 }), mk("s_row", { sets: 4, rest: 90 }),
               mk("s_latpd", { rest: 90 }), mk("s_facepull", { rest: 60 }), mk("s_curl", { rest: 60 })]),
      cooldown: L([mk("cd_child"), mk("cd_hamstring")]) },

    { name: "Leg Day", category: "Strength", countdownSeconds: 5,
      description: "Quads, hamstrings, glutes, and calves.",
      warmup: L([mk("w_cardio"), mk("w_bwsquat"), mk("w_legswing")]),
      main: L([mk("s_squat", { rest: 150 }), mk("s_rdl", { rest: 120 }), mk("s_legpress", { rest: 90 }),
               mk("s_lunge", { rest: 90 }), mk("s_hipthrust", { rest: 90 }), mk("s_calf", { rest: 45 })]),
      cooldown: L([mk("cd_quad"), mk("cd_hamstring"), mk("cd_child")]) },

    { name: "Full Body Basics", category: "Full body", countdownSeconds: 5,
      description: "Simple full-body session with the big lifts.",
      warmup: L([mk("w_cardio"), mk("w_bwsquat")]),
      main: L([mk("s_squat", { amount: 8, rest: 120 }), mk("s_bench", { amount: 8, rest: 120 }),
               mk("s_row", { amount: 8, rest: 120 }), mk("s_ohp", { amount: 8, rest: 90 }),
               mk("s_plank", { rest: 45 })]),
      cooldown: L([mk("cd_child")]) },

    { name: "Heavy Bag Rounds", category: "Boxing", countdownSeconds: 10,
      description: "Wrap your hands and wear bag gloves. Rounds with 1 minute rests.",
      warmup: L([mk("b_wrist"), mk("w_arm")]),
      main: L([mk("b_shadow"), mk("b_bag_easy"), mk("b_jabcross"), mk("b_bag_hard"), mk("b_speed")]),
      cooldown: L([mk("b_cooldown"), mk("cd_chest")]) }
  ];
}

function addSampleWorkouts() {
  const all = Store.load("workouts", []);
  let added = 0;
  sampleWorkouts().forEach((w, n) => {
    if (all.some(x => x.name.toLowerCase() === w.name.toLowerCase())) return;
    all.push(Object.assign({ notes: "", updatedAt: new Date().toISOString(), id: "w_" + Date.now() + "_" + n }, w));
    added++;
  });
  if (added) Store.save("workouts", all);
  return added;
}

function renderStart() {
  return `
    <h1 class="page-title">Start Workout</h1>
    <p class="page-sub">Pick a saved workout and begin training.</p>
    <div class="toolbar">
      <input type="search" id="stSearch" class="input" placeholder="Search workouts...">
      <button class="btn" id="stSamples">+ Add sample workouts</button>
      <a class="btn btn-primary" href="#create">+ Create Workout</a>
    </div>
    <div class="muted" id="stMsg" style="margin-bottom:14px" hidden></div>
    <div id="stList"></div>`;
}

function drawStartList() {
  const q = document.getElementById("stSearch").value.trim().toLowerCase();
  const all = Store.load("workouts", []);
  const list = all.filter(w => !q || w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q));
  const box = document.getElementById("stList");
  if (!all.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">▶️</div>
      <h3>No workouts yet</h3>Add the sample workouts to try the app right away, or create your own.</div></div>`;
  } else if (!list.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">🔍</div><h3>No matches</h3></div></div>`;
  } else {
    box.innerHTML = `<div class="grid">${list.map(w => `
      <div class="card ex-card">
        <div class="ex-top"><h3>${esc(w.name)}</h3><span class="badge badge-accent">${esc(w.category)}</span></div>
        <div class="ex-target">${countExercises(w)} exercises <span class="muted">· ${estimateText(w)}</span></div>
        ${w.description ? `<p class="ex-instr">${esc(w.description)}</p>` : ""}
        <div class="ex-actions"><button class="btn btn-primary" data-start="${w.id}">▶ Start</button></div>
      </div>`).join("")}</div>`;
  }
}

function initStart() {
  document.getElementById("stSearch").addEventListener("input", drawStartList);
  document.getElementById("stSamples").addEventListener("click", () => {
    const n = addSampleWorkouts();
    const msg = document.getElementById("stMsg");
    msg.textContent = n ? `Added ${n} sample workout${n === 1 ? "" : "s"}.` : "Sample workouts are already in your library.";
    msg.hidden = false;
    drawStartList();
  });
  drawStartList();
}

// One click handler for every "Start" button in the app.
document.addEventListener("click", e => {
  const b = e.target.closest("[data-start]");
  if (b) startWorkout(b.dataset.start);
});

// ---------- Dashboard cards ----------
function quickStartCardHTML() {
  const ws = Store.load("workouts", []).slice(0, 4);
  if (!ws.length) return emptyCard("Quick start", "▶️", "Save a workout and it will appear here for one-tap starting.");
  return `<div class="card"><h3>Quick start</h3>
    ${ws.map(w => `<div class="qs-row"><div>
        <div class="picker-name">${esc(w.name)}</div>
        <div class="muted picker-sub">${countExercises(w)} exercises · ${estimateText(w)}</div>
      </div><button class="btn btn-primary" data-start="${w.id}">Start</button></div>`).join("")}
  </div>`;
}

function recentCardHTML() {
  const hist = getHistory().slice(-4).reverse();
  if (!hist.length) return emptyCard("Recent workouts", "🕘", "No completed workouts yet.<br>Finish one and it will show up here.");
  return `<div class="card"><h3>Recent workouts</h3>
    ${hist.map(h => `<div class="qs-row"><div>
        <div class="picker-name">${esc(h.workoutName)}</div>
        <div class="muted picker-sub">${new Date(h.date).toLocaleDateString()} · ${fmtClock(h.durationSeconds)} · ${h.completionPct}%</div>
            </div><span class="badge ${h.status === "Completed" ? "badge-accent" : ""}">${h.status}</span></div>`).join("")}
    <div style="margin-top:12px"><a class="btn btn-ghost" href="#history">Open history</a></div>
  </div>`;
}