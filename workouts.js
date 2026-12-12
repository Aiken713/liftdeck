const WORKOUT_CATEGORIES = [
  "Strength", "Boxing", "Conditioning", "Full body",
  "Soccer training", "Speed and agility", "Warm-up", "Recovery", "Other"
];

const SECTIONS = [
  { key: "warmup",   label: "Warm-up",      icon: "🔥" },
  { key: "main",     label: "Main workout", icon: "🏋️" },
  { key: "cooldown", label: "Cooldown",     icon: "🧊" }
];

// The workout currently being created or edited (kept in memory).
let draft = null;

// ---------- Helpers ----------
function newUid() {
  return "i_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
}

function newDraft() {
  return {
    id: null, name: "", description: "", category: "Strength",
        countdownSeconds: Number(Store.load("defCountdown", 5)), notes: "", warmup: [], main: [], cooldown: []
  };
}

function defaultRestFor(e) {
  const d = Number(Store.load("defRest", NaN));
  return (e.builtIn && e.category === "Strength" && Number.isInteger(d) && d >= 0 && d <= 600) ? d : e.restSeconds;
}

function makeItem(e) {
  return {
    uid: newUid(), exerciseId: e.id, name: e.name, type: e.type,
        sets: e.sets, amount: e.amount, weight: "", rest: defaultRestFor(e),
    instructions: e.instructions || "", notes: ""
  };
}

// Rough estimate: reps count as about 4 seconds each. Rest is counted between sets.
function estimateSeconds(w) {
  let total = Number(w.countdownSeconds) || 0;
  SECTIONS.forEach(s => {
    w[s.key].forEach(it => {
      const sets = Number(it.sets) || 0;
      const amount = Number(it.amount) || 0;
      const rest = Number(it.rest) || 0;
      const work = it.type === "time" ? amount : amount * 4;
      total += sets * work + Math.max(sets - 1, 0) * rest;
    });
  });
  return total;
}

function countExercises(w) {
  return SECTIONS.reduce((n, s) => n + w[s.key].length, 0);
}

function estimateText(w) {
  const sec = estimateSeconds(w);
  return sec < 60 ? "under 1 min" : "about " + Math.round(sec / 60) + " min";
}

// ---------- Create / Edit page ----------
function renderCreate() {
  if (!draft) draft = newDraft();
  return `
    <h1 class="page-title">${draft.id ? "Edit Workout" : "Create Workout"}</h1>
    <p class="page-sub">Build a workout from your exercises. Everything stays editable.</p>

    <div class="card builder-top">
      <label class="field">Workout name
        <input class="input" id="wName" maxlength="60" value="${escapeHTML(draft.name)}" placeholder="Example: Push Day">
      </label>
      <div class="row2">
        <label class="field">Category
          <select class="input" id="wCategory">${optionsHTML(WORKOUT_CATEGORIES, draft.category)}</select>
        </label>
        <label class="field">Get-ready countdown (seconds)
          <input class="input" id="wCountdown" type="number" min="0" max="60" value="${escapeHTML(draft.countdownSeconds)}">
        </label>
      </div>
      <label class="field">Description
        <textarea class="input" id="wDesc" rows="2" maxlength="300">${escapeHTML(draft.description)}</textarea>
      </label>
      <label class="field">Workout notes
        <textarea class="input" id="wNotes" rows="2" maxlength="300">${escapeHTML(draft.notes)}</textarea>
      </label>
    </div>

    <div id="sections"></div>

    <div class="card summary-bar" id="wSummary"></div>
    <div class="form-error" id="wError" hidden></div>
    <div class="modal-buttons">
      <button class="btn btn-ghost" id="wCancel">Cancel</button>
      <button class="btn btn-primary" id="wSave">Save workout</button>
    </div>`;
}

function itemHTML(sec, it, i, n) {
  const amountLabel = it.type === "time" ? "Seconds" : "Reps";
  const weightField = it.type === "reps"
    ? `<label>Weight (lbs)
         <input class="input" type="number" data-field="weight" min="0" max="2000" step="2.5"
                value="${escapeHTML(it.weight)}" placeholder="optional">
       </label>`
    : "";
  return `
    <div class="item" data-sec="${sec}" data-uid="${it.uid}">
      <div class="item-top">
        <strong>${i + 1}. ${escapeHTML(it.name)}</strong>
        <div class="item-btns">
          <button class="icon-btn" data-act="up" title="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
          <button class="icon-btn" data-act="down" title="Move down" ${i === n - 1 ? "disabled" : ""}>↓</button>
          <button class="icon-btn" data-act="dup" title="Duplicate">⧉</button>
          <button class="icon-btn" data-act="remove" title="Remove">✕</button>
        </div>
      </div>
      <div class="item-fields">
        <label>Sets
          <input class="input" type="number" data-field="sets" min="1" max="20" value="${escapeHTML(it.sets)}">
        </label>
        <label>${amountLabel}
          <input class="input" type="number" data-field="amount" min="1" value="${escapeHTML(it.amount)}">
        </label>
        ${weightField}
        <label>Rest (sec)
          <input class="input" type="number" data-field="rest" min="0" max="600" value="${escapeHTML(it.rest)}">
        </label>
      </div>
      <input class="input item-notes" data-field="notes" maxlength="200"
             placeholder="Notes (optional)" value="${escapeHTML(it.notes)}">
    </div>`;
}

function drawSections() {
  document.getElementById("sections").innerHTML = SECTIONS.map(s => {
    const items = draft[s.key];
    const body = items.length
      ? items.map((it, i) => itemHTML(s.key, it, i, items.length)).join("")
      : `<div class="empty">No exercises here yet.${s.key === "main" ? "" : " This section is optional."}</div>`;
    return `
      <div class="card section-card">
        <div class="section-head">
          <h3>${s.icon} ${s.label}</h3>
          <button class="btn btn-ghost" data-add="${s.key}">+ Add exercise</button>
        </div>
        ${body}
      </div>`;
  }).join("");
  updateSummary();
}

function updateSummary() {
  const box = document.getElementById("wSummary");
  if (!box) return;
  box.innerHTML = `<span><strong>${countExercises(draft)}</strong> exercises</span>
                   <span>Estimated time: <strong>${estimateText(draft)}</strong></span>
                   <span class="muted">A rough estimate</span>`;
}

function initCreator() {
  const $ = id => document.getElementById(id);

  $("wName").addEventListener("input", e => { draft.name = e.target.value; });
  $("wCategory").addEventListener("change", e => { draft.category = e.target.value; });
  $("wCountdown").addEventListener("input", e => { draft.countdownSeconds = e.target.value; updateSummary(); });
  $("wDesc").addEventListener("input", e => { draft.description = e.target.value; });
  $("wNotes").addEventListener("input", e => { draft.notes = e.target.value; });

  $("wCancel").addEventListener("click", () => {
    draft = null;
    location.hash = "library";
  });
  $("wSave").addEventListener("click", saveDraft);

  const secs = $("sections");

  // Typing in an exercise's boxes updates the draft (no redraw, so you keep your cursor).
  secs.addEventListener("input", e => {
    const field = e.target.dataset.field;
    if (!field) return;
    const row = e.target.closest(".item");
    const item = draft[row.dataset.sec].find(x => x.uid === row.dataset.uid);
    if (item) item[field] = e.target.value;
    updateSummary();
  });

  // Buttons: add, move, duplicate, remove.
  secs.addEventListener("click", e => {
    const add = e.target.closest("[data-add]");
    if (add) { openPicker(add.dataset.add); return; }

    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const row = btn.closest(".item");
    const list = draft[row.dataset.sec];
    const i = list.findIndex(x => x.uid === row.dataset.uid);
    if (i < 0) return;
    const act = btn.dataset.act;

    if (act === "up" && i > 0) {
      [list[i - 1], list[i]] = [list[i], list[i - 1]];
    } else if (act === "down" && i < list.length - 1) {
      [list[i + 1], list[i]] = [list[i], list[i + 1]];
    } else if (act === "dup") {
      list.splice(i + 1, 0, { ...list[i], uid: newUid() });
    } else if (act === "remove") {
      list.splice(i, 1);
    }
    drawSections();
  });

  drawSections();
}

// ---------- Exercise picker ----------
function openPicker(secKey) {
  const label = SECTIONS.find(s => s.key === secKey).label;
  const overlay = document.createElement("div");
  overlay.className = "modal";
  overlay.innerHTML = `
    <div class="modal-panel">
      <h2>Add to ${label}</h2>
      <div class="toolbar">
        <input type="search" class="input" id="pSearch" placeholder="Search exercises...">
        <select class="input" id="pCat">
          <option value="All">All categories</option>
          ${optionsHTML(EXERCISE_CATEGORIES, "All")}
        </select>
      </div>
      <div class="picker-list" id="pList"></div>
      <p class="muted picker-hint">Need something new? Add it in the Exercise Library first.</p>
      <div class="modal-buttons"><button class="btn btn-primary" id="pDone">Done</button></div>
    </div>`;
  document.body.appendChild(overlay);

  const $ = id => overlay.querySelector("#" + id);
  const close = () => overlay.remove();

  function drawPicker() {
    const q = $("pSearch").value.trim().toLowerCase();
    const cat = $("pCat").value;
    const list = getAllExercises().filter(e =>
      (cat === "All" || e.category === cat) &&
      (!q || e.name.toLowerCase().includes(q) || e.group.toLowerCase().includes(q))
    );
    $("pList").innerHTML = list.length
      ? list.map(e => `
          <div class="picker-row">
            <div>
              <div class="picker-name">${escapeHTML(e.name)}</div>
              <div class="muted picker-sub">${escapeHTML(e.category)} · ${targetText(e)}</div>
            </div>
            <button class="btn btn-ghost" data-id="${e.id}">Add</button>
          </div>`).join("")
      : `<div class="empty">No exercises found.</div>`;
  }

  $("pSearch").addEventListener("input", drawPicker);
  $("pCat").addEventListener("change", drawPicker);
  $("pList").addEventListener("click", e => {
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;
    const exercise = getAllExercises().find(x => x.id === btn.dataset.id);
    if (!exercise) return;
    draft[secKey].push(makeItem(exercise));
    drawSections();
    btn.textContent = "Added ✓";
  });
  $("pDone").addEventListener("click", close);
  overlay.addEventListener("click", e => { if (e.target === overlay) close(); });

  drawPicker();
  $("pSearch").focus();
}

// ---------- Saving ----------
function validateDraft() {
  if (!draft.name.trim()) return "Please give your workout a name.";

  const others = Store.load("workouts", []).filter(w => w.id !== draft.id);
  if (others.some(w => w.name.toLowerCase() === draft.name.trim().toLowerCase()))
    return "You already have a workout with that name.";

  const cd = Number(draft.countdownSeconds);
  if (draft.countdownSeconds === "" || !Number.isInteger(cd) || cd < 0 || cd > 60)
    return "The countdown must be a whole number from 0 to 60 seconds.";

  if (countExercises(draft) === 0) return "Add at least one exercise.";

  for (const s of SECTIONS) {
    for (const it of draft[s.key]) {
      const sets = Number(it.sets), amt = Number(it.amount), rest = Number(it.rest);
      const max = it.type === "time" ? 3600 : 999;
      if (!Number.isInteger(sets) || sets < 1 || sets > 20)
        return `${it.name}: sets must be a whole number from 1 to 20.`;
      if (!Number.isInteger(amt) || amt < 1 || amt > max)
        return `${it.name}: ${it.type === "time" ? "seconds" : "reps"} must be a whole number from 1 to ${max}.`;
      if (!Number.isInteger(rest) || rest < 0 || rest > 600)
        return `${it.name}: rest must be a whole number from 0 to 600 seconds.`;
      if (it.weight !== "" && (isNaN(Number(it.weight)) || Number(it.weight) < 0 || Number(it.weight) > 2000))
        return `${it.name}: weight must be from 0 to 2000 lbs.`;
    }
  }
  return "";
}

function saveDraft() {
  const error = validateDraft();
  const box = document.getElementById("wError");
  if (error) {
    box.textContent = error;
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  box.hidden = true;

  // Convert typed text into clean numbers before saving.
  const clean = {
    id: draft.id || "w_" + Date.now(),
    name: draft.name.trim(),
    description: draft.description.trim(),
    category: draft.category,
    countdownSeconds: Number(draft.countdownSeconds),
    notes: draft.notes.trim(),
    updatedAt: new Date().toISOString()
  };
  SECTIONS.forEach(s => {
    clean[s.key] = draft[s.key].map(it => ({
      uid: it.uid, exerciseId: it.exerciseId, name: it.name, type: it.type,
      sets: Number(it.sets), amount: Number(it.amount),
      weight: it.weight === "" ? "" : Number(it.weight),
      rest: Number(it.rest), instructions: it.instructions || "", notes: it.notes.trim()
    }));
  });

  const all = Store.load("workouts", []);
  const updated = draft.id ? all.map(w => (w.id === clean.id ? clean : w)) : [...all, clean];
  if (Store.save("workouts", updated)) {
    draft = null;
    location.hash = "library";
  }
}

// ---------- Workout Library page ----------
function renderLibrary() {
  return `
    <h1 class="page-title">Workout Library</h1>
    <p class="page-sub">Your saved workouts.</p>
    <div class="toolbar">
      <input type="search" id="wlSearch" class="input" placeholder="Search workouts...">
      <a class="btn btn-primary" href="#create">+ Create Workout</a>
    </div>
    <div id="wlList"></div>`;
}

function workoutCardHTML(w) {
  const names = SECTIONS.flatMap(s => w[s.key].map(it => it.name));
  const preview = names.slice(0, 3).map(escapeHTML).join(", ") + (names.length > 3 ? ` +${names.length - 3} more` : "");
  return `
    <div class="card ex-card">
      <div class="ex-top">
        <h3>${escapeHTML(w.name)}</h3>
        <span class="badge badge-accent">${escapeHTML(w.category)}</span>
      </div>
      <div class="ex-target">${countExercises(w)} exercises <span class="muted">· ${estimateText(w)}</span></div>
      <p class="ex-instr">${preview}</p>
      ${w.description ? `<p class="ex-notes">${escapeHTML(w.description)}</p>` : ""}
      <div class="ex-actions">
               <button class="btn btn-primary" data-start="${w.id}">▶ Start</button>
                       <button class="btn btn-primary" data-start="${w.id}">▶ Start</button>
                <button class="btn btn-ghost" data-schedule="workout:${w.id}">📅 Schedule</button>
        <button class="btn btn-ghost" data-totemplate="workout:${w.id}">💾 Save as template</button>
        <button class="btn btn-ghost" data-wact="edit" data-id="${w.id}">Edit</button>
        <button class="btn btn-ghost" data-wact="dup" data-id="${w.id}">Duplicate</button>
        <button class="btn btn-danger" data-wact="delete" data-id="${w.id}">Delete</button>
      </div>
    </div>`;
}

function drawLibrary() {
  const q = document.getElementById("wlSearch").value.trim().toLowerCase();
  const all = Store.load("workouts", []);
  const list = all.filter(w => !q || w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q));
  const box = document.getElementById("wlList");

  if (!all.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty">
      <div class="empty-icon">📚</div><h3>No saved workouts yet</h3>
      Create your first workout and it will show up here.<br><br>
      <a class="btn btn-primary" href="#create">+ Create Workout</a></div></div>`;
  } else if (!list.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty">
      <div class="empty-icon">🔍</div><h3>No matches</h3>Try a different search.</div></div>`;
  } else {
    box.innerHTML = `<div class="grid">${list.map(workoutCardHTML).join("")}</div>`;
  }
}

function initLibrary() {
  document.getElementById("wlSearch").addEventListener("input", drawLibrary);
  document.getElementById("wlList").addEventListener("click", e => {
    const btn = e.target.closest("button[data-wact]");
    if (!btn) return;
    const all = Store.load("workouts", []);
    const w = all.find(x => x.id === btn.dataset.id);
    if (!w) return;

    if (btn.dataset.wact === "edit") {
      draft = JSON.parse(JSON.stringify(w));
      location.hash = "create";
    } else if (btn.dataset.wact === "dup") {
      const copy = JSON.parse(JSON.stringify(w));
      let name = w.name + " (copy)", n = 2;
      while (all.some(x => x.name.toLowerCase() === name.toLowerCase())) {
        name = `${w.name} (copy ${n++})`;
      }
      copy.id = "w_" + Date.now();
      copy.name = name;
      SECTIONS.forEach(s => copy[s.key].forEach(it => { it.uid = newUid(); }));
      if (Store.save("workouts", [...all, copy])) drawLibrary();
    } else if (btn.dataset.wact === "delete") {
      if (confirm(`Delete "${w.name}"? This can't be undone.`)) {
        Store.save("workouts", all.filter(x => x.id !== w.id));
        drawLibrary();
      }
    }
  });
  drawLibrary();
}