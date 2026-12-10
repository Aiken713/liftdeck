// =====================================================
// WORKOUT GENERATOR
// =====================================================

// ---- Extra built-in exercises (so dumbbell-only and bodyweight workouts have variety)
STARTER_EXERCISES.push(
  ex("s_pushup", "Push-Up", "Strength", "Chest", "reps", 3, 12, "Hands under your shoulders, body in a straight line. Lower your chest to just above the floor, then press up. Drop to your knees if you need to."),
  ex("s_goblet", "Goblet Squat", "Strength", "Legs", "reps", 3, 10, "Hold one dumbbell at your chest. Sit down between your knees with your chest up, then stand tall."),
  ex("s_dbpress", "Dumbbell Shoulder Press", "Strength", "Shoulders", "reps", 3, 10, "Dumbbells at shoulder height, core tight. Press overhead until your arms are straight, then lower with control."),
  ex("s_dbbench", "Dumbbell Bench Press", "Strength", "Chest", "reps", 3, 10, "Lie on a bench with a dumbbell in each hand. Lower to the sides of your chest and press back up."),
  ex("s_dbrdl", "Dumbbell Romanian Deadlift", "Strength", "Legs", "reps", 3, 10, "Soft knees, dumbbells in front of your thighs. Push your hips back and slide the weights down your legs, then stand up."),
  ex("s_dbbor", "Dumbbell Bent-Over Row", "Strength", "Back", "reps", 3, 10, "Hinge forward with a flat back and a dumbbell in each hand. Pull your elbows back toward your hips, then lower."),
  ex("s_dbtri", "Overhead Triceps Extension", "Strength", "Arms", "reps", 3, 12, "Hold one dumbbell overhead with both hands. Lower it behind your head by bending your elbows, then straighten your arms."),
  ex("s_bridge", "Glute Bridge", "Strength", "Legs", "reps", 3, 12, "Lie on your back with knees bent. Drive your hips up, squeeze your glutes at the top, and lower slowly.")
);

// ---- Equipment
const GEN_TIMES = [15, 20, 30, 45, 60, 75, 90];
const GEN_EQUIP = [
  ["barbell", "Barbell, plates & rack"], ["bench", "Bench"], ["dumbbells", "Dumbbells"],
  ["machines", "Cable / machines (leg press, pulldown...)"], ["pullup", "Pull-up bar"],
  ["bands", "Resistance band"], ["cardio", "Rower or bike"], ["rope", "Jump rope"],
  ["bag", "Heavy bag & gloves"], ["cones", "Cones"], ["roller", "Foam roller"]
];
// Presets fill the lifting equipment. The heavy bag and cones are left as you set them.
const GEN_PRESETS = {
  full: ["barbell", "bench", "dumbbells", "machines", "pullup", "bands", "cardio", "rope", "roller"],
  home: ["barbell", "bench", "dumbbells", "pullup", "bands", "rope"],
  dumbbells: ["dumbbells"],
  body: []
};
const GEN_DEFAULTS = {
  category: "Strength", focus: "surprise", goal: "muscle", difficulty: "intermediate",
  time: 45, count: "auto", exType: "reps", order: "classic",
  warmup: true, cooldown: true,
  equip: ["barbell", "bench", "dumbbells", "machines", "pullup", "bands", "cardio", "rope", "bag"]
};

// ---- Strength exercise info. req = equipment needed, pat = movement type,
// role: c = main lift, a = accessory, noTime = never turned into a timed set (safety)
const GEN = {
  s_squat:    { req: ["barbell"], pat: "squat", role: "c", noTime: true },
  s_goblet:   { req: ["dumbbells"], pat: "squat", role: "c" },
  s_legpress: { req: ["machines"], pat: "squat", role: "a" },
  w_bwsquat:  { req: [], pat: "squat", role: "a" },
  s_deadlift: { req: ["barbell"], pat: "hinge", role: "c", noTime: true },
  s_rdl:      { req: ["barbell"], pat: "hinge", role: "c", noTime: true },
  s_dbrdl:    { req: ["dumbbells"], pat: "hinge", role: "c", noTime: true },
  s_bridge:   { req: [], pat: "glute", role: "a" },
  s_hipthrust:{ req: ["barbell", "bench"], pat: "glute", role: "a" },
  s_lunge:    { req: [], pat: "lunge", role: "a" },
  s_calf:     { req: [], pat: "calf", role: "a" },
  s_bench:    { req: ["barbell", "bench"], pat: "hpush", role: "c", noTime: true },
  s_dbbench:  { req: ["dumbbells", "bench"], pat: "hpush", role: "c", noTime: true },
  s_incdb:    { req: ["dumbbells", "bench"], pat: "hpush", role: "a" },
  s_pushup:   { req: [], pat: "hpush", role: "a" },
  s_ohp:      { req: ["barbell"], pat: "vpush", role: "c", noTime: true },
  s_dbpress:  { req: ["dumbbells"], pat: "vpush", role: "c" },
  s_latraise: { req: ["dumbbells"], pat: "delts", role: "a" },
  s_row:      { req: ["barbell"], pat: "hpull", role: "c", noTime: true },
  s_dbrow:    { req: ["dumbbells", "bench"], pat: "hpull", role: "a" },
  s_dbbor:    { req: ["dumbbells"], pat: "hpull", role: "a" },
  s_pullup:   { req: ["pullup"], pat: "vpull", role: "c", noTime: true },
  s_latpd:    { req: ["machines"], pat: "vpull", role: "a" },
  s_facepull: { req: ["machines"], pat: "rear", role: "a" },
  s_curl:     { req: ["dumbbells"], pat: "biceps", role: "a" },
  s_pushdown: { req: ["machines"], pat: "triceps", role: "a" },
  s_dbtri:    { req: ["dumbbells"], pat: "triceps", role: "a" },
  s_plank:    { req: [], pat: "core", role: "a" },
  s_hangknee: { req: ["pullup"], pat: "core", role: "a" }
};

// Equipment for everything that is not a strength exercise (anything not listed needs nothing)
const GEN_REQ = {
  w_cardio: ["cardio"], w_pullapart: ["bands"], c_row: ["cardio"], c_rope: ["rope"],
  c_carry: ["dumbbells"], ag_shuffle: ["cones"], r_foam: ["roller"],
  b_jabcross: ["bag"], b_123: ["bag"], b_body: ["bag"], b_power: ["bag"],
  b_speed: ["bag"], b_bag_easy: ["bag"], b_bag_hard: ["bag"], b_cooldown: ["bag"]
};

// Which movements each focus covers, in priority order
const GEN_SLOTS = {
  push:  ["hpush", "vpush", "hpush", "delts", "triceps", "hpush", "core"],
  pull:  ["vpull", "hpull", "hinge", "hpull", "rear", "biceps", "core"],
  legs:  ["squat", "hinge", "squat", "lunge", "glute", "calf", "core"],
  upper: ["hpush", "hpull", "vpush", "vpull", "biceps", "triceps", "delts", "rear"],
  lower: ["squat", "hinge", "lunge", "glute", "squat", "calf", "core"],
  full:  ["squat", "hpush", "hpull", "hinge", "vpush", "vpull", "core", "lunge"]
};
const GEN_FAMILY = {
  squat: "lower", hinge: "lower", lunge: "lower", glute: "lower", calf: "lower",
  hpush: "push", vpush: "push", delts: "push", triceps: "push",
  hpull: "pull", vpull: "pull", rear: "pull", biceps: "pull", core: "core"
};
const GEN_WARM = {
  push:   ["w_cardio", "w_arm", "w_pullapart", "w_catcow"],
  upper:  ["w_cardio", "w_arm", "w_pullapart", "w_catcow"],
  pull:   ["w_cardio", "w_catcow", "w_pullapart", "w_arm"],
  legs:   ["w_cardio", "w_legswing", "w_bwsquat", "w_catcow"],
  lower:  ["w_cardio", "w_legswing", "w_bwsquat", "w_catcow"],
  full:   ["w_cardio", "w_arm", "w_bwsquat", "w_legswing"],
  boxing: ["w_cardio", "b_wrist", "w_arm"],
  cond:   ["w_cardio", "w_arm", "w_bwsquat", "w_legswing"]
};
const GEN_COOL = {
  push:   ["cd_chest", "cd_child", "cd_hamstring"],
  upper:  ["cd_chest", "cd_child", "cd_hamstring"],
  pull:   ["cd_child", "cd_hamstring", "cd_chest"],
  legs:   ["cd_quad", "cd_hamstring", "cd_child"],
  lower:  ["cd_quad", "cd_hamstring", "cd_child"],
  full:   ["cd_hamstring", "cd_chest", "cd_child"],
  boxing: ["b_cooldown", "cd_chest", "cd_child"],
  cond:   ["cd_quad", "cd_hamstring", "cd_child"]
};
const GEN_FOCUS_NAMES = {
  push: "Push Day", pull: "Pull Day", legs: "Leg Day",
  upper: "Upper Body", lower: "Lower Body", full: "Full Body"
};
const GEN_CATEGORY = {
  "Strength": "Strength", "Full body": "Full body", "Boxing": "Boxing",
  "Conditioning": "Conditioning", "Recovery": "Recovery"
};

let genState = null;   // the workout currently generated (kept in memory only)
let genMixCount = 0;

// ---------- Small helpers ----------
function reqOf(id) { return GEN[id] ? GEN[id].req : (GEN_REQ[id] || []); }
function equipOK(req, have) { return req.every(r => have.includes(r)); }
function genEx(id) { return getAllExercises().find(e => e.id === id); }
function genRnd(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function genShuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function round5(n) { return Math.max(5, Math.round(n / 5) * 5); }
function genCount(w) { return w.warmup.length + w.main.length + w.cooldown.length; }

function genFocusKey(o) {
  if (o.category === "Strength") return o.focus === "surprise" ? genRnd(Object.keys(GEN_FOCUS_NAMES)) : o.focus;
  if (o.category === "Full body") return "full";
  if (o.category === "Boxing") return "boxing";
  if (o.category === "Conditioning") return "cond";
  return "rec";
}

// ---------- Exercise pools ----------
function genWarmList(o) { return (GEN_WARM[o.focusKey] || []).filter(id => equipOK(reqOf(id), o.equip)); }
function genCoolList(o) { return (GEN_COOL[o.focusKey] || []).filter(id => equipOK(reqOf(id), o.equip)); }
function genWarmIds(o) { return genWarmList(o).slice(0, o.time <= 20 ? 2 : 3); }
function genCoolIds(o) { return genCoolList(o).slice(0, o.time <= 20 ? 1 : (o.time >= 60 ? 3 : 2)); }

function genBoxIds(o) {
  let ids;
  if (o.equip.includes("bag")) {
    ids = [
      ...genShuffle(["b_jabcross", "b_123", "b_body"]),
      ...genShuffle(["b_bag_easy", "b_power", "b_speed"]),
      ...genShuffle(["b_bag_hard", "b_footwork", "b_defense", "b_shadow"])
    ];
  } else {
    ids = genShuffle(["b_shadow", "b_footwork", "b_defense", "c_rope", "s_plank", "s_lunge"]);
  }
  if (o.difficulty === "beginner") ids = ids.filter(id => !["b_bag_hard", "b_power"].includes(id));
  return ids.filter(id => equipOK(reqOf(id), o.equip));
}
function genCondIds(o) {
  const ids = ["c_row", "c_rope", "c_carry", "ag_shuffle", "b_shadow", "s_lunge", "s_plank", "s_pushup", "b_bag_easy", "b_speed"];
  if (o.warmup && o.difficulty !== "beginner") ids.push("sp_sprint"); // sprints only after a warm-up
  return genShuffle(ids).filter(id => equipOK(reqOf(id), o.equip));
}
function genRecIds(o) {
  return genShuffle(["cd_child", "cd_hamstring", "cd_quad", "cd_chest", "w_catcow", "w_legswing", "r_foam"])
    .filter(id => equipOK(reqOf(id), o.equip));
}
function genStrengthIds(pat, o) {
  return Object.keys(GEN).filter(id =>
    GEN[id].pat === pat && equipOK(GEN[id].req, o.equip) &&
    !(o.exType === "time" && GEN[id].noTime));
}

// Candidate exercises for a "replace" click
function genCandidates(pat, pool, o) {
  if (pool === "warm") return genWarmList(o);
  if (pool === "cool") return genCoolList(o);
  if (pat === "box") return genBoxIds(o);
  if (pat === "cond") return genCondIds(o);
  if (pat === "rec") return genRecIds(o);
  return genStrengthIds(pat, o);
}

// ---------- Strength selection and ordering ----------
function genStrengthSeq(o, usedSet) {
  const slots = GEN_SLOTS[o.focusKey] || GEN_SLOTS.full;
  const used = new Set(usedSet), seen = {}, picked = [];
  const avail = id => !used.has(id) && genEx(id);

  slots.forEach(pat => {
    const all = genStrengthIds(pat, o).filter(avail);
    if (!all.length) return;
    const want = (seen[pat] || 0) === 0 ? "c" : "a";   // first of a movement: a main lift
    const pref = all.filter(id => GEN[id].role === want);
    const id = genRnd(pref.length ? pref : all);
    used.add(id); seen[pat] = (seen[pat] || 0) + 1;
    picked.push({ id, pat });
  });

  const pats = [...new Set(slots)];
  genShuffle(Object.keys(GEN)).forEach(id => {
    if (picked.length >= 12) return;
    if (pats.includes(GEN[id].pat) && equipOK(GEN[id].req, o.equip) &&
        !(o.exType === "time" && GEN[id].noTime) && avail(id)) {
      used.add(id); picked.push({ id, pat: GEN[id].pat });
    }
  });
  return picked;
}

function genOrder(picked, o) {
  const rank = p => GEN[p.id].pat === "core" ? 2 : (GEN[p.id].role === "c" ? 0 : 1);
  if (o.order === "alternate") {
    const q = { lower: [], push: [], pull: [], core: [] };
    picked.forEach(p => q[GEN_FAMILY[p.pat] || "core"].push(p));
    Object.values(q).forEach(list => list.sort((a, b) => rank(a) - rank(b)));
    const out = [];
    let more = true;
    while (more) {
      more = false;
      ["lower", "push", "pull", "core"].forEach(f => {
        if (q[f].length) { out.push(q[f].shift()); more = true; }
      });
    }
    return out;
  }
  return picked.slice().sort((a, b) => rank(a) - rank(b));
}

// ---------- Building one exercise (sets, reps, rest) ----------
function genBuild(id, pool, pat, o) {
  const e = genEx(id);
  if (!e) return null;
  const it = makeItem(e);
  it.weight = "";                       // never guess a weight
  it._g = { pat, pool };
  if (pool === "warm") {
    it.rest = 10;
    if (it.type === "time") { it.sets = 1; it.amount = Math.min(it.amount, id === "w_cardio" ? 180 : 90); }
    else it.sets = Math.min(it.sets, 2);
  } else if (pool === "cool") {
    it.rest = 10;
  } else if (pat === "box") {
    genBoxScheme(it, e, o.difficulty);
  } else if (pat === "cond") {
    genCondScheme(it, e, o.difficulty);
  } else if (pat === "rec") {
    it.rest = 5;
  } else {
    genStrengthScheme(it, e, o);
  }
  return it;
}

function genBoxScheme(it, e, d) {
  if (!e.id.startsWith("b_")) { genCondScheme(it, e, d); return; }
  if (e.amount >= 60) {                // a boxing round
    it.sets = d === "beginner" ? 2 : d === "advanced" ? 4 : 3;
    if (d === "beginner") it.amount = Math.min(e.amount, 120);
    it.rest = d === "advanced" ? 45 : 60;
  } else if (d === "beginner") {       // short burst
    it.sets = Math.max(3, Math.round(e.sets * 0.6));
  }
}

function genCondScheme(it, e, d) {
  const f = d === "beginner" ? 0.75 : d === "advanced" ? 1.25 : 1;
  const rest = d === "beginner" ? 45 : d === "advanced" ? 20 : 30;
  const sets = d === "beginner" ? 2 : d === "advanced" ? 4 : 3;
  if (e.id === "sp_sprint") { it.sets = 1; it.amount = d === "advanced" ? 8 : 6; it.rest = 0; return; }
  if (e.type === "time") {
    if (e.sets === 1) { it.sets = 1; it.amount = round5(e.amount * f); it.rest = 0; }
    else { it.sets = sets; it.amount = round5(e.amount * f); it.rest = rest; }
  } else { it.sets = sets; it.rest = rest; }
}

function genStrengthScheme(it, e, o) {
  const m = GEN[e.id] || { role: "a", req: [] };
  const d = o.difficulty, goal = o.goal;

  if (e.type === "time") {             // planks and other held exercises
    it.sets = d === "beginner" ? 2 : 3;
    it.amount = round5(e.amount * (d === "beginner" ? 0.7 : d === "advanced" ? 1.3 : 1));
    it.rest = 45;
    return;
  }

  let sets, reps, rest;
  if (m.role === "c") {
    if (goal === "strength") { sets = 4; reps = 5; rest = 180; }
    else if (goal === "muscle") { sets = 4; reps = 8; rest = 120; }
    else { sets = 3; reps = 12; rest = 75; }
    if (d === "beginner") { sets = Math.min(sets, 3); rest = Math.max(60, rest - 30); }
    if (d === "advanced" && sets < 5) sets += 1;
  } else {
    if (goal === "strength") { sets = 3; reps = 8; rest = 90; }
    else if (goal === "muscle") { sets = 3; reps = 12; rest = 75; }
    else { sets = 3; reps = 15; rest = 45; }
    if (d === "beginner") sets = 2;
    if (d === "advanced" && goal === "muscle") sets = 4;
  }
  if (m.req.length === 0) reps = Math.max(reps, 10);   // bodyweight moves need more reps
  sets = Math.min(sets, 5);

  // Timed sets: only for exercises that are safe to do against a clock
  let convert = false;
  if (!m.noTime) {
    if (o.exType === "time") convert = true;
    else if (o.exType === "mix" && m.role === "a") convert = (genMixCount++ % 2 === 0);
  }
  if (convert) {
    it.type = "time";
    it.amount = d === "beginner" ? 30 : d === "advanced" ? 45 : 40;
    it.sets = d === "beginner" ? 2 : 3;
    it.rest = d === "beginner" ? 40 : 30;
    it.notes = "Timed set: use a light weight and work with good form until the timer ends. Stop early if your form slips or anything hurts.";
    return;
  }
  it.sets = sets; it.amount = reps; it.rest = rest;
}

// ---------- Putting a whole workout together ----------
function genAssemble(o) {
  const w = {
    id: null, name: "", description: "", category: GEN_CATEGORY[o.category],
    countdownSeconds: 5, notes: "", warmup: [], main: [], cooldown: []
  };
  const used = new Set();
  const noWC = o.category === "Recovery";
  if (o.warmup && !noWC) genWarmIds(o).forEach(id => { used.add(id); w.warmup.push(genBuild(id, "warm", "warm", o)); });
  if (o.cooldown && !noWC) genCoolIds(o).forEach(id => { used.add(id); w.cooldown.push(genBuild(id, "cool", "cool", o)); });

  const strengthLike = o.category === "Strength" || o.category === "Full body";
  let seq;
  if (strengthLike) {
    seq = genOrder(genStrengthSeq(o, used), o);
  } else {
    const pat = o.category === "Boxing" ? "box" : o.category === "Conditioning" ? "cond" : "rec";
    const ids = pat === "box" ? genBoxIds(o) : pat === "cond" ? genCondIds(o) : genRecIds(o);
    seq = ids.filter(id => !used.has(id)).map(id => ({ id, pat }));
  }

  const budget = o.time * 60;
  if (o.count === "auto") {
    for (const p of seq) {
      const it = genBuild(p.id, "main", p.pat, o);
      if (!it) continue;
      w.main.push(it);
      if (w.main.length > 3 && estimateSeconds(w) > budget * 1.05) { w.main.pop(); break; }
      if (w.main.length >= 10) break;
    }
  } else {
    seq.slice(0, Number(o.count)).forEach(p => {
      const it = genBuild(p.id, "main", p.pat, o);
      if (it) w.main.push(it);
    });
  }

  // Friendly notes
  const notes = [];
  const est = estimateSeconds(w), estMin = Math.round(est / 60);
  if (o.count !== "auto" && w.main.length < Number(o.count))
    notes.push(`Your equipment only allowed ${w.main.length} main exercise${w.main.length === 1 ? "" : "s"}. Tick more equipment for more variety.`);
  if (est > budget * 1.15)
    notes.push(`That's about ${estMin} min, a bit over your ${o.time} min target. Remove an exercise or lower the sets in the builder.`);
  else if (est < budget * 0.7 && o.count === "auto")
    notes.push(`That's about ${estMin} min, shorter than your ${o.time} min target. Your equipment limited the options, or pick a higher exercise count.`);
  if (o.category === "Boxing" && !o.equip.includes("bag"))
    notes.push("You didn't tick the heavy bag, so I built a shadow boxing session.");
  if (strengthLike && o.exType === "time")
    notes.push("Heavy barbell lifts are left out of timed workouts for safety.");
  if (o.category === "Conditioning" && !(o.warmup && o.difficulty !== "beginner"))
    notes.push("Sprints are only included when the warm-up is on and the difficulty isn't beginner.");
  notes.push("I never guess weights. Add one in the builder, or log your lifts and your last weight will show during the workout.");

  const parts = [o.category, o.difficulty[0].toUpperCase() + o.difficulty.slice(1), o.time + " min target"];
  w.description = "Generated: " + parts.join(" · ");
  return { w, notes };
}

function genNameFor(o, w) {
  let base;
  if (o.category === "Boxing") base = o.equip.includes("bag") ? "Heavy Bag Rounds" : "Shadow Boxing";
  else if (o.category === "Conditioning") base = "Conditioning Session";
  else if (o.category === "Recovery") base = "Recovery and Mobility";
  else base = GEN_FOCUS_NAMES[o.focusKey] || "Workout";
  const mins = Math.max(5, Math.round(estimateSeconds(w) / 60 / 5) * 5);
  const name = `${base} (${mins} min)`;
  const taken = Store.load("workouts", []).map(x => x.name.toLowerCase());
  let n = 2, cand = name;
  while (taken.includes(cand.toLowerCase())) cand = `${name} ${n++}`;
  return cand.slice(0, 60);
}

// =====================================================
// PAGE
// =====================================================
function genOptions(list, value) {
  return list.map(([v, label]) =>
    `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(label)}</option>`).join("");
}

function renderGenerator() {
  const p = Object.assign({}, GEN_DEFAULTS, Store.load("genPrefs", {}));
  const equipBoxes = GEN_EQUIP.map(([id, label]) =>
    `<label class="chk"><input type="checkbox" data-equip="${id}" ${p.equip.includes(id) ? "checked" : ""}> ${esc(label)}</label>`).join("");

  return `
    <div id="genPage">
      <h1 class="page-title">Workout Generator</h1>
      <p class="page-sub">Answer a few questions and I'll build a balanced workout. Nothing is saved until you say so.</p>

      <div class="card gen-form">
        <div class="gen-grid">
          <label class="field">Workout category
            <select class="input" id="gCat">${genOptions([["Strength", "Strength"], ["Full body", "Full body"], ["Boxing", "Boxing"], ["Conditioning", "Conditioning"], ["Recovery", "Recovery and mobility"]], p.category)}</select>
          </label>
          <label class="field" id="gwFocus">Muscle focus
            <select class="input" id="gFocus">${genOptions([["surprise", "Surprise me"], ["push", "Push (chest, shoulders, triceps)"], ["pull", "Pull (back, biceps)"], ["legs", "Legs"], ["upper", "Upper body"], ["lower", "Lower body"], ["full", "Full body"]], p.focus)}</select>
          </label>
          <label class="field" id="gwGoal">Training goal
            <select class="input" id="gGoal">${genOptions([["strength", "Build strength (heavier, fewer reps)"], ["muscle", "Build muscle (moderate reps)"], ["fitness", "General fitness (lighter, more reps)"]], p.goal)}</select>
          </label>
          <label class="field">Difficulty
            <select class="input" id="gDiff">${genOptions([["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"]], p.difficulty)}</select>
          </label>
          <label class="field">Available time
            <select class="input" id="gTime">${genOptions(GEN_TIMES.map(t => [t, t + " minutes"]), p.time)}</select>
          </label>
          <label class="field">Number of exercises
            <select class="input" id="gCount">${genOptions([["auto", "Auto (fit my time)"], ...[3, 4, 5, 6, 7, 8, 9, 10].map(n => [n, n + " exercises"])], p.count)}</select>
          </label>
          <label class="field" id="gwType">Exercise style
            <select class="input" id="gType">${genOptions([["reps", "Sets and reps"], ["time", "Timed sets"], ["mix", "A mixture"]], p.exType)}</select>
          </label>
          <label class="field" id="gwOrder">Exercise order
            <select class="input" id="gOrder">${genOptions([["classic", "Big lifts first (recommended)"], ["alternate", "Alternate muscle groups"]], p.order)}</select>
          </label>
        </div>

        <div class="gen-checks" id="gwWC">
          <label class="chk"><input type="checkbox" id="gWarm" ${p.warmup ? "checked" : ""}> Include a warm-up</label>
          <label class="chk"><input type="checkbox" id="gCool" ${p.cooldown ? "checked" : ""}> Include a cooldown</label>
        </div>

        <h3 style="margin:6px 0 8px">What equipment do you have today?</h3>
        <div class="gen-presets">
          <span class="muted" style="font-size:13px;align-self:center">Quick fill:</span>
          <button class="btn btn-ghost" data-gpreset="full">Full gym</button>
          <button class="btn btn-ghost" data-gpreset="home">Home barbell setup</button>
          <button class="btn btn-ghost" data-gpreset="dumbbells">Dumbbells only</button>
          <button class="btn btn-ghost" data-gpreset="body">Bodyweight only</button>
        </div>
        <div class="gen-equip">${equipBoxes}</div>

        <div class="form-error" id="gErr" hidden></div>
        <button class="btn btn-primary lv-big" id="gGo" style="margin-top:6px">✨ Generate workout</button>
      </div>

      <div id="genResult"></div>
    </div>`;
}

function updateGenVisibility() {
  const cat = document.getElementById("gCat").value;
  const strengthLike = cat === "Strength" || cat === "Full body";
  document.getElementById("gwFocus").hidden = cat !== "Strength";
  document.getElementById("gwGoal").hidden = !strengthLike;
  document.getElementById("gwType").hidden = !strengthLike;
  document.getElementById("gwOrder").hidden = !strengthLike;
  document.getElementById("gwWC").hidden = cat === "Recovery";
}

function genReadForm() {
  const $ = id => document.getElementById(id);
  const o = {
    category: $("gCat").value, focus: $("gFocus").value, goal: $("gGoal").value,
    difficulty: $("gDiff").value, time: Number($("gTime").value), count: $("gCount").value,
    exType: $("gType").value, order: $("gOrder").value,
    warmup: $("gWarm").checked, cooldown: $("gCool").checked,
    equip: [...document.querySelectorAll("[data-equip]:checked")].map(x => x.dataset.equip)
  };
  let error = "";
  if (!GEN_CATEGORY[o.category]) error = "Please pick a category.";
  else if (!GEN_TIMES.includes(o.time)) error = "Please pick how much time you have.";
  else if (o.count !== "auto" && !(Number.isInteger(Number(o.count)) && Number(o.count) >= 3 && Number(o.count) <= 10))
    error = "Number of exercises must be Auto or from 3 to 10.";
  return { o, error };
}

function generateFrom(o, keepName) {
  o = Object.assign({}, o);
  o.focusKey = genFocusKey(o);
  genMixCount = 0;
  const res = genAssemble(o);
  if (!res.w.main.length) {
    genState = null;
    document.getElementById("genResult").innerHTML = `
      <div class="card big-empty"><div class="empty"><div class="empty-icon">🤔</div>
        <h3>I couldn't build that</h3>
        No exercises matched that combination of equipment and settings. Tick more equipment or change the category.</div></div>`;
    return;
  }
  const keep = keepName && genState && genState.nameEdited ? genState.name : null;
  genState = {
    opts: o, w: res.w, notes: res.notes,
    name: keep || genNameFor(o, res.w), nameEdited: !!keep, savedId: null
  };
  drawGenResult(true);
}

function genRowHTML(sec, it, i) {
  const rest = it.rest > 0 ? ` · rest ${fmtSeconds(it.rest)}` : "";
  return `
    <div class="gen-row" data-sec="${sec}" data-uid="${it.uid}">
      <div>
        <div class="picker-name">${i + 1}. ${esc(it.name)}</div>
        <div class="muted picker-sub">${targetText(it)}${rest}</div>
        ${it.notes ? `<div class="muted picker-sub">📝 ${esc(it.notes)}</div>` : ""}
        <details><summary>Instructions</summary><p>${esc(it.instructions || "No instructions.")}</p></details>
      </div>
      <div class="item-btns">
        <button class="icon-btn" data-gact="replace" title="Replace with a similar exercise">↻</button>
        <button class="icon-btn" data-gact="remove" title="Remove">✕</button>
      </div>
    </div>`;
}

function drawGenResult(scroll) {
  const box = document.getElementById("genResult");
  if (!box || !genState) return;
  const st = genState, w = st.w;
  const sections = SECTIONS.map(s => {
    const list = w[s.key];
    if (!list.length && s.key !== "main") return "";
    const rows = list.length
      ? list.map((it, i) => genRowHTML(s.key, it, i)).join("")
      : `<div class="empty">No exercises left here. Generate another version or edit in the builder.</div>`;
    return `<div class="card section-card"><div class="section-head"><h3>${s.icon} ${s.label}</h3></div>${rows}</div>`;
  }).join("");

  box.innerHTML = `
    <h2 style="margin:10px 0 12px">Your generated workout</h2>
    <div class="card" style="margin-bottom:18px">
      <label class="field">Workout name
        <input class="input" id="gName" maxlength="60" value="${esc(st.name)}">
      </label>
      <div class="gen-sum">
        <span><strong>${genCount(w)}</strong> exercises</span>
        <span>Estimated time: <strong>${estimateText(w)}</strong></span>
        <span class="muted">Target: ${st.opts.time} min</span>
      </div>
      <ul class="gen-notes">${st.notes.map(n => `<li>• ${esc(n)}</li>`).join("")}</ul>
    </div>
    ${sections}
    <div class="gen-actions">
      <button class="btn" data-gact="again">🔀 Generate another version</button>
      <button class="btn" data-gact="edit">✎ Edit in builder</button>
      <button class="btn" data-gact="save">💾 Save to library</button>
      <button class="btn" data-gact="schedule">📅 Save and add to calendar</button>
      <button class="btn btn-primary" data-gact="start">▶ Save and start now</button>
    </div>
    <div class="card gen-safe">
      <strong>Train smart.</strong> Start with weights you can control for every rep, use safety bars or a spotter
      for heavy squats and presses, and stop if you feel sharp pain or dizziness. Generated workouts are general
      suggestions, not medical advice.
    </div>`;
  if (scroll) box.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- Editing the generated workout ----------
function genReplace(sec, uid) {
  const list = genState.w[sec];
  const i = list.findIndex(x => x.uid === uid);
  if (i < 0) return;
  const g = list[i]._g;
  const used = new Set(SECTIONS.flatMap(s => genState.w[s.key].map(x => x.exerciseId)));
  const ids = genCandidates(g.pat, g.pool, genState.opts).filter(id => !used.has(id));
  if (!ids.length) { showToast("No other exercise fits your equipment for this spot."); return; }
  genMixCount = Math.floor(Math.random() * 2);
  const fresh = genBuild(genRnd(ids), g.pool, g.pat, genState.opts);
  if (!fresh) return;
  list[i] = fresh;
  genState.savedId = null;
  drawGenResult(false);
}

function genRemove(sec, uid) {
  const list = genState.w[sec];
  const i = list.findIndex(x => x.uid === uid);
  if (i < 0) return;
  list.splice(i, 1);
  genState.savedId = null;
  drawGenResult(false);
}

// ---------- Saving (only when you click a save button) ----------
function genToDraft() {
  const st = genState;
  const d = {
    id: null, name: st.name.trim(), description: st.w.description,
    category: st.w.category, countdownSeconds: 5, notes: ""
  };
  SECTIONS.forEach(s => {
    d[s.key] = st.w[s.key].map(it => {
      const c = Object.assign({}, it);
      delete c._g;
      c.uid = newUid();
      return c;
    });
  });
  return d;
}

function genEnsureSaved() {
  const st = genState;
  if (!st) return null;
  const existing = Store.load("workouts", []);
  if (st.savedId && existing.some(w => w.id === st.savedId)) return st.savedId;

  const name = st.name.trim();
  let error = "";
  if (!name) error = "Please give the workout a name.";
  else if (existing.some(w => w.name.toLowerCase() === name.toLowerCase()))
    error = "You already have a workout with that name. Change the name first.";
  else if (genCount(st.w) === 0) error = "There are no exercises to save.";
  if (error) { showToast(error); return null; }

  const d = genToDraft();
  const clean = {
    id: "w_" + Date.now(), name: d.name, description: d.description,
    category: d.category, countdownSeconds: 5, notes: "", updatedAt: new Date().toISOString()
  };
  SECTIONS.forEach(s => {
    clean[s.key] = d[s.key].map(it => ({
      uid: it.uid, exerciseId: it.exerciseId, name: it.name, type: it.type,
      sets: Number(it.sets), amount: Number(it.amount), weight: "",
      rest: Number(it.rest), instructions: it.instructions || "", notes: it.notes || ""
    }));
  });
  if (!Store.save("workouts", [...existing, clean])) return null;
  st.savedId = clean.id;
  return clean.id;
}

// ---------- Page events ----------
function runGenerate() {
  const { o, error } = genReadForm();
  const err = document.getElementById("gErr");
  if (error) { err.textContent = error; err.hidden = false; return; }
  err.hidden = true;
  Store.save("genPrefs", o);
  genState = null;
  generateFrom(o, false);
}

function initGenerator() {
  const page = document.getElementById("genPage");

  page.addEventListener("change", e => { if (e.target.id === "gCat") updateGenVisibility(); });
  page.addEventListener("input", e => {
    if (e.target.id === "gName" && genState) { genState.name = e.target.value; genState.nameEdited = true; }
  });

  page.addEventListener("click", e => {
    const preset = e.target.closest("[data-gpreset]");
    if (preset) {
      const list = GEN_PRESETS[preset.dataset.gpreset] || [];
      document.querySelectorAll("[data-equip]").forEach(c => {
        if (c.dataset.equip === "bag" || c.dataset.equip === "cones") return;
        c.checked = list.includes(c.dataset.equip);
      });
      return;
    }
    if (e.target.closest("#gGo")) { runGenerate(); return; }

    const btn = e.target.closest("[data-gact]");
    if (!btn || !genState) return;
    const act = btn.dataset.gact;
    const row = btn.closest(".gen-row");

    if (act === "replace" && row) genReplace(row.dataset.sec, row.dataset.uid);
    else if (act === "remove" && row) genRemove(row.dataset.sec, row.dataset.uid);
    else if (act === "again") generateFrom(genState.opts, true);
    else if (act === "edit") {
      draft = genToDraft();
      location.hash = "create";
    } else if (act === "save") {
      const had = genState.savedId;
      const id = genEnsureSaved();
      if (id) showToast(had ? "Already saved in your Workout Library." : "Saved to your Workout Library.");
    } else if (act === "schedule") {
      const id = genEnsureSaved();
      if (id) openScheduleModal({ value: "workout:" + id, date: todayStr() });
    } else if (act === "start") {
      const id = genEnsureSaved();
      if (id) startWorkout(id);
    }
  });

  updateGenVisibility();
  if (genState) drawGenResult(false);
}