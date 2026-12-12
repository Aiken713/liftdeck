// =====================================================
// WORKOUT HISTORY
// =====================================================
const hFilter = { search: "", cat: "All", range: "all", from: "", to: "", shown: 20 };

function hDateText(iso) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"
  });
}
function hDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m) return `${m}m`;
  return `${sec}s`;
}
function hSetText(e, s) {
  if (!s.done) return "Skipped";
  if (e.type === "time") return typeof s.secs === "number" ? fmtClock(s.secs) : "Done";
  const hasW = typeof s.weight === "number", hasR = typeof s.reps === "number";
  if (hasW && hasR) return `${s.weight} lbs × ${s.reps}`;
  if (hasW) return `${s.weight} lbs`;
  if (hasR) return `${s.reps} reps`;
  return "Done (not logged)";
}
function hPlanned(e) {
  return `${e.plannedSets} × ` + plannedText({
    type: e.type, amount: e.plannedAmount, weight: e.plannedWeight == null ? "" : e.plannedWeight
  });
}

// ---------- Filtering ----------
function hFiltered() {
  const q = hFilter.search.trim().toLowerCase();
  const days = { "7": 7, "30": 30, "90": 90 }[hFilter.range];
  const cutoff = days ? Date.now() - days * 86400000 : 0;
  const fromOK = validDateString(hFilter.from), toOK = validDateString(hFilter.to);

  return getHistory().filter(h => {
    if (hFilter.cat !== "All" && h.category !== hFilter.cat) return false;
    if (days && new Date(h.date).getTime() < cutoff) return false;
    if (hFilter.range === "custom") {
      const d = dateStr(new Date(h.date));
      if (fromOK && d < hFilter.from) return false;
      if (toOK && d > hFilter.to) return false;
    }
    if (q) {
      const hay = [h.workoutName, h.category, h.status, h.notes || "", ...(h.exercises || []).map(e => e.name)]
        .join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
}

// ---------- Page ----------
function renderHistory() {
  const cats = [...new Set(getHistory().map(h => h.category).filter(Boolean))].sort();
  if (hFilter.cat !== "All" && !cats.includes(hFilter.cat)) hFilter.cat = "All";
  const ranges = [["all", "All time"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 3 months"], ["custom", "Pick dates..."]];
  return `
    <h1 class="page-title">History</h1>
    <p class="page-sub">Every workout you've completed. Only real, saved sessions appear here.</p>
    <div class="toolbar">
      <input type="search" id="hSearch" class="input" placeholder="Search name, exercise, or notes..."
             aria-label="Search history" value="${esc(hFilter.search)}">
      <select id="hCat" class="input" aria-label="Filter by category">
        <option value="All">All categories</option>
        ${cats.map(c => `<option value="${esc(c)}" ${c === hFilter.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}
      </select>
      <select id="hRange" class="input" aria-label="Filter by date">
        ${ranges.map(([v, l]) => `<option value="${v}" ${v === hFilter.range ? "selected" : ""}>${l}</option>`).join("")}
      </select>
    </div>
    <div class="toolbar" id="hDates" ${hFilter.range === "custom" ? "" : "hidden"}>
      <label class="field">From <input type="date" id="hFrom" class="input" value="${esc(hFilter.from)}"></label>
      <label class="field">To <input type="date" id="hTo" class="input" value="${esc(hFilter.to)}"></label>
    </div>
    <p class="muted rm-p" id="hSummary" role="status"></p>
    <div id="hList"></div>`;
}

function hCardHTML(h) {
  const prs = (h.prs && h.prs.length) ? `<span class="badge badge-ok">🏆 ${h.prs.length} PR${h.prs.length === 1 ? "" : "s"}</span>` : "";
  const note = h.notes ? `<p class="ex-notes">📝 ${esc(h.notes.length > 90 ? h.notes.slice(0, 90) + "…" : h.notes)}</p>` : "";
  return `
    <div class="card ex-card" data-hid="${esc(h.id)}">
      <div class="ex-top">
        <h3>${h.mode === "four-square" ? "▦ " : ""}${esc(h.workoutName)}</h3>
        <span class="badge ${h.status === "Completed" ? "badge-ok" : ""}">${esc(h.status)}</span>
      </div>
      <div class="ex-tags"><span class="badge">${esc(h.category || "Workout")}</span>${prs}</div>
      <p class="muted picker-sub">${esc(hDateText(h.date))}</p>
      <div class="ex-target">${hDuration(h.durationSeconds)} <span class="muted">· ${h.setsDone}/${h.totalSets} sets · ${h.completionPct}%</span></div>
      ${note}
      <div class="ex-actions">
        <button class="btn btn-primary" data-hact="view">View details</button>
        <button class="btn btn-ghost" data-hact="repeat">Repeat</button>
        <button class="btn btn-danger" data-hact="delete">Delete</button>
      </div>
    </div>`;
}

function drawHistoryList() {
  const all = getHistory();
  const list = hFiltered();
  const box = document.getElementById("hList");
  const sum = document.getElementById("hSummary");
  if (!box) return;

  const fromOK = validDateString(hFilter.from), toOK = validDateString(hFilter.to);
  if (hFilter.range === "custom" && fromOK && toOK && hFilter.from > hFilter.to) {
    sum.textContent = "";
    box.innerHTML = `<div class="form-error">The start date is after the end date. Swap them to see results.</div>`;
    return;
  }

  if (!all.length) {
    sum.textContent = "";
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">🕘</div>
      <h3>No completed workouts yet</h3>Finish a workout and it will show up here.<br><br>
      <a class="btn btn-primary" href="#start">Start a workout</a></div></div>`;
    return;
  }
  if (!list.length) {
    sum.textContent = "0 workouts match.";
    box.innerHTML = `<div class="card big-empty"><div class="empty"><div class="empty-icon">🔍</div>
      <h3>No matches</h3>Try a different search, category, or date range.</div></div>`;
    return;
  }

  const total = list.reduce((n, h) => n + (h.durationSeconds || 0), 0);
  sum.textContent = `${list.length} workout${list.length === 1 ? "" : "s"} · ${hDuration(total)} total training time`;
  const shown = list.slice(0, hFilter.shown);
  box.innerHTML = `<div class="grid">${shown.map(hCardHTML).join("")}</div>` +
    (list.length > shown.length
      ? `<div style="margin-top:20px"><button class="btn" data-hact="more">Show more (${list.length - shown.length} left)</button></div>` : "");
}

function initHistory() {
  const $ = id => document.getElementById(id);
  $("hSearch").addEventListener("input", e => { hFilter.search = e.target.value; hFilter.shown = 20; drawHistoryList(); });
  $("hCat").addEventListener("change", e => { hFilter.cat = e.target.value; hFilter.shown = 20; drawHistoryList(); });
  $("hRange").addEventListener("change", e => {
    hFilter.range = e.target.value; hFilter.shown = 20;
    $("hDates").hidden = hFilter.range !== "custom";
    drawHistoryList();
  });
  $("hFrom").addEventListener("change", e => { hFilter.from = e.target.value; hFilter.shown = 20; drawHistoryList(); });
  $("hTo").addEventListener("change", e => { hFilter.to = e.target.value; hFilter.shown = 20; drawHistoryList(); });

  $("hList").addEventListener("click", e => {
    const b = e.target.closest("[data-hact]");
    if (!b) return;
    if (b.dataset.hact === "more") { hFilter.shown += 20; drawHistoryList(); return; }
    const id = b.closest("[data-hid]").dataset.hid;
    if (b.dataset.hact === "view") openHistoryDetail(id);
    else if (b.dataset.hact === "repeat") repeatHistory(id);
    else if (b.dataset.hact === "delete") { if (deleteHistory(id)) drawHistoryList(); }
  });
  drawHistoryList();
}

// ---------- Actions ----------
function hSource(h) {
  return h.mode === "four-square"
    ? getFsLayouts().find(x => x.id === h.workoutId)
    : Store.load("workouts", []).find(x => x.id === h.workoutId);
}

function repeatHistory(id) {
  const h = getHistory().find(x => x.id === id);
  if (!h) return;
  if (!hSource(h)) { alert("The original workout was deleted, so it can't be repeated."); return; }
  document.querySelectorAll(".hd-modal").forEach(m => m.remove());
  if (h.mode === "four-square") startFourSquare(h.workoutId); else startWorkout(h.workoutId);
}

function deleteHistory(id) {
  const all = getHistory();
  const h = all.find(x => x.id === id);
  if (!h) return false;
  if (!confirm(`Delete "${h.workoutName}" from ${hDateText(h.date)}? This can't be undone. The calendar will still show it as completed.`)) return false;
  if (!Store.save("history", all.filter(x => x.id !== id))) return false;

  const sched = getSchedule();   // unlink the calendar entry, but keep it marked completed
  let changed = false;
  sched.forEach(e => { if (e.historyId === id) { e.historyId = null; changed = true; } });
  if (changed) saveSchedule(sched);
  return true;
}

// ---------- Details window ----------
function openHistoryDetail(id) {
  const h = getHistory().find(x => x.id === id);
  if (!h) return;

  const groups = [];
  (h.exercises || []).forEach(e => {
    let g = groups.find(x => x.name === e.section);
    if (!g) { g = { name: e.section, list: [] }; groups.push(g); }
    g.list.push(e);
  });

  const exHTML = groups.map(g => `
    <h4 class="hd-head">${esc(g.name)}</h4>
    <ul class="lv-list">
      ${g.list.map(e => `
        <li class="hd-ex">
          <div class="hd-name"><span>${e.completed ? "✓ " : ""}${esc(e.name)}</span><span class="muted">${esc(hPlanned(e))}</span></div>
          <div class="hd-sets">
            ${e.sets.map(s => `<div class="hd-set ${s.done ? "" : "skip"}">Set ${s.set}: ${esc(hSetText(e, s))}</div>`).join("")}
          </div>
        </li>`).join("")}
    </ul>`).join("");

  const squares = (h.squares && h.squares.length) ? `
    <h4 class="hd-head">Time in each square</h4>
    <ul class="lv-list">${h.squares.map(q =>
      `<li><span>${esc(q.name)}</span><span>${fmtClock(q.seconds)} · ${q.setsDone}/${q.totalSets} sets</span></li>`).join("")}</ul>` : "";

  const prs = (h.prs && h.prs.length) ? `
    <h4 class="hd-head">🏆 New personal records</h4>
    <ul class="lv-list">${h.prs.map(p => `<li><span>${esc(p.name)}</span><strong>${esc(p.weight)} lbs</strong></li>`).join("")}</ul>` : "";

  const canRepeat = !!hSource(h);
  const overlay = document.createElement("div");
  overlay.className = "modal hd-modal";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "hdTitle");
  overlay.innerHTML = `
    <div class="modal-panel">
      <span class="badge ${h.status === "Completed" ? "badge-ok" : ""}">${esc(h.status)}</span>
      <span class="badge">${esc(h.category || "Workout")}</span>
      <h2 id="hdTitle" style="margin-top:8px">${esc(h.workoutName)}</h2>
      <p class="muted rm-p">${esc(hDateText(h.date))}</p>
      <div class="lv-stats">
        <div class="lv-stat"><strong>${fmtClock(h.durationSeconds)}</strong><span>Total time</span></div>
        <div class="lv-stat"><strong>${h.itemsCompleted}/${h.itemsTotal}</strong><span>Exercises done</span></div>
        <div class="lv-stat"><strong>${h.setsDone}/${h.totalSets}</strong><span>Sets done</span></div>
        <div class="lv-stat"><strong>${h.completionPct}%</strong><span>Completion</span></div>
        ${h.volume > 0 ? `<div class="lv-stat"><strong>${Number(h.volume).toLocaleString()}</strong><span>Logged volume (lbs)</span></div>` : ""}
      </div>
      ${prs}${squares}${exHTML}
      <h4 class="hd-head">Notes</h4>
      <textarea class="input" id="hdNotes" rows="3" maxlength="500" aria-label="Workout notes"
                placeholder="How did it feel?">${esc(h.notes || "")}</textarea>
      <p class="muted" style="font-size:13px;margin:6px 0 14px">Saved automatically.</p>
      <div class="ex-actions">
        ${canRepeat ? `<button class="btn btn-primary" data-hd="repeat">Repeat workout</button>`
                    : `<span class="muted" style="font-size:13px">The original workout was deleted, so it can't be repeated.</span>`}
        <button class="btn btn-danger" data-hd="delete">Delete</button>
        <button class="btn btn-ghost" data-hd="close" id="hdClose">Close</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const close = () => { overlay.remove(); if (document.getElementById("hList")) drawHistoryList(); };
  overlay.addEventListener("click", e => {
    if (e.target === overlay) { close(); return; }
    const b = e.target.closest("[data-hd]");
    if (!b) return;
    if (b.dataset.hd === "close") close();
    else if (b.dataset.hd === "repeat") repeatHistory(id);
    else if (b.dataset.hd === "delete") { if (deleteHistory(id)) close(); }
  });
  overlay.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  overlay.querySelector("#hdNotes").addEventListener("input", e => {
    const all = getHistory();
    const rec = all.find(x => x.id === id);
    if (rec) { rec.notes = e.target.value; Store.save("history", all); }
  });
  overlay.querySelector("#hdClose").focus();
}