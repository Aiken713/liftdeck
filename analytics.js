// =====================================================
// WORKOUT ANALYTICS
// =====================================================
const aState = { range: Store.load("anRange", "30"), lift: "" };

function anDays() { return { "7": 7, "30": 30, "90": 90 }[aState.range] || 0; }
function anStartStr() {
  const n = anDays();
  return n ? dateStr(addDays(new Date(), -(n - 1))) : "";
}
function anSessions() {
  const start = anStartStr();
  return getHistory().slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .filter(h => !start || dateStr(new Date(h.date)) >= start);
}
function anShort(t) { return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }

// ---------- Workouts per week (or day) ----------
function anBuckets(list) {
  const today = new Date(), n = anDays(), daily = aState.range === "7";
  let first;
  if (daily) first = addDays(today, -6);
  else if (n) first = startOfWeek(addDays(today, -(n - 1)));
  else first = list.length ? startOfWeek(new Date(list[0].date)) : startOfWeek(today);

  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const buckets = [];
  let d = new Date(first.getFullYear(), first.getMonth(), first.getDate());
  while (d <= end) {
    buckets.push({ start: new Date(d), key: dateStr(d), count: 0, sec: 0 });
    d = addDays(d, daily ? 1 : 7);
  }
  const capped = !daily && buckets.length > 52;
  if (capped) buckets.splice(0, buckets.length - 52);

  list.forEach(h => {
    const ds = dateStr(new Date(h.date));
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (buckets[i].key <= ds) { buckets[i].count++; buckets[i].sec += h.durationSeconds || 0; break; }
    }
  });
  return { buckets, daily, capped };
}

function anBarsHTML(res) {
  const { buckets, daily } = res;
  const max = Math.max(1, ...buckets.map(b => b.count));
  const total = buckets.reduce((n, b) => n + b.count, 0);
  const step = buckets.length > 14 ? Math.ceil(buckets.length / 8) : 1;
  const lab = b => daily
    ? b.start.toLocaleDateString(undefined, { weekday: "short" })
    : b.start.toLocaleDateString(undefined, { month: "short", day: "numeric" });

  const bars = buckets.map(b => `<div class="an-barwrap"><span class="an-val">${b.count || ""}</span>${
    b.count ? `<div class="an-bar" style="height:${Math.round(b.count / max * 85)}%"></div>` : ""}</div>`).join("");
  const labels = buckets.map((b, i) => `<span class="an-lab">${i % step === 0 ? esc(lab(b)) : ""}</span>`).join("");
  const rows = buckets.map(b => `<tr>
      <td>${esc(daily ? b.start.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }) : "Week of " + lab(b))}</td>
      <td>${b.count}</td><td>${hDuration(b.sec)}</td></tr>`).join("");

  return `
    <div class="an-plot" role="img" aria-label="Bar chart of workouts per ${daily ? "day" : "week"}. ${total} workouts in total. The most in one ${daily ? "day" : "week"} was ${max}."
         >${bars}</div>
    <div class="an-labels" aria-hidden="true">${labels}</div>
    ${res.capped ? `<p class="muted rm-p">Showing the most recent 52 weeks.</p>` : ""}
    <details class="an-details"><summary>View as a table</summary>
      <table class="an-table"><thead><tr><th>${daily ? "Day" : "Week"}</th><th>Workouts</th><th>Time</th></tr></thead>
      <tbody>${rows}</tbody></table></details>`;
}

// ---------- Personal records ----------
function anLifts() {
  const all = getHistory().slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  const map = {};
  all.forEach(h => (h.exercises || []).forEach(e => {
    const sets = (e.sets || []).filter(s => s.done && typeof s.weight === "number" && s.weight > 0);
    if (!sets.length) return;
    const best = sets.reduce((a, b) =>
      (b.weight > a.weight || (b.weight === a.weight && (b.reps || 0) > (a.reps || 0))) ? b : a);
    const key = e.exerciseId || e.name;
    const m = map[key] || (map[key] = { key, name: e.name, pts: [] });
    m.name = e.name;
    m.pts.push({ t: new Date(h.date).getTime(), w: best.weight, r: typeof best.reps === "number" ? best.reps : null });
  }));
  Object.values(map).forEach(m => {
    let prior = 0;
    m.pts.forEach(p => { p.pr = prior > 0 && p.w > prior; prior = Math.max(prior, p.w); });
    m.best = m.pts.reduce((a, b) => (b.w > a.w || (b.w === a.w && (b.r || 0) > (a.r || 0))) ? b : a);
  });
  return map;
}

function anLiftList() {
  const start = anStartStr();
  return Object.values(anLifts())
    .map(m => ({ m, pts: m.pts.filter(p => !start || dateStr(new Date(p.t)) >= start) }))
    .filter(x => x.pts.length)
    .sort((a, b) => b.pts.length - a.pts.length || a.m.name.localeCompare(b.m.name));
}

function anLiftSVG(m, pts) {
  const W = 640, H = 270, L = 56, R = 18, T = 18, B = 40;
  const ws = pts.map(p => p.w);
  let lo = Math.floor(Math.min(...ws) / 5) * 5, hi = Math.ceil(Math.max(...ws) / 5) * 5;
  if (hi === lo) { lo -= 5; hi += 5; }
  if (lo < 0) lo = 0;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = t => (pts.length === 1 || t1 === t0) ? L + (W - L - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = w => T + (1 - (w - lo) / (hi - lo)) * (H - T - B);

  let grid = "";
  for (let i = 0; i < 4; i++) {
    const v = lo + (hi - lo) * i / 3, yy = y(v);
    grid += `<line class="gr" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/>
             <text x="${L - 8}" y="${yy + 4}" text-anchor="end">${Math.round(v * 10) / 10}</text>`;
  }
  const line = pts.length > 1
    ? `<polyline class="ln" fill="none" points="${pts.map(p => x(p.t).toFixed(1) + "," + y(p.w).toFixed(1)).join(" ")}"/>` : "";
  const marks = pts.map(p => {
    const s = p.pr ? 16 : 10, cx = x(p.t), cy = y(p.w);
    const tip = `${anShort(p.t)}: ${p.w} lbs${p.r ? " × " + p.r : ""}${p.pr ? " (new personal record)" : ""}`;
    return `<rect class="${p.pr ? "pr" : "pt"}" x="${(cx - s / 2).toFixed(1)}" y="${(cy - s / 2).toFixed(1)}" width="${s}" height="${s}"><title>${esc(tip)}</title></rect>`;
  }).join("");
  const xl = pts.length === 1
    ? `<text x="${x(t0)}" y="${H - 12}" text-anchor="middle">${esc(anShort(t0))}</text>`
    : `<text x="${L}" y="${H - 12}" text-anchor="start">${esc(anShort(t0))}</text>
       <text x="${W - R}" y="${H - 12}" text-anchor="end">${esc(anShort(t1))}</text>`;

  const prCount = pts.filter(p => p.pr).length;
  const label = `Line chart of the heaviest weight logged per workout for ${m.name}. ${pts.length} workouts, from ${pts[0].w} to ${pts[pts.length - 1].w} pounds, with ${prCount} new personal record${prCount === 1 ? "" : "s"}.`;
  return `<svg class="an-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${line}${marks}${xl}</svg>`;
}

function drawLiftChart() {
  const box = document.getElementById("anLiftChart");
  if (!box) return;
  const found = anLiftList().find(x => x.m.key === aState.lift);
  if (!found) { box.innerHTML = ""; return; }
  const { m, pts } = found;
  const prs = pts.filter(p => p.pr).length;
  box.innerHTML = `
    ${anLiftSVG(m, pts)}
    <p class="rm-p"><span class="an-key"></span> Red square = a new personal record${prs ? ` (${prs} in this range)` : ""}.
      <span class="muted">Your first logged weight is the baseline, so it isn't counted.</span></p>
    <details class="an-details"><summary>View as a table</summary>
      <table class="an-table"><thead><tr><th>Date</th><th>Best set</th><th>Record?</th></tr></thead><tbody>
      ${pts.map(p => `<tr><td>${esc(new Date(p.t).toLocaleDateString())}</td>
        <td>${p.w} lbs${p.r ? " × " + p.r : ""}</td><td>${p.pr ? "New PR" : ""}</td></tr>`).join("")}
      </tbody></table></details>`;
}

function anRecordsHTML() {
  const lifts = Object.values(anLifts()).sort((a, b) => a.name.localeCompare(b.name));
  if (!lifts.length) return "";
  return `<details class="an-details"><summary>Best lift for every exercise (all time)</summary>
    <table class="an-table"><thead><tr><th>Exercise</th><th>Best lift</th><th>Date</th><th>Times logged</th></tr></thead><tbody>
    ${lifts.map(m => `<tr><td>${esc(m.name)}</td><td>${m.best.w} lbs${m.best.r ? " × " + m.best.r : ""}</td>
      <td>${esc(new Date(m.best.t).toLocaleDateString())}</td><td>${m.pts.length}</td></tr>`).join("")}
    </tbody></table></details>`;
}

// ---------- Other sections ----------
function anCategoriesHTML(list) {
  const map = {};
  list.forEach(h => { const c = h.category || "Workout"; map[c] = (map[c] || 0) + (h.durationSeconds || 0); });
  const rows = Object.entries(map).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((n, r) => n + r[1], 0) || 1;
  return rows.map(([c, s]) => {
    const pct = Math.round(s / total * 100);
    return `<div class="an-hrow"><div class="an-hlabel"><strong>${esc(c)}</strong><span>${hDuration(s)} · ${pct}%</span></div>
      <div class="an-hbar" role="img" aria-label="${esc(c)}: ${pct} percent of training time"><div style="width:${pct}%"></div></div></div>`;
  }).join("");
}

function anTopHTML(list) {
  const map = {};
  list.forEach(h => {
    const m = map[h.workoutName] || (map[h.workoutName] = { name: h.workoutName, n: 0, last: 0 });
    m.n++; m.last = Math.max(m.last, new Date(h.date).getTime());
  });
  const rows = Object.values(map).sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 5);
  return `<ul class="lv-list">${rows.map(m =>
    `<li><span>${esc(m.name)}</span><span class="muted">${m.n}× · last ${esc(anShort(m.last))}</span></li>`).join("")}</ul>`;
}

function anPlanHTML() {
  const start = anStartStr(), today = todayStr();
  const plan = getSchedule().filter(e => e.date <= today && (!start || e.date >= start));
  if (!plan.length) return `<p class="muted">Nothing was scheduled in this range.</p>`;
  const done = plan.filter(e => e.completed).length;
  const pct = Math.round(done / plan.length * 100);
  return `<div class="an-hrow"><div class="an-hlabel"><strong>${done} of ${plan.length} planned workouts done</strong><span>${pct}%</span></div>
    <div class="an-hbar" role="img" aria-label="${pct} percent of scheduled workouts completed"><div style="width:${pct}%"></div></div></div>`;
}

// ---------- The page ----------
function renderAnalytics() {
  const ranges = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 3 months"], ["all", "All time"]];
  return `
    <h1 class="page-title">Analytics</h1>
    <p class="page-sub">Based only on workouts you've completed and saved. Nothing is estimated, and nobody else is compared to you.</p>
    <div class="toolbar">
      <select id="anRange" class="input" aria-label="Date range">
        ${ranges.map(([v, l]) => `<option value="${v}" ${v === aState.range ? "selected" : ""}>${l}</option>`).join("")}
      </select>
    </div>
    <div id="anBody"></div>`;
}

function drawAnalytics() {
  const box = document.getElementById("anBody");
  if (!box) return;
  if (!getHistory().length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">📈</div>
      <h3>No data yet</h3>Finish a workout and your progress will show up here.<br><br>
      <a class="btn btn-primary" href="#start">Start a workout</a></div></div>`;
    return;
  }
  const list = anSessions();
  if (!list.length) {
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">🔍</div>
      <h3>No workouts in this range</h3>Try a longer date range.</div></div>`;
    return;
  }

  const count = list.length;
  const sec = list.reduce((n, h) => n + (h.durationSeconds || 0), 0);
  const sets = list.reduce((n, h) => n + (h.setsDone || 0), 0);
  const vol = list.reduce((n, h) => n + (h.volume || 0), 0);
  const prs = list.reduce((n, h) => n + ((h.prs && h.prs.length) || 0), 0);
  const nd = anDays();
  const weeks = nd ? nd / 7 : Math.max(1, (Date.now() - new Date(list[0].date).getTime()) / 604800000);
  const perWeek = Math.round(count / weeks * 10) / 10;

  const stat = (v, l) => `<div class="lv-stat"><strong>${v}</strong><span>${l}</span></div>`;
  const lifts = anLiftList();
  if (lifts.length && !lifts.some(x => x.m.key === aState.lift)) aState.lift = lifts[0].m.key;

  const liftSection = lifts.length ? `
      <label class="field">Exercise
        <select class="input" id="anLift">
          ${lifts.map(x => `<option value="${esc(x.m.key)}" ${x.m.key === aState.lift ? "selected" : ""}>${esc(x.m.name)} (${x.pts.length})</option>`).join("")}
        </select>
      </label>
      <div id="anLiftChart"></div>`
    : `<p class="muted">No weights logged in this range. Type a weight in the box under the timer during a set and your lifts will appear here.</p>`;

  const bars = anBarsHTML(anBuckets(list));

  box.innerHTML = `
    <div class="lv-stats" style="margin-bottom:22px">
      ${stat(count, "Workouts")}
      ${stat(hDuration(sec), "Training time")}
      ${stat(perWeek, "Per week (average)")}
      ${stat(hDuration(sec / count), "Average session")}
      ${stat(sets, "Sets done")}
      ${vol > 0 ? stat(Math.round(vol).toLocaleString(), "Logged volume (lbs)") : ""}
      ${stat(prs, "New PRs")}
    </div>
    <div class="grid">
      <div class="card" style="grid-column:1/-1"><h3>Workouts per ${aState.range === "7" ? "day" : "week"}</h3>${bars}</div>
      <div class="card" style="grid-column:1/-1"><h3>Personal records over time</h3>${liftSection}${anRecordsHTML()}</div>
      <div class="card"><h3>Training time by category</h3>${anCategoriesHTML(list)}</div>
      <div class="card"><h3>Most-done workouts</h3>${anTopHTML(list)}</div>
      <div class="card" style="grid-column:1/-1"><h3>Plan kept</h3>${anPlanHTML()}</div>
    </div>`;
  drawLiftChart();
}

function initAnalytics() {
  document.getElementById("anRange").addEventListener("change", e => {
    aState.range = e.target.value;
    Store.save("anRange", aState.range);
    drawAnalytics();
  });
  document.getElementById("anBody").addEventListener("change", e => {
    if (e.target.id === "anLift") { aState.lift = e.target.value; drawLiftChart(); }
  });
  drawAnalytics();
}

// ---------- Dashboard cards ----------
function weeklyCardHTML() {
  const hist = getHistory();
  if (!hist.length) return emptyCard("Weekly activity", "📊", "Your week will fill in as you train.");
  const start = startOfWeek(new Date());
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(start, i));
  const counts = days.map(d => hist.filter(h => dateStr(new Date(h.date)) === dateStr(d)).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const sec = hist.filter(h => dateStr(new Date(h.date)) >= dateStr(start)).reduce((n, h) => n + (h.durationSeconds || 0), 0);
  const letters = ["S", "M", "T", "W", "T", "F", "S"];
  return `<div class="card"><h3>Weekly activity</h3>
    <div class="an-week">${days.map((d, i) => `
      <div class="an-day ${counts[i] ? "on" : ""} ${dateStr(d) === todayStr() ? "today" : ""}">
        <span aria-hidden="true">${letters[i]}</span><strong aria-hidden="true">${counts[i] || "·"}</strong>
        <span class="sr-only">${d.toLocaleDateString(undefined, { weekday: "long" })}: ${counts[i]} workout${counts[i] === 1 ? "" : "s"}</span>
      </div>`).join("")}</div>
    <p class="muted rm-p">${total} workout${total === 1 ? "" : "s"} this week${total ? " · " + hDuration(sec) : ""}</p>
    <a class="btn btn-ghost" href="#analytics">Open analytics</a></div>`;
}

function statsCardHTML() {
  const hist = getHistory();
  if (!hist.length) return emptyCard("Stats", "🏆", "Stats are based only on real workouts you complete.");
  const sec = hist.reduce((n, h) => n + (h.durationSeconds || 0), 0);
  const prs = hist.reduce((n, h) => n + ((h.prs && h.prs.length) || 0), 0);
  return `<div class="card"><h3>Stats (all time)</h3>
    <ul class="lv-list">
      <li><span>Workouts</span><strong>${hist.length}</strong></li>
      <li><span>Training time</span><strong>${hDuration(sec)}</strong></li>
      <li><span>New PRs</span><strong>${prs}</strong></li>
    </ul>
    <div style="margin-top:12px"><a class="btn btn-ghost" href="#analytics">Open analytics</a></div></div>`;
}