// =====================================================
// WORKOUT CALENDAR
// =====================================================
let calView = "month";
let calCursor = new Date();
let calSelected = null;

// ---------- Date helpers (all use your local time) ----------
const pad2 = n => String(n).padStart(2, "0");
function dateStr(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function parseDate(s) { const p = s.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function todayStr() { return dateStr(new Date()); }
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function startOfWeek(d) { return addDays(d, -d.getDay()); }
function longDate(s) {
  return parseDate(s).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}
function dayLabel(s) {
  if (s === todayStr()) return "Today";
  if (s === dateStr(addDays(new Date(), 1))) return "Tomorrow";
  return parseDate(s).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function validDateString(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = parseDate(v);
  return dateStr(d) === v && d.getFullYear() >= 2000 && d.getFullYear() <= 2100;
}

// ---------- Schedule data ----------
function getSchedule() { return Store.load("schedule", []); }
function saveSchedule(list) { return Store.save("schedule", list); }
function entriesOn(ds) { return getSchedule().filter(e => e.date === ds); }
function entrySource(e) {
  return e.kind === "fs"
    ? getFsLayouts().find(x => x.id === e.refId)
    : Store.load("workouts", []).find(x => x.id === e.refId);
}
function entryName(e) { const s = entrySource(e); return s ? s.name : e.name; }
function entryStatus(e) {
  if (e.completed) return "completed";
  return e.date < todayStr() ? "missed" : "upcoming";
}

// Called when a workout finishes. Marks the matching calendar entry done (no duplicates).
function linkSchedule(rec, schedId) {
  if (!rec || rec.status !== "Completed") return;
  const kind = rec.mode === "four-square" ? "fs" : "workout";
  const all = getSchedule();
  let e = schedId ? all.find(x => x.id === schedId && !x.completed) : null;
  if (!e) e = all.find(x => !x.completed && x.kind === kind && x.refId === rec.workoutId && x.date === todayStr());
  if (!e) return;
  e.completed = true; e.historyId = rec.id; e.completedAt = rec.date;
  saveSchedule(all);
}

function showToast(msg) {
  const t = document.createElement("div");
  t.className = "live-toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// =====================================================
// PAGE
// =====================================================
function renderCalendar() {
  if (!calSelected) calSelected = todayStr();
  return `
    <div id="calPage">
      <h1 class="page-title">Workout Calendar</h1>
      <p class="page-sub">Plan your training. Days with nothing scheduled are rest days.</p>
      <div class="cal-bar">
        <div class="cal-nav">
          <button class="btn" data-calnav="-1" title="Previous">‹</button>
          <button class="btn" data-calnav="today">Today</button>
          <button class="btn" data-calnav="1" title="Next">›</button>
        </div>
        <div class="cal-title" id="calTitle"></div>
        <div class="seg">
          <button class="seg-btn" data-calview="month">Month</button>
          <button class="seg-btn" data-calview="week">Week</button>
        </div>
        <button class="btn btn-primary" data-caladd="">+ Schedule</button>
      </div>
      <div class="cal-legend">
        <span><i class="dot up"></i>Upcoming</span>
        <span><i class="dot ok"></i>Completed</span>
        <span><i class="dot miss"></i>Missed</span>
        <span>▦ Four-square</span>
      </div>
      <div id="calRoot"></div>
      <div id="calDay"></div>
    </div>`;
}

function chipHTML(e) {
  const st = entryStatus(e);
  return `<div class="cal-chip st-${st}" title="${esc(entryName(e))}">${e.kind === "fs" ? "▦ " : ""}<span class="t">${esc(entryName(e))}</span></div>`;
}

function drawCalendar() {
  const root = document.getElementById("calRoot");
  if (!root) return;
  document.querySelectorAll("[data-calview]").forEach(b => b.classList.toggle("on", b.dataset.calview === calView));
  const t = todayStr();
  let html = "";

  if (calView === "month") {
    const y = calCursor.getFullYear(), m = calCursor.getMonth();
    document.getElementById("calTitle").textContent =
      new Date(y, m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const last = new Date(y, m + 1, 0);
    html = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(n => `<div class="cal-dow">${n}</div>`).join("");
    let d = startOfWeek(new Date(y, m, 1));
    while (d <= last || d.getDay() !== 0) {
      const ds = dateStr(d), list = entriesOn(ds);
      const chips = list.slice(0, 3).map(chipHTML).join("") +
        (list.length > 3 ? `<div class="cal-more">+${list.length - 3} more</div>` : "");
      html += `<div class="cal-cell ${d.getMonth() !== m ? "other" : ""} ${ds === t ? "today" : ""} ${ds === calSelected ? "sel" : ""}" data-caldate="${ds}">
                 <div class="cal-num">${d.getDate()}</div>${chips}</div>`;
      d = addDays(d, 1);
    }
    root.innerHTML = `<div class="cal-grid">${html}</div>`;
  } else {
    const start = startOfWeek(calCursor), end = addDays(start, 6);
    document.getElementById("calTitle").textContent =
      start.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " – " +
      end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i), ds = dateStr(d), list = entriesOn(ds);
      html += `<div class="cal-wcell ${ds === t ? "today" : ""} ${ds === calSelected ? "sel" : ""}" data-caldate="${ds}">
                 <div class="cal-whead"><span>${d.toLocaleDateString(undefined, { weekday: "short" })}</span><strong>${d.getDate()}</strong></div>
                 ${list.length ? list.map(chipHTML).join("") : `<div class="cal-rest">Rest</div>`}
               </div>`;
    }
    root.innerHTML = `<div class="cal-grid week">${html}</div>`;
  }
  drawDayPanel();
}

function calEntryHTML(e) {
  const st = entryStatus(e), src = entrySource(e), name = entryName(e);
  const rec = e.historyId ? getHistory().find(h => h.id === e.historyId) : null;
  const stLabel = st === "completed" ? "Completed" : st === "missed" ? "Missed" : (e.date === todayStr() ? "Today" : "Upcoming");
  const stClass = st === "completed" ? "badge-ok" : st === "missed" ? "badge-miss" : "badge-accent";

  let info = "";
  if (st === "completed") {
    info = rec
      ? `Done in ${fmtClock(rec.durationSeconds)} · ${rec.completionPct}% complete · saved in History`
      : "Marked complete by you (no workout data was saved).";
  }

  const buttons = [];
  if (st !== "completed" && src) buttons.push(`<button class="btn btn-primary" data-calstart="${e.id}">${st === "missed" ? "▶ Start now" : "▶ Start"}</button>`);
  if (src) buttons.push(`<button class="btn btn-ghost" data-calact="view" data-id="${e.id}">View</button>`);
  buttons.push(`<button class="btn btn-ghost" data-calact="edit" data-id="${e.id}">Edit / Move</button>`);
  if (st !== "completed") buttons.push(`<button class="btn btn-ghost" data-calact="done" data-id="${e.id}">✓ Mark completed</button>`);
  else if (!e.historyId) buttons.push(`<button class="btn btn-ghost" data-calact="undo" data-id="${e.id}">Undo completed</button>`);
  buttons.push(`<button class="btn btn-danger" data-calact="remove" data-id="${e.id}">Remove</button>`);

  return `
    <div class="cal-entry">
      <div class="cal-entry-top">
        <div>
          <div class="picker-name">${e.kind === "fs" ? "▦ " : ""}${esc(name)}${src ? "" : ` <span class="muted">(deleted)</span>`}</div>
          <div class="muted picker-sub">${e.kind === "fs" ? "Four-square layout" : "Workout"}${src && e.kind !== "fs" ? " · " + esc(src.category) : ""}</div>
        </div>
        <span class="badge ${stClass}">${stLabel}</span>
      </div>
      ${e.note ? `<p class="ex-notes">📝 ${esc(e.note)}</p>` : ""}
      ${info ? `<p class="muted" style="font-size:14px;margin-top:8px">${esc(info)}</p>` : ""}
      <div class="ex-actions">${buttons.join("")}</div>
    </div>`;
}

function drawDayPanel() {
  const box = document.getElementById("calDay");
  if (!box) return;
  const list = entriesOn(calSelected);
  box.innerHTML = `
    <div class="card">
      <div class="section-head">
        <h3>${esc(longDate(calSelected))}</h3>
        <button class="btn btn-primary" data-caladd="${calSelected}">+ Schedule workout</button>
      </div>
      ${list.length ? list.map(calEntryHTML).join("")
        : `<div class="empty"><div class="empty-icon">😴</div>Nothing scheduled. Enjoy the rest day, or add a workout.</div>`}
    </div>`;
}

function initCalendar() {
  const page = document.getElementById("calPage");

  page.addEventListener("click", ev => {
    const nav = ev.target.closest("[data-calnav]");
    if (nav) {
      const v = nav.dataset.calnav;
      if (v === "today") {
        calCursor = new Date(); calSelected = todayStr();
      } else {
        const n = Number(v);
        if (calView === "month") {
          calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + n, 1);
          const now = new Date();
          calSelected = (calCursor.getFullYear() === now.getFullYear() && calCursor.getMonth() === now.getMonth())
            ? todayStr() : dateStr(calCursor);
        } else {
          calCursor = addDays(calCursor, 7 * n);
          calSelected = dateStr(calCursor);
        }
      }
      drawCalendar();
      return;
    }

    const view = ev.target.closest("[data-calview]");
    if (view) { calView = view.dataset.calview; calCursor = parseDate(calSelected); drawCalendar(); return; }

    const add = ev.target.closest("[data-caladd]");
    if (add) { openScheduleModal({ date: add.dataset.caladd || calSelected }); return; }

    const act = ev.target.closest("[data-calact]");
    if (act) { handleCalAction(act.dataset.calact, act.dataset.id); return; }

    if (ev.target.closest("[data-calstart]")) return; // handled globally

    const cell = ev.target.closest("[data-caldate]");
    if (cell) {
      calSelected = cell.dataset.caldate;
      calCursor = parseDate(calSelected);
      drawCalendar();
      if (window.innerWidth <= 800) {
        document.getElementById("calDay").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  });

  drawCalendar();
}

function handleCalAction(action, id) {
  const all = getSchedule();
  const e = all.find(x => x.id === id);
  if (!e) return;

  if (action === "view") viewEntry(e);
  else if (action === "edit") openScheduleModal({ entry: e });
  else if (action === "done") {
    e.completed = true; e.completedAt = new Date().toISOString(); e.historyId = null;
    saveSchedule(all); drawCalendar();
  } else if (action === "undo") {
    e.completed = false; e.completedAt = null;
    saveSchedule(all); drawCalendar();
  } else if (action === "remove") {
    if (confirm(`Remove "${entryName(e)}" from ${longDate(e.date)}? Your workout history is not affected.`)) {
      saveSchedule(all.filter(x => x.id !== id)); drawCalendar();
    }
  }
}

// =====================================================
// SCHEDULE / EDIT / MOVE POP-UP
// =====================================================
function openScheduleModal(opts) {
  opts = opts || {};
  const entry = opts.entry || null;
  const ws = Store.load("workouts", []), ls = getFsLayouts();
  const overlay = document.createElement("div");
  overlay.className = "modal cal-modal";
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener("click", ev => { if (ev.target === overlay) close(); });

  if (!ws.length && !ls.length) {
    overlay.innerHTML = `
      <div class="modal-panel">
        <h2>Nothing to schedule yet</h2>
        <p class="muted" style="margin-bottom:18px">Create a workout or a four-square layout first. The sample ones are a quick way to start.</p>
        <div class="lv-endbtns">
          <a class="btn btn-primary" href="#start" id="goStart">Go to Start Workout</a>
          <a class="btn btn-ghost" href="#foursquare" id="goFs">Go to Four-Square Mode</a>
          <button class="btn btn-ghost" id="sClose">Close</button>
        </div>
      </div>`;
    ["goStart", "goFs", "sClose"].forEach(id => overlay.querySelector("#" + id).addEventListener("click", close));
    return;
  }

  const current = entry ? entry.kind + ":" + entry.refId : (opts.value || "");
  const date = entry ? entry.date : (opts.date || calSelected || todayStr());
  const opt = (val, label) => `<option value="${esc(val)}" ${val === current ? "selected" : ""}>${esc(label)}</option>`;

  overlay.innerHTML = `
    <form class="modal-panel" id="sForm" novalidate>
      <h2>${entry ? "Edit / move scheduled workout" : "Schedule a workout"}</h2>
      <label>What are you doing?
        <select class="input" id="sPick">
          <option value="">Choose one...</option>
          ${ws.length ? `<optgroup label="Workouts">${ws.map(w => opt("workout:" + w.id, w.name)).join("")}</optgroup>` : ""}
          ${ls.length ? `<optgroup label="Four-square layouts">${ls.map(l => opt("fs:" + l.id, l.name)).join("")}</optgroup>` : ""}
        </select>
      </label>
      <label>Date
        <input class="input" type="date" id="sDate" value="${esc(date)}">
      </label>
      <label>Note (optional)
        <input class="input" id="sNote" maxlength="200" value="${esc(entry ? entry.note || "" : "")}" placeholder="Example: Heavy day, go for a PR">
      </label>
      ${entry && entry.completed ? `<p class="muted" style="font-size:13px;margin-bottom:12px">This entry is marked completed. Moving it keeps it completed.</p>` : ""}
      <div class="form-error" id="sError" hidden></div>
      <div class="modal-buttons">
        <button type="button" class="btn btn-ghost" id="sCancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${entry ? "Save changes" : "Add to calendar"}</button>
      </div>
    </form>`;

  const $ = id => overlay.querySelector("#" + id);
  $("sCancel").addEventListener("click", close);

  $("sForm").addEventListener("submit", ev => {
    ev.preventDefault();
    const val = $("sPick").value, dateVal = $("sDate").value;
    const note = $("sNote").value.trim();
    let error = "";
    let kind = "", refId = "", src = null;

    if (!val) error = "Please choose a workout or layout.";
    else {
      kind = val.split(":")[0];
      refId = val.slice(kind.length + 1);
      src = kind === "fs" ? ls.find(x => x.id === refId) : ws.find(x => x.id === refId);
      if (!src) error = "That workout could not be found.";
    }
    if (!error && !validDateString(dateVal)) error = "Please pick a valid date.";

    if (error) { $("sError").textContent = error; $("sError").hidden = false; return; }

    const all = getSchedule();
    if (entry) {
      const e = all.find(x => x.id === entry.id);
      if (e) { e.kind = kind; e.refId = refId; e.name = src.name; e.date = dateVal; e.note = note; }
    } else {
      all.push({
        id: "sc_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
        kind, refId, name: src.name, date: dateVal, note,
        completed: false, historyId: null, completedAt: null
      });
    }
    if (!saveSchedule(all)) return;
    close();
    calSelected = dateVal; calCursor = parseDate(dateVal);
    if (document.getElementById("calRoot")) drawCalendar();
    showToast((entry ? "Updated: " : "Scheduled: ") + src.name + " — " + dayLabel(dateVal));
  });
}

// =====================================================
// VIEW A SCHEDULED WORKOUT (read-only)
// =====================================================
function viewEntry(e) {
  const src = entrySource(e);
  if (!src) { alert("That workout or layout was deleted. Use Edit / Move to pick another."); return; }

  let body = "";
  if (e.kind === "fs") {
    body = src.sections.map((sec, i) => `
      <div class="lv-group"><h4>${i + 1}. ${esc(sec.name)}</h4><ul class="lv-list">
        ${sec.items.map(it => `<li><span>${esc(it.name)}</span><span class="muted">${it.sets} × ${esc(plannedText(it))}</span></li>`).join("")}
      </ul></div>`).join("");
  } else {
    body = SECTIONS.map(sec => {
      const list = src[sec.key] || [];
      if (!list.length) return "";
      return `<div class="lv-group"><h4>${sec.icon} ${sec.label}</h4><ul class="lv-list">
        ${list.map(it => `<li><span>${esc(it.name)}</span><span class="muted">${it.sets} × ${esc(plannedText(it))}</span></li>`).join("")}
      </ul></div>`;
    }).join("");
  }

  const overlay = document.createElement("div");
  overlay.className = "modal cal-modal";
  overlay.innerHTML = `
    <div class="modal-panel">
      <h2>${esc(src.name)}</h2>
      <p class="muted" style="margin-bottom:14px">${longDate(e.date)}${e.note ? " · " + esc(e.note) : ""}</p>
      ${src.description ? `<p style="margin-bottom:14px">${esc(src.description)}</p>` : ""}
      ${body}
      <div class="modal-buttons" style="margin-top:14px">
        <button class="btn btn-ghost" id="vClose">Close</button>
        ${e.completed ? "" : `<button class="btn btn-primary" data-calstart="${e.id}">▶ Start</button>`}
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector("#vClose").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", ev => { if (ev.target === overlay) overlay.remove(); });
}

// =====================================================
// GLOBAL BUTTONS (calendar, dashboard, library)
// =====================================================
function startFromSchedule(id) {
  const e = getSchedule().find(x => x.id === id);
  if (!e) return;
  const src = entrySource(e);
  if (!src) { alert("That workout or layout was deleted. Use Edit / Move to pick another."); return; }
  document.querySelectorAll(".cal-modal").forEach(m => m.remove());
  if (e.kind === "fs") startFourSquare(e.refId, e.id);
  else startWorkout(e.refId, e.id);
}

document.addEventListener("click", ev => {
  const st = ev.target.closest("[data-calstart]");
  if (st) { startFromSchedule(st.dataset.calstart); return; }
  const sc = ev.target.closest("[data-schedule]");
  if (sc) openScheduleModal({ value: sc.dataset.schedule, date: todayStr() });
});

// ---------- Dashboard card ----------
function upcomingCardHTML() {
  const t = todayStr();
  const list = getSchedule()
    .filter(e => !e.completed && e.date >= t)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);
  if (!list.length) {
    return emptyCard("Upcoming workouts", "📅",
      `Nothing scheduled yet.<br>Plan one in the <a href="#calendar" style="color:var(--accent)">calendar</a>.`);
  }
  return `<div class="card"><h3>Upcoming workouts</h3>
    ${list.map(e => `
      <div class="qs-row">
        <div>
          <div class="picker-name">${e.kind === "fs" ? "▦ " : ""}${esc(entryName(e))}</div>
          <div class="muted picker-sub">${dayLabel(e.date)}</div>
        </div>
        ${entrySource(e) ? `<button class="btn ${e.date === t ? "btn-primary" : ""}" data-calstart="${e.id}">Start</button>` : ""}
      </div>`).join("")}
    <div style="margin-top:12px"><a class="btn btn-ghost" href="#calendar">Open calendar</a></div>
  </div>`;
}