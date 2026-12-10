// =====================================================
// TV DISPLAY MODE + KEYBOARD SHORTCUTS
// =====================================================
// Opening the app with ?mode=display switches it into TV mode.
const TV_MODE = new URLSearchParams(location.search).get("mode") === "display";
if (TV_MODE) document.body.classList.add("tv");

function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      const p = document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (err) { console.log("Full screen is not available:", err); }
}

// =====================================================
// TV HOME SCREEN (shown in TV mode instead of the normal pages)
// =====================================================
function tvMeta(kind, src) {
  return kind === "fs"
    ? `${fsCount(src)} exercises · ${fsEstimateText(src)}`
    : `${countExercises(src)} exercises · ${estimateText(src)}`;
}

function renderTvHome() {
  const view = document.getElementById("view");
  const t = todayStr();
  const today = getSchedule().filter(e => !e.completed && e.date === t && entrySource(e));
  const ws = Store.load("workouts", []);
  const ls = getFsLayouts();

  const tile = (attr, tag, name, meta, cls) => `
    <button class="tv-tile ${cls || ""}" ${attr}>
      <span class="tv-tag">${esc(tag)}</span>
      <span class="tv-name">${esc(name)}</span>
      <span class="tv-meta">${esc(meta)}</span>
    </button>`;

  let body = "";
  if (today.length) {
    body += `<h2 class="tv-h">Scheduled today</h2><div class="tv-grid">` +
      today.map(e => tile(`data-calstart="${e.id}"`,
        e.kind === "fs" ? "▦ Four-square" : "Workout",
        entryName(e), tvMeta(e.kind, entrySource(e)), "tv-today")).join("") + `</div>`;
  }
  if (ws.length) {
    body += `<h2 class="tv-h">Workouts</h2><div class="tv-grid">` +
      ws.map(w => tile(`data-start="${w.id}"`, w.category, w.name, tvMeta("workout", w))).join("") + `</div>`;
  }
  if (ls.length) {
    body += `<h2 class="tv-h">Four-square</h2><div class="tv-grid">` +
      ls.map(l => tile(`data-tvfs="${l.id}"`, "▦ Four-square", l.name, tvMeta("fs", l))).join("") + `</div>`;
  }
  if (!body) {
    body = `<div class="card big-empty tv-empty"><div class="empty">
      <div class="empty-icon">📺</div>
      <h3>Nothing to display yet</h3>
      Open LiftDeck normally (without <strong>?mode=display</strong>) in this same browser,
      add some workouts, then reload this page.</div></div>`;
  }

  view.innerHTML = `
    <div class="tv-home">
      <div class="tv-head">
        <div class="brand"><span class="brand-dot"></span> LiftDeck</div>
        <div class="tv-date">${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</div>
      </div>
                 <p class="tv-sub">Tap a workout to begin.</p>
      <div class="tv-code" id="tvCode"></div>
      ${body}
      <div class="tv-foot">
        <button class="btn" data-tvfull>⛶ Full screen</button>
        <a class="btn btn-ghost" href="${esc(location.pathname)}">Exit TV mode</a>
      </div>
    </div>`;

      window.scrollTo(0, 0);
  drawTvChip();
}

// =====================================================
// TV DISPLAY PAGE (normal mode): launcher + shortcut list
// =====================================================
function renderTvLauncher() {
  const url = location.href.split("#")[0].split("?")[0] + "?mode=display";
  return `
    <h1 class="page-title">TV Display</h1>
    <p class="page-sub">A big-screen view of your workout, made to be read from across the room.</p>
    <div class="grid">
      <div class="card">
        <h3>1. Switch to TV mode</h3>
        <p class="muted" style="font-size:14px;line-height:1.6;margin-bottom:14px">
          The app changes to a big-screen layout with no menus. You can also use the
          📺 TV mode button at the bottom of the sidebar.
        </p>
        <a class="btn btn-primary" href="?mode=display">📺 Open TV display</a>
      </div>

      <div class="card">
        <h3>2. Pick a workout</h3>
        <p class="muted" style="font-size:14px;line-height:1.6">
          Tap a big tile, then tap <strong>Start workout</strong>. Anything scheduled for today shows first.
        </p>
      </div>

      <div class="card">
        <h3>3. Control it</h3>
        <p class="muted" style="font-size:14px;line-height:1.6">
          Big buttons run along the bottom: previous, pause, skip, restart, +15 seconds, and end.
          In the next stage your iPhone will be able to press them too.
        </p>
      </div>

      <div class="card">
        <h3>Getting it onto your Roku TV</h3>
        <p class="muted" style="font-size:14px;line-height:1.6">
          Your Roku can't open this page by itself. In the Roku stage I'll walk you through mirroring
          your Windows computer to it (Win+K). Your workouts are saved in this browser, so use the same browser you build them in.
        </p>
        <p class="muted" style="font-size:13px;margin-top:12px">TV address:<br><code>${esc(url)}</code></p>
        <p class="muted" style="font-size:13px;margin-top:10px">If you have a keyboard, Space pauses and F toggles full screen.</p>
      </div>
    </div>`;
}

// =====================================================
// CLICKS
// =====================================================
document.addEventListener("click", e => {
  const f = e.target.closest("[data-tvfs]");
  if (f) { startFourSquare(f.dataset.tvfs); return; }
  if (e.target.closest("[data-tvfull]")) toggleFullscreen();
});

// =====================================================
// KEYBOARD SHORTCUTS
// (they press the same on-screen buttons, so everything behaves identically)
// =====================================================
function sessionInfo() {
  if (live && liveEl) return { root: liveEl, pre: "lv", s: live };
  if (fs && fsEl) return { root: fsEl, pre: "fs", s: fs };
  return null;
}

document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const info = sessionInfo();
  const tag = e.target.tagName;
  const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  const k = e.key.toLowerCase();

  // ----- During a workout -----
  if (info) {
    const root = info.root, pre = info.pre, phase = info.s.phase;
    const press = name => {
      const b = root.querySelector(`[data-${pre}="${name}"]`);
      if (!b) return false;
      e.preventDefault();
      b.click();
      return true;
    };

    // Enter inside the weight or reps box finishes the set
    if (typing) {
      if (k === "enter" && /^(lv|fs)(Weight|Reps)$/.test(e.target.id)) press("setdone");
      return;
    }
    // While the "End workout?" pop-up is open, only Esc works
    if (root.querySelector(".modal")) {
      if (k === "escape") press("endcancel");
      return;
    }

    if (k === " ") e.preventDefault();   // stops the page from scrolling
    if (e.repeat) return;

    if (phase === "idle") {
      if (k === " " || k === "enter") press("start");
      return;
    }
    if (phase !== "ready" && phase !== "work" && phase !== "rest") return;

    if (k === " ") press("pause");
    else if (k === "enter") {
      if (phase === "work") { if (root.querySelector("#lvWeight, #fsWeight")) press("setdone"); }
      else press("skipphase");
    }
    else if (k === "arrowright") press(pre === "fs" ? "skipex" : "next");
    else if (k === "arrowleft" || k === "p") press("prev");
    else if (k === "n") press("next");
    else if (k === "r") press("restart");
    else if (k === "s") press("skipphase");
    else if (k === "+" || k === "=") press("add");
    else if (k === "escape") press("end");
    else if (k === "f") toggleFullscreen();
    return;
  }

  // ----- TV home screen: move between tiles -----
  if (!TV_MODE || typing) return;
  if (k === "f") { toggleFullscreen(); return; }
  const tiles = [...document.querySelectorAll(".tv-tile")];
  if (!tiles.length) return;
  const i = tiles.indexOf(document.activeElement);
  let to = null;
  if (k === "arrowright" || k === "arrowdown") to = i < 0 ? tiles[0] : tiles[(i + 1) % tiles.length];
  else if (k === "arrowleft" || k === "arrowup") to = i < 0 ? tiles[0] : tiles[(i - 1 + tiles.length) % tiles.length];
  if (to) {
    e.preventDefault();
    to.focus();
    to.scrollIntoView({ block: "center", behavior: "smooth" });
  }
});

// Some browsers click a focused button when Space is released. Block that during workouts.
document.addEventListener("keyup", e => {
  if (e.key !== " ") return;
  const info = sessionInfo();
  if (!info || info.root.querySelector(".modal")) return;
  const tag = e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  e.preventDefault();
});