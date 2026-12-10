// =====================================================
// WORKOUT TEMPLATES
// =====================================================
const TPL_CATEGORIES = [
  "Strength", "Full body", "Boxing", "Conditioning", "Speed and agility",
  "Soccer training", "Warm-up", "Recovery", "Four-square"
];
let tplFilter = { search: "", cat: "All", src: "all" };
const tplCopies = {};   // remembers the library copy made for a template this session

// ---------- Helpers ----------
function uniqueName(base, names) {
  const taken = names.map(n => n.toLowerCase());
  let n = 2, cand = base.slice(0, 60);
  while (taken.includes(cand.toLowerCase())) cand = `${base.slice(0, 54)} (${n++})`;
  return cand;
}
function cloneItems(list) { return (list || []).map(it => ({ ...it, uid: newUid() })); }
function keep(a) { return a.filter(Boolean); }
function tplMk(id, o) {
  const e = getAllExercises().find(x => x.id === id);
  return e ? Object.assign(makeItem(e), o || {}) : null;
}

// ---------- Built-in templates ----------
function builtInTemplates() {
  const m = tplMk;
  const bw = (id, name, category, description, cd, warm, main, cool) => ({
    id: "bt_" + id, kind: "workout", builtIn: true, name, category, description,
    countdownSeconds: cd, warmup: keep(warm), main: keep(main), cooldown: keep(cool)
  });
  const bf = (id, name, description, cd, secs) => ({
    id: "bt_" + id, kind: "fs", builtIn: true, name, category: "Four-square", description,
    countdownSeconds: cd, sections: secs.map(([n, items]) => ({ name: n, items: keep(items) }))
  });

  return [
    bw("push", "Push Day", "Strength", "Chest, shoulders, and triceps.", 5,
      [m("w_cardio"), m("w_arm"), m("w_pullapart")],
      [m("s_bench", { sets: 4, amount: 6, rest: 150 }), m("s_incdb", { rest: 90 }), m("s_ohp", { rest: 90 }),
       m("s_latraise", { rest: 60 }), m("s_pushdown", { rest: 60 })],
      [m("cd_chest"), m("cd_child")]),

    bw("pull", "Pull Day", "Strength", "Back and biceps.", 5,
      [m("w_cardio"), m("w_catcow"), m("w_pullapart")],
      [m("s_deadlift", { rest: 180 }), m("s_pullup", { rest: 120 }), m("s_row", { sets: 4, rest: 90 }),
       m("s_latpd", { rest: 90 }), m("s_facepull", { rest: 60 }), m("s_curl", { rest: 60 })],
      [m("cd_child"), m("cd_hamstring")]),

    bw("legs", "Leg Day", "Strength", "Quads, hamstrings, glutes, and calves.", 5,
      [m("w_cardio"), m("w_bwsquat"), m("w_legswing")],
      [m("s_squat", { rest: 150 }), m("s_rdl", { rest: 120 }), m("s_legpress", { rest: 90 }),
       m("s_lunge", { rest: 90 }), m("s_hipthrust", { rest: 90 }), m("s_calf", { rest: 45 })],
      [m("cd_quad"), m("cd_hamstring"), m("cd_child")]),

    bw("upper", "Upper Body", "Strength", "Chest, back, shoulders, and arms in one session.", 5,
      [m("w_cardio"), m("w_arm"), m("w_pullapart")],
      [m("s_bench", { amount: 8, rest: 120 }), m("s_row", { amount: 8, rest: 120 }), m("s_ohp", { rest: 90 }),
       m("s_latpd", { rest: 90 }), m("s_curl", { rest: 60 }), m("s_pushdown", { rest: 60 })],
      [m("cd_chest"), m("cd_child")]),

    bw("lower", "Lower Body", "Strength", "Squat, hinge, and single-leg work plus core.", 5,
      [m("w_cardio"), m("w_bwsquat"), m("w_legswing")],
      [m("s_squat", { amount: 8, rest: 150 }), m("s_rdl", { rest: 120 }), m("s_lunge", { rest: 90 }),
       m("s_calf", { rest: 45 }), m("s_plank", { rest: 45 })],
      [m("cd_quad"), m("cd_hamstring")]),

    bw("fullbody", "Full Body Basics", "Full body", "Simple full-body session with the big lifts.", 5,
      [m("w_cardio"), m("w_bwsquat")],
      [m("s_squat", { amount: 8, rest: 120 }), m("s_bench", { amount: 8, rest: 120 }),
       m("s_row", { amount: 8, rest: 120 }), m("s_ohp", { amount: 8, rest: 90 }), m("s_plank", { rest: 45 })],
      [m("cd_child")]),

    bw("dbfull", "Dumbbell Full Body", "Full body", "Home-friendly session that needs only dumbbells and a bench.", 5,
      [m("w_cardio", { amount: 180 }), m("w_arm"), m("w_bwsquat")],
      [m("s_goblet", { rest: 90 }), m("s_dbbench", { rest: 90 }), m("s_dbbor", { rest: 90 }),
       m("s_dbrdl", { rest: 90 }), m("s_dbpress", { rest: 75 }), m("s_plank", { rest: 45 })],
      [m("cd_hamstring"), m("cd_chest"), m("cd_child")]),

    bw("bag", "Heavy Bag Rounds", "Boxing", "Wrap your hands and wear bag gloves. Rounds with 1 minute rests.", 10,
      [m("b_wrist"), m("w_arm")],
      [m("b_shadow"), m("b_bag_easy"), m("b_jabcross"), m("b_bag_hard"), m("b_speed")],
      [m("b_cooldown"), m("cd_chest")]),

    bw("shadow", "Shadow Boxing and Footwork", "Boxing", "No bag needed. Technique, movement, and defense.", 10,
      [m("b_wrist"), m("w_arm")],
      [m("b_shadow"), m("b_footwork"), m("b_defense"), m("c_rope")],
      [m("cd_chest"), m("cd_child")]),

    bw("cond", "Conditioning Circuit", "Conditioning", "Heart rate up with rope, rowing, carries, and bodyweight work.", 5,
      [m("w_cardio", { amount: 180 }), m("w_bwsquat")],
      [m("c_rope"), m("c_row", { amount: 180 }), m("c_carry"), m("s_lunge", { rest: 45 }), m("s_pushup", { rest: 45 })],
      [m("cd_quad"), m("cd_hamstring")]),

    bw("speed", "Speed and Agility", "Speed and agility", "Short sprints and footwork. Do the warm-up first.", 5,
      [m("w_cardio", { amount: 240 }), m("w_legswing"), m("w_bwsquat")],
      [m("sp_sprint", { rest: 45 }), m("ag_shuffle", { rest: 45 }), m("c_rope", { rest: 45 }), m("s_lunge", { rest: 45 })],
      [m("cd_quad"), m("cd_hamstring")]),

    bw("soccer", "Soccer Fitness Session", "Soccer training", "Ball work, agility, sprints, and leg strength.", 5,
      [m("w_cardio", { amount: 240 }), m("w_legswing")],
      [m("sc_dribble", { rest: 45 }), m("ag_shuffle", { rest: 45 }), m("sp_sprint", { rest: 45 }),
       m("s_lunge", { rest: 45 }), m("s_plank", { rest: 45 })],
      [m("cd_quad"), m("cd_hamstring")]),

    bw("warmup", "Full Body Warm-up (5 min)", "Warm-up", "A quick warm-up to do before any lifting session.", 3,
      [],
      [m("w_cardio", { amount: 120, rest: 10 }), m("w_arm", { rest: 10 }), m("w_bwsquat", { rest: 10 }),
       m("w_catcow", { rest: 10 }), m("w_pullapart", { rest: 10 }), m("w_legswing", { rest: 10 })],
      []),

    bw("recovery", "Recovery and Mobility", "Recovery", "Easy stretching and foam rolling for a rest day.", 5,
      [],
      [m("r_foam", { rest: 10 }), m("w_catcow", { rest: 10 }), m("cd_hamstring", { rest: 10 }),
       m("cd_quad", { rest: 10 }), m("cd_chest", { rest: 10 }), m("cd_child", { rest: 10 })],
      []),

    bf("fs_lift", "Lifting Four-Square", "Warm-up, lower body, upper body, then core and stretching.", 10, [
      ["Warm-up", [m("w_cardio", { amount: 180 }), m("w_arm"), m("w_bwsquat"), m("w_pullapart")]],
      ["Lower Body", [m("s_squat", { rest: 150 }), m("s_rdl", { rest: 120 }), m("s_calf", { rest: 45 })]],
      ["Upper Body", [m("s_bench", { rest: 120 }), m("s_row", { rest: 90 }), m("s_ohp", { rest: 90 })]],
      ["Core and Cooldown", [m("s_plank", { rest: 45 }), m("s_hangknee", { rest: 45 }), m("cd_hamstring"), m("cd_child")]]
    ]),

    bf("fs_box", "Boxing Four-Square", "Wrap your hands and wear bag gloves. Four stations on the heavy bag.", 10, [
      ["Warm-up", [m("b_wrist"), m("b_shadow", { sets: 2 })]],
      ["Technique", [m("b_jabcross"), m("b_123"), m("b_bag_easy", { sets: 2 })]],
      ["Power and Speed", [m("b_power"), m("b_speed"), m("b_bag_hard", { sets: 2 })]],
      ["Cooldown", [m("b_cooldown"), m("cd_chest")]]
    ]),

    bf("fs_cond", "Conditioning Four-Square", "Warm-up, rope and speed, a bodyweight circuit, and a cooldown.", 10, [
      ["Warm-up", [m("w_cardio", { amount: 180 }), m("w_legswing")]],
      ["Rope and Speed", [m("c_rope"), m("ag_shuffle")]],
      ["Strength Circuit", [m("s_pushup", { rest: 45 }), m("s_lunge", { rest: 45 }), m("s_plank", { rest: 45 })]],
      ["Cooldown", [m("cd_quad"), m("cd_hamstring")]]
    ])
  ];
}

function allTemplates() { return [...builtInTemplates(), ...Store.load("templates", [])]; }
function findTemplate(id) { return allTemplates().find(t => t.id === id); }
function tplStats(t) {
  return t.kind === "fs"
    ? `${fsCount(t)} exercises · ${fsEstimateText(t)}`
    : `${countExercises(t)} exercises · ${estimateText(t)}`;
}

// ---------- Turning a template into a real workout or layout ----------
function tplToWorkout(t, asDraft) {
  const names = Store.load("workouts", []).map(w => w.name);
  return {
    id: asDraft ? null : "w_" + Date.now(),
    name: uniqueName(t.name, names), description: t.description || "", category: t.category,
    countdownSeconds: t.countdownSeconds != null ? t.countdownSeconds : 5, notes: "",
    updatedAt: new Date().toISOString(),
    warmup: cloneItems(t.warmup), main: cloneItems(t.main), cooldown: cloneItems(t.cooldown)
  };
}
function tplToFs(t, asDraft) {
  const names = getFsLayouts().map(l => l.name);
  return {
    id: asDraft ? null : "fs_" + Date.now(),
    name: uniqueName(t.name, names), description: t.description || "",
    countdownSeconds: t.countdownSeconds != null ? t.countdownSeconds : 5,
    updatedAt: new Date().toISOString(),
    sections: t.sections.map(sec => ({ name: sec.name, items: cloneItems(sec.items) }))
  };
}

// Saves a copy to the library once, then reuses it
function tplEnsureCopy(t) {
  const known = tplCopies[t.id];
  if (t.kind === "fs") {
    const all = getFsLayouts();
    if (known && all.some(x => x.id === known)) return known;
    const obj = tplToFs(t, false);
    if (!Store.save("fsLayouts", [...all, obj])) return null;
    tplCopies[t.id] = obj.id;
    showToast("Saved a copy to Four-Square Mode: " + obj.name);
    return obj.id;
  }
  const all = Store.load("workouts", []);
  if (known && all.some(x => x.id === known)) return known;
  const obj = tplToWorkout(t, false);
  if (!Store.save("workouts", [...all, obj])) return null;
  tplCopies[t.id] = obj.id;
  showToast("Saved a copy to your Workout Library: " + obj.name);
  return obj.id;
}

function tplCustomize(t) {
  if (t.kind === "fs") { fsDraft = tplToFs(t, true); location.hash = "foursquare"; }
  else { draft = tplToWorkout(t, true); location.hash = "create"; }
}
function tplStart(t) {
  const id = tplEnsureCopy(t);
  if (!id) return;
  if (t.kind === "fs") startFourSquare(id); else startWorkout(id);
}
function tplSchedule(t) {
  const id = tplEnsureCopy(t);
  if (id) openScheduleModal({ value: (t.kind === "fs" ? "fs:" : "workout:") + id, date: todayStr() });
}

function tplDuplicate(t) {
  const mine = Store.load("templates", []);
  const copy = JSON.parse(JSON.stringify(t));
  copy.id = "t_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  copy.builtIn = false;
  copy.name = uniqueName(t.name + (t.builtIn ? "" : " (copy)"), mine.map(x => x.name));
  if (copy.kind === "fs") copy.sections.forEach(sec => { sec.items = cloneItems(sec.items); });
  else ["warmup", "main", "cooldown"].forEach(k => { copy[k] = cloneItems(copy[k]); });
  if (Store.save("templates", [...mine, copy])) {
    showToast(`Saved "${copy.name}" to My templates.`);
    if (document.getElementById("tplList")) drawTplList();
  }
}

function saveAsTemplate(kind, id) {
  const src = kind === "fs"
    ? getFsLayouts().find(x => x.id === id)
    : Store.load("workouts", []).find(x => x.id === id);
  if (!src) return;
  const mine = Store.load("templates", []);
  const name = uniqueName(src.name, mine.map(x => x.name));
  const t = kind === "fs"
    ? { id: "t_" + Date.now(), kind: "fs", builtIn: false, name, category: "Four-square",
        description: src.description || "", countdownSeconds: src.countdownSeconds,
        sections: src.sections.map(sec => ({ name: sec.name, items: cloneItems(sec.items) })) }
    : { id: "t_" + Date.now(), kind: "workout", builtIn: false, name, category: src.category,
        description: src.description || "", countdownSeconds: src.countdownSeconds,
        warmup: cloneItems(src.warmup), main: cloneItems(src.main), cooldown: cloneItems(src.cooldown) };
  if (Store.save("templates", [...mine, t])) showToast(`Saved "${name}" to Templates → My templates.`);
}

// "Save as template" buttons on library cards
document.addEventListener("click", e => {
  const b = e.target.closest("[data-totemplate]");
  if (!b) return;
  const v = b.dataset.totemplate, i = v.indexOf(":");
  saveAsTemplate(v.slice(0, i), v.slice(i + 1));
});

// =====================================================
// PAGE
// =====================================================
function renderTemplates() {
  return `
    <h1 class="page-title">Workout Templates</h1>
    <p class="page-sub">Ready-made starting points. Customize everything before you start.</p>
    <div class="toolbar">
      <input type="search" id="tplSearch" class="input" placeholder="Search templates..." value="${esc(tplFilter.search)}">
      <select id="tplCat" class="input">
        <option value="All">All categories</option>
        ${optionsHTML(TPL_CATEGORIES, tplFilter.cat)}
      </select>
      <select id="tplSrc" class="input">
        <option value="all" ${tplFilter.src === "all" ? "selected" : ""}>All templates</option>
        <option value="builtin" ${tplFilter.src === "builtin" ? "selected" : ""}>Built-in</option>
        <option value="mine" ${tplFilter.src === "mine" ? "selected" : ""}>My templates</option>
      </select>
    </div>
    <div id="tplList"></div>`;
}

function tplCardHTML(t) {
  const tag = t.builtIn
    ? `<span class="badge">Built-in</span>`
    : `<span class="badge badge-accent">My template</span>`;
  return `
    <div class="card ex-card" data-tid="${t.id}">
      <div class="ex-top"><h3>${t.kind === "fs" ? "▦ " : ""}${esc(t.name)}</h3>${tag}</div>
      <div class="ex-tags"><span class="badge">${esc(t.category)}</span></div>
      <div class="ex-target">${tplStats(t)}</div>
      ${t.description ? `<p class="ex-instr">${esc(t.description)}</p>` : ""}
      <div class="ex-actions">
        <button class="btn btn-ghost" data-tact="preview">Preview</button>
        <button class="btn btn-ghost" data-tact="customize">✎ Customize</button>
        <button class="btn btn-primary" data-tact="start">▶ Start</button>
      </div>
      <div class="ex-actions">
        <button class="btn btn-ghost" data-tact="schedule">📅 Schedule</button>
        <button class="btn btn-ghost" data-tact="dup">${t.builtIn ? "Save a copy" : "Duplicate"}</button>
        ${t.builtIn ? "" : `<button class="btn btn-danger" data-tact="delete">Delete</button>`}
      </div>
    </div>`;
}

function drawTplList() {
  const q = tplFilter.search.trim().toLowerCase();
  const all = allTemplates();
  const list = all.filter(t =>
    (tplFilter.cat === "All" || t.category === tplFilter.cat) &&
    (tplFilter.src === "all" || (tplFilter.src === "builtin") === t.builtIn) &&
    (!q || [t.name, t.category, t.description || ""].join(" ").toLowerCase().includes(q)));
  const box = document.getElementById("tplList");
  if (!list.length) {
    const noMine = tplFilter.src === "mine" && !Store.load("templates", []).length;
    box.innerHTML = `<div class="card big-empty"><div class="empty">
      <div class="empty-icon">${noMine ? "🧩" : "🔍"}</div>
      <h3>${noMine ? "No personal templates yet" : "No templates found"}</h3>
      ${noMine
        ? "Tap <strong>Save a copy</strong> on a built-in template, or use <strong>💾 Save as template</strong> on a workout in your Workout Library."
        : "Try a different search, category, or source."}</div></div>`;
    return;
  }
  box.innerHTML = `<div class="grid">${list.map(tplCardHTML).join("")}</div>`;
}

function tplRun(act, t) {
  if (act === "preview") openTplPreview(t);
  else if (act === "customize") tplCustomize(t);
  else if (act === "start") tplStart(t);
  else if (act === "schedule") tplSchedule(t);
  else if (act === "dup") tplDuplicate(t);
  else if (act === "delete") {
    if (!t.builtIn && confirm(`Delete "${t.name}"? This can't be undone.`)) {
      Store.save("templates", Store.load("templates", []).filter(x => x.id !== t.id));
      drawTplList();
    }
  }
}

function initTemplates() {
  document.getElementById("tplSearch").addEventListener("input", e => { tplFilter.search = e.target.value; drawTplList(); });
  document.getElementById("tplCat").addEventListener("change", e => { tplFilter.cat = e.target.value; drawTplList(); });
  document.getElementById("tplSrc").addEventListener("change", e => { tplFilter.src = e.target.value; drawTplList(); });
  document.getElementById("tplList").addEventListener("click", e => {
    const b = e.target.closest("[data-tact]");
    if (!b) return;
    const t = findTemplate(b.closest("[data-tid]").dataset.tid);
    if (t) tplRun(b.dataset.tact, t);
  });
  drawTplList();
}

// ---------- Preview pop-up ----------
function tplBodyHTML(t) {
  if (t.kind === "fs") {
    return t.sections.map((sec, i) => `
      <div class="lv-group"><h4>${i + 1}. ${esc(sec.name)}</h4><ul class="lv-list">
        ${sec.items.map(it => `<li><span>${esc(it.name)}</span><span class="muted">${it.sets} × ${esc(plannedText(it))}</span></li>`).join("")}
      </ul></div>`).join("");
  }
  return SECTIONS.map(sec => {
    const list = t[sec.key] || [];
    if (!list.length) return "";
    return `<div class="lv-group"><h4>${sec.icon} ${sec.label}</h4><ul class="lv-list">
      ${list.map(it => `<li><span>${esc(it.name)}</span><span class="muted">${it.sets} × ${esc(plannedText(it))}</span></li>`).join("")}
    </ul></div>`;
  }).join("");
}

function openTplPreview(t) {
  const overlay = document.createElement("div");
  overlay.className = "modal";
  overlay.innerHTML = `
    <div class="modal-panel">
      <span class="badge ${t.builtIn ? "" : "badge-accent"}">${t.builtIn ? "Built-in" : "My template"}</span>
      <h2 style="margin-top:8px">${t.kind === "fs" ? "▦ " : ""}${esc(t.name)}</h2>
      <p class="muted" style="margin-bottom:12px">${esc(t.category)} · ${tplStats(t)}</p>
      ${t.description ? `<p style="margin-bottom:14px">${esc(t.description)}</p>` : ""}
      ${tplBodyHTML(t)}
      <p class="muted" style="font-size:13px;margin:10px 0">This is a starting point. Use <strong>Customize</strong> to change anything, including adding your weights.</p>
      <div class="lv-endbtns">
        <button class="btn btn-primary" data-tp="start">▶ Start</button>
        <button class="btn" data-tp="customize">✎ Customize</button>
        <button class="btn" data-tp="schedule">📅 Schedule</button>
        <button class="btn btn-ghost" data-tp="close">Close</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", e => {
    if (e.target === overlay) { overlay.remove(); return; }
    const b = e.target.closest("[data-tp]");
    if (!b) return;
    overlay.remove();
    if (b.dataset.tp !== "close") tplRun(b.dataset.tp, t);
  });
}

// ---------- Dashboard card ----------
function templatesCardHTML() {
  const mine = Store.load("templates", []).slice(-4).reverse();
  if (!mine.length) {
    return emptyCard("Saved templates", "🧩",
      `You haven't saved any templates yet.<br>Browse the <a href="#templates" style="color:var(--accent)">built-in ones</a>.`);
  }
  return `<div class="card"><h3>Saved templates</h3>
    ${mine.map(t => `
      <div class="qs-row">
        <div>
          <div class="picker-name">${t.kind === "fs" ? "▦ " : ""}${esc(t.name)}</div>
          <div class="muted picker-sub">${esc(t.category)}</div>
        </div>
      </div>`).join("")}
    <div style="margin-top:12px"><a class="btn btn-ghost" href="#templates">Browse templates</a></div>
  </div>`;
}