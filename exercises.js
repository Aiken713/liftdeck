const EXERCISE_CATEGORIES = [
  "Warm-up", "Strength", "Conditioning", "Boxing", "Speed",
  "Agility", "Soccer training", "Recovery", "Cooldown"
];
const MUSCLE_GROUPS = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core", "Full body", "Other"];

let exFilter = { search: "", category: "All" };

// ---------- Helpers ----------
function getAllExercises() {
  return [...STARTER_EXERCISES, ...Store.load("customExercises", [])];
}

function fmtSeconds(s) {
  if (s >= 60 && s % 60 === 0) return (s / 60) + " min";
  if (s >= 60) return Math.floor(s / 60) + "m " + (s % 60) + "s";
  return s + "s";
}

function targetText(e) {
  return e.type === "time"
    ? `${e.sets} × ${fmtSeconds(e.amount)}`
    : `${e.sets} × ${e.amount} reps`;
}

function optionsHTML(list, selected) {
  return list.map(v =>
    `<option value="${escapeHTML(v)}" ${v === selected ? "selected" : ""}>${escapeHTML(v)}</option>`
  ).join("");
}

// ---------- Page ----------
function renderExercises() {
  return `
    <h1 class="page-title">Exercise Library</h1>
    <p class="page-sub">Search the built-in exercises or add your own.</p>
    <div class="toolbar">
      <input type="search" id="exSearch" class="input" placeholder="Search exercises..." value="${escapeHTML(exFilter.search)}">
      <select id="exCategory" class="input">
        <option value="All">All categories</option>
        ${optionsHTML(EXERCISE_CATEGORIES, exFilter.category)}
      </select>
      <button class="btn btn-primary" id="exAdd">+ Add Custom Exercise</button>
    </div>
    <div id="exList"></div>`;
}

function exerciseCardHTML(e) {
  const actions = e.builtIn ? "" : `
    <div class="ex-actions">
      <button class="btn btn-ghost" data-action="edit" data-id="${e.id}">Edit</button>
      <button class="btn btn-danger" data-action="delete" data-id="${e.id}">Delete</button>
    </div>`;
  const notes = e.notes ? `<p class="ex-notes">📝 ${escapeHTML(e.notes)}</p>` : "";
  return `
    <div class="card ex-card">
      <div class="ex-top">
        <h3>${escapeHTML(e.name)}</h3>
        <span class="badge ${e.builtIn ? "" : "badge-accent"}">${e.builtIn ? "Built-in" : "Custom"}</span>
      </div>
      <div class="ex-tags">
        <span class="badge">${escapeHTML(e.category)}</span>
        <span class="badge">${escapeHTML(e.group)}</span>
      </div>
      <div class="ex-target">${targetText(e)} <span class="muted">· rest ${fmtSeconds(e.restSeconds)}</span></div>
      <p class="ex-instr">${escapeHTML(e.instructions || "No instructions yet.")}</p>
      ${notes}
      ${actions}
    </div>`;
}

function drawExerciseList() {
  const q = exFilter.search.trim().toLowerCase();
  const list = getAllExercises().filter(e =>
    (exFilter.category === "All" || e.category === exFilter.category) &&
    (!q || e.name.toLowerCase().includes(q) || e.group.toLowerCase().includes(q))
  );
  const box = document.getElementById("exList");
  if (!list.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty">
      <div class="empty-icon">🔍</div><h3>No exercises found</h3>
      Try a different search or category, or add your own exercise.</div></div>`;
    return;
  }
  box.innerHTML = `<div class="grid">${list.map(exerciseCardHTML).join("")}</div>`;
}

function initExercises() {
  document.getElementById("exSearch").addEventListener("input", e => {
    exFilter.search = e.target.value;
    drawExerciseList();
  });
  document.getElementById("exCategory").addEventListener("change", e => {
    exFilter.category = e.target.value;
    drawExerciseList();
  });
  document.getElementById("exAdd").addEventListener("click", () => openExerciseForm(null));
  document.getElementById("exList").addEventListener("click", e => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const custom = Store.load("customExercises", []);
    const item = custom.find(x => x.id === btn.dataset.id);
    if (!item) return;
    if (btn.dataset.action === "edit") openExerciseForm(item);
    if (btn.dataset.action === "delete" && confirm(`Delete "${item.name}"?`)) {
      Store.save("customExercises", custom.filter(x => x.id !== item.id));
      drawExerciseList();
    }
  });
  drawExerciseList();
}

// ---------- Add / edit form ----------
function openExerciseForm(existing) {
  const e = existing || {
    name: "", category: "Strength", group: "Other", type: "reps",
    sets: 3, amount: 8, restSeconds: 120, instructions: "", notes: ""
  };

  const overlay = document.createElement("div");
  overlay.className = "modal";
  overlay.innerHTML = `
    <form class="modal-panel" id="exForm" novalidate>
      <h2>${existing ? "Edit exercise" : "Add custom exercise"}</h2>

      <label>Name
        <input class="input" id="fName" maxlength="60" value="${escapeHTML(e.name)}">
      </label>

      <div class="row2">
        <label>Category
          <select class="input" id="fCategory">${optionsHTML(EXERCISE_CATEGORIES, e.category)}</select>
        </label>
        <label>Muscle group
          <select class="input" id="fGroup">${optionsHTML(MUSCLE_GROUPS, e.group)}</select>
        </label>
      </div>

      <div class="row2">
        <label>Measured by
          <select class="input" id="fType">
            <option value="reps" ${e.type === "reps" ? "selected" : ""}>Reps</option>
            <option value="time" ${e.type === "time" ? "selected" : ""}>Time (seconds)</option>
          </select>
        </label>
        <label><span id="fAmountLabel">${e.type === "time" ? "Seconds" : "Reps"}</span>
          <input class="input" id="fAmount" type="number" min="1" max="3600" value="${e.amount}">
        </label>
      </div>

      <div class="row2">
        <label>Sets
          <input class="input" id="fSets" type="number" min="1" max="20" value="${e.sets}">
        </label>
        <label>Rest (seconds)
          <input class="input" id="fRest" type="number" min="0" max="600" value="${e.restSeconds}">
        </label>
      </div>

      <label>Instructions
        <textarea class="input" id="fInstr" rows="3" maxlength="500">${escapeHTML(e.instructions)}</textarea>
      </label>
      <label>Personal notes
        <textarea class="input" id="fNotes" rows="2" maxlength="300">${escapeHTML(e.notes)}</textarea>
      </label>

      <div class="form-error" id="fError" hidden></div>
      <div class="modal-buttons">
        <button type="button" class="btn btn-ghost" id="fCancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save exercise</button>
      </div>
    </form>`;
  document.body.appendChild(overlay);

  const $ = id => overlay.querySelector("#" + id);
  const close = () => overlay.remove();

  $("fType").addEventListener("change", () => {
    $("fAmountLabel").textContent = $("fType").value === "time" ? "Seconds" : "Reps";
  });
  $("fCancel").addEventListener("click", close);
  overlay.addEventListener("click", ev => { if (ev.target === overlay) close(); });

  $("exForm").addEventListener("submit", ev => {
    ev.preventDefault();
    const name = $("fName").value.trim();
    const amount = Number($("fAmount").value);
    const sets = Number($("fSets").value);
    const rest = Number($("fRest").value);
    const type = $("fType").value;
    const custom = Store.load("customExercises", []);

    let error = "";
    if (!name) error = "Please enter a name.";
    else if (getAllExercises().some(x => x.name.toLowerCase() === name.toLowerCase() && (!existing || x.id !== existing.id)))
      error = "An exercise with that name already exists.";
    else if (!Number.isInteger(sets) || sets < 1 || sets > 20) error = "Sets must be a whole number from 1 to 20.";
    else if (!Number.isInteger(amount) || amount < 1 || amount > (type === "time" ? 3600 : 999))
      error = type === "time" ? "Seconds must be from 1 to 3600." : "Reps must be from 1 to 999.";
    else if (!Number.isInteger(rest) || rest < 0 || rest > 600) error = "Rest must be from 0 to 600 seconds.";

    if (error) {
      $("fError").textContent = error;
      $("fError").hidden = false;
      return;
    }

    const saved = {
      id: existing ? existing.id : "c_" + Date.now(),
      name, category: $("fCategory").value, group: $("fGroup").value,
      type, sets, amount, restSeconds: rest,
      instructions: $("fInstr").value.trim(), notes: $("fNotes").value.trim(),
      builtIn: false
    };
    const updated = existing
      ? custom.map(x => (x.id === saved.id ? saved : x))
      : [...custom, saved];

    if (Store.save("customExercises", updated)) {
      close();
      drawExerciseList();
    }
  });

  $("fName").focus();
}