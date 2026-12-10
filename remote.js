// =====================================================
// PHONE REMOTE (Firebase Realtime Database)
// The TV window ("host") publishes its state. The phone ("remote") sends commands.
// =====================================================
const REMOTE_MODE = new URLSearchParams(location.search).get("mode") === "remote";
if (REMOTE_MODE) document.body.classList.add("remote");

const FB_BASE = "https://www.gstatic.com/firebasejs/13.1.0/";
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // no 0, O, 1, I, or L
const REMOTE_ACTIONS = ["start", "cancel", "pause", "prev", "next", "skipex", "skipphase", "add",
  "restart", "setdone", "end", "endsave", "enddiscard", "endcancel", "dash", "repeat", "launch"];

let FB = null, fbPromise = null;
const host = { status: "off", code: "", err: "", online: false, lastSig: "", lastPub: 0, lastLock: 0, hold: 0, timer: null, unsubs: [] };
const rem = { status: "join", code: "", err: "", online: true, state: null, unsubs: [], tick: null, pillMode: "", booted: false };

// ---------- Setup helpers ----------
function fbConfigured() {
  const c = window.FIREBASE_CONFIG;
  return !!(c && c.apiKey && c.databaseURL && !/PASTE|YOUR/i.test(c.apiKey + c.databaseURL));
}
function serverNow() { return Date.now() + (FB ? FB.offset : 0); }
function makeCode() {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return Array.from(b, x => CODE_CHARS[x % CODE_CHARS.length]).join("");
}
function isPerm(err) { return /PERMISSION_DENIED/i.test(String((err && (err.code || "")) + " " + (err && err.message || ""))); }

function fbErrText(err) {
  const raw = String((err && err.code) || "") + " " + String((err && err.message) || err || "");
  if (/not-configured/.test(raw)) return "Firebase isn't set up yet. Paste your config into firebase-config.js.";
  if (/operation-not-allowed|admin-restricted/i.test(raw)) return "Anonymous sign-in isn't turned on. In Firebase: Authentication, Sign-in method, Anonymous, Enable.";
  if (/api-key/i.test(raw)) return "The apiKey in firebase-config.js looks wrong. Copy it again from Firebase.";
  if (/PERMISSION_DENIED/i.test(raw)) return "Firebase refused the request. Check that you published the database rules from the setup steps.";
  if (/notfound/.test(raw)) return "No TV found with that code. Check the code, and make sure the TV display is open with the phone remote turned on.";
  if (/timeout/.test(raw)) return "Couldn't reach Firebase. Check your internet connection and try again.";
  if (/dynamically imported|Importing a module|Failed to fetch/i.test(raw)) return "Couldn't load Firebase. Are you online?";
  return "Something went wrong: " + (err && err.message ? err.message : String(err));
}

// Loads Firebase only when it's needed, so the app still works without it.
function fbInit() {
  if (FB) return Promise.resolve(FB);
  if (fbPromise) return fbPromise;
  fbPromise = (async () => {
    if (!fbConfigured()) throw new Error("not-configured");
    const [appM, authM, dbM] = await Promise.all([
      import(FB_BASE + "firebase-app.js"),
      import(FB_BASE + "firebase-auth.js"),
      import(FB_BASE + "firebase-database.js")
    ]);
    const app = appM.getApps().length ? appM.getApp() : appM.initializeApp(window.FIREBASE_CONFIG);
    const auth = authM.getAuth(app);
    if (auth.authStateReady) await auth.authStateReady();
    if (!auth.currentUser) await authM.signInAnonymously(auth);
    const db = dbM.getDatabase(app);
    const fb = { app, auth, db, m: dbM, uid: auth.currentUser.uid, offset: 0 };
    dbM.onValue(dbM.ref(db, ".info/serverTimeOffset"), s => { fb.offset = s.val() || 0; });
    FB = fb;
    return fb;
  })().catch(err => { fbPromise = null; throw err; });
  return fbPromise;
}

// ---------- Only one window may act as the TV ----------
const TAB_ID = (() => {
  try {
    let id = sessionStorage.getItem("ld_tab");
    if (!id) { id = "t" + Math.random().toString(36).slice(2, 9); sessionStorage.setItem("ld_tab", id); }
    return id;
  } catch (e) { return "t" + Math.random().toString(36).slice(2, 9); }
})();
function lockRead() { try { return JSON.parse(localStorage.getItem("liftdeck_remoteLock") || "null"); } catch (e) { return null; } }
function lockWrite() { try { localStorage.setItem("liftdeck_remoteLock", JSON.stringify({ id: TAB_ID, ts: Date.now() })); } catch (e) {} }
function lockMine() { const l = lockRead(); return !!l && l.id === TAB_ID; }
function lockFree() { const l = lockRead(); return !l || Date.now() - l.ts > 9000; }

// =====================================================
// HOST (the TV window)
// =====================================================
function homeList() {
  const t = todayStr(), out = [], seen = new Set();
  const add = (k, id, n, m, d) => {
    const key = k + id;
    if (seen.has(key) || out.length >= 24) return;
    seen.add(key);
    out.push({ k, id, n: String(n).slice(0, 40), m, d: d ? 1 : 0 });
  };
  getSchedule().filter(e => !e.completed && e.date === t && entrySource(e)).forEach(e => {
    const k = e.kind === "fs" ? "fs" : "workout";
    add(k, e.refId, entryName(e), tvMeta(k, entrySource(e)), true);
  });
  Store.load("workouts", []).forEach(w => add("workout", w.id, w.name, tvMeta("workout", w)));
  getFsLayouts().forEach(l => add("fs", l.id, l.name, tvMeta("fs", l)));
  return out;
}

// A short fingerprint of everything that matters. We publish when it changes.
function hostSig() {
  const info = sessionInfo();
  if (!info) return "home|" + JSON.stringify(homeList());
  const s = info.s;
  return [info.pre, s.phase, s.phaseDur, s.phaseStart, s.phasePaused, s.pausedAt !== null ? 1 : 0,
    s.idx, s.setNum, s.secIdx, s.startedAt, s.totalPaused, Object.keys(s.logs).length,
    info.root.querySelector(".modal") ? 1 : 0, s.record ? s.record.id : ""].join("|");
}

function hostSnapshot(sig) {
  const out = { v: 1, at: serverNow(), sig };
  const info = sessionInfo();
  if (!info) { out.screen = "home"; out.list = homeList(); return out; }

  const s = info.s, isFs = info.pre === "fs", root = info.root;
  out.mode = isFs ? "fs" : "lv";
  out.title = isFs ? s.layout.name : s.workout.name;
  out.phase = s.phase;
  out.paused = s.pausedAt !== null;
  out.ending = !!root.querySelector(".modal");
  out.canSave = !!root.querySelector(`[data-${info.pre}="endsave"]`);

  if (s.phase === "idle") { out.screen = "overview"; return out; }
  if (s.phase === "done") {
    const r = s.record;
    out.screen = "summary";
    out.summary = { status: r.status, time: fmtClock(r.durationSeconds), pct: r.completionPct,
                    sets: r.setsDone + "/" + r.totalSets, prs: r.prs.length };
    return out;
  }

  out.screen = "workout";
  const it = isFs ? fsItem(s) : s.items[s.idx];
  out.name = s.phase === "rest" ? "Rest" : it.name;
  if (s.phase === "work") out.sub = `Set ${s.setNum} of ${it.sets} · ${plannedText(it)}`;
  else if (s.phase === "ready") out.sub = `${it.sets} × ${plannedText(it)}`;
  else out.sub = `Finished set ${s.setNum} of ${it.sets} · ${it.name}`;
  out.section = isFs ? fsSec(s).name : it.section;
  out.pos = isFs
    ? `Square ${s.secIdx + 1} of ${s.sections.length} · exercise ${s.idx + 1} of ${fsSec(s).items.length}`
    : `Exercise ${s.idx + 1} of ${s.items.length}`;

  const nx = isFs ? fsNextTarget(s) : nextTarget(s);
  out.next = s.phase === "ready" ? null
    : nx ? (nx.square ? nx.square + ": " : "") + `${nx.item.name} · set ${nx.setNum} of ${nx.item.sets}`
    : "That's the last set";

  const total = isFs ? s.sections.reduce((n, sec) => n + fsTotalSets(sec.items), 0)
                     : s.items.reduce((n, i) => n + i.sets, 0);
  out.pct = Math.round(Object.keys(s.logs).length / total * 100);

  const running = s.pausedAt === null, el = phaseElapsedMs(s);
  out.timer = s.phaseDur > 0
    ? { kind: "down", ms: Math.max(0, s.phaseDur * 1000 - el), running }
    : { kind: "up", ms: Math.max(0, el), running };
  out.overall = { ms: Math.max(0, overallMs(s)), running };

  out.canDone = !!root.querySelector(`[data-${info.pre}="setdone"]`);
  out.doneLabel = it.type === "reps" ? "Set done" : "Finish early";
  out.canSkip = !!root.querySelector(`[data-${info.pre}="skipphase"]`);
  return out;
}

async function hostPublish(sig) {
  try {
    const m = FB.m;
    await m.set(m.ref(FB.db, `sessions/${host.code}/state`), JSON.stringify(hostSnapshot(sig)));
  } catch (err) {
    host.lastSig = "";
    host.hold = Date.now() + 3000;
    console.log("Could not publish state:", err);
  }
}

function hostTick() {
  if (host.status !== "on") return;
  const now = Date.now();
  if (now - host.lastLock > 2500) {
    host.lastLock = now;
    if (!lockMine()) { hostStop(false, "Another window is now acting as the TV."); return; }
    lockWrite();
  }
  if (now < host.hold) return;
  const sig = hostSig();
  if (sig !== host.lastSig || now - host.lastPub > 10000) {
    host.lastSig = sig;
    host.lastPub = now;
    hostPublish(sig);
  }
}

// Runs a command from the phone by pressing the same on-screen buttons you would.
function hostCommand(c) {
  if (!c || typeof c.a !== "string" || !REMOTE_ACTIONS.includes(c.a)) return;
  if (typeof c.t === "number" && Math.abs(serverNow() - c.t) > 20000) return;   // ignore old commands

  if (c.a === "launch") {
    if (live || fs || typeof c.id !== "string") return;
    if (c.k === "fs") { if (getFsLayouts().some(x => x.id === c.id)) startFourSquare(c.id); }
    else if (Store.load("workouts", []).some(x => x.id === c.id)) startWorkout(c.id);
  } else {
    const info = sessionInfo();
    if (!info) return;
    const click = name => {
      const b = info.root.querySelector(`[data-${info.pre}="${name}"]`);
      if (b) b.click();
      return !!b;
    };
    const modalOpen = !!info.root.querySelector(".modal");
    if (c.a === "endsave" || c.a === "enddiscard") { if (!modalOpen) click("end"); click(c.a); }
    else if (c.a === "endcancel") click("endcancel");
    else if (!modalOpen) click(c.a);
  }
  setTimeout(hostTick, 60);   // publish the result right away
}

function hostCleanup() {
  clearInterval(host.timer);
  host.timer = null;
  host.unsubs.forEach(u => { try { u(); } catch (e) {} });
  host.unsubs = [];
}

async function hostStart(forceNew) {
  if (host.status === "connecting") return;
  hostCleanup();
  host.status = "connecting"; host.err = "";
  hostUI();
  lockWrite();
  try {
    const fb = await fbInit();
    const m = fb.m;
    const saved = Store.load("remoteHost", null);
    let code = (!forceNew && saved && saved.code) ? saved.code : "";
    let claimed = false;

    for (let i = 0; i < 3 && !claimed; i++) {
      if (!code) code = makeCode();
      try {
        await m.set(m.ref(fb.db, `sessions/${code}/host`), fb.uid);
        claimed = true;
      } catch (err) {
        if (!isPerm(err)) throw err;
        code = "";   // that code isn't ours, so try a fresh one
      }
    }
    if (!claimed) throw new Error("PERMISSION_DENIED");

    host.code = code;
    Store.save("remoteHost", { on: true, code });
    await m.set(m.ref(fb.db, `sessions/${code}/commands`), null);

    host.unsubs.push(m.onChildAdded(m.ref(fb.db, `sessions/${code}/commands`), snap => {
      const c = snap.val();
      m.remove(snap.ref).catch(() => {});
      hostCommand(c);
    }));
    host.unsubs.push(m.onValue(m.ref(fb.db, ".info/connected"), s => { host.online = !!s.val(); hostUI(); }));

    host.status = "on";
    host.lastSig = ""; host.lastPub = 0; host.hold = 0; host.lastLock = Date.now();
    host.timer = setInterval(hostTick, 250);
    hostUI();
  } catch (err) {
    hostCleanup();
    host.status = "error";
    host.err = fbErrText(err);
    hostUI();
  }
}

async function hostStop(deleteSession, message) {
  const code = host.code;
  hostCleanup();
  if (deleteSession && FB && code) {
    try {
      const m = FB.m;
      await m.update(m.ref(FB.db), {
        [`sessions/${code}/state`]: null,
        [`sessions/${code}/commands`]: null,
        [`sessions/${code}/host`]: null
      });
    } catch (err) { console.log("Could not clean up:", err); }
  }
  host.status = message ? "other" : "off";
  host.err = message || "";
  if (deleteSession) host.code = "";
  hostUI();
}

// Called once when the app opens.
function remoteBoot() {
  if (REMOTE_MODE || !fbConfigured()) return;
  const saved = Store.load("remoteHost", null);
  if (!saved || !saved.on) return;
  if (TV_MODE || lockFree() || lockMine()) hostStart(false);
  else { host.status = "other"; host.err = "Another window is acting as the TV."; }
}

// ---------- Host screens ----------
function hostUI() { drawRemotePage(); drawTvChip(); }

function drawTvChip() {
  const el = document.getElementById("tvCode");
  if (!el) return;
  if (!fbConfigured()) { el.innerHTML = ""; return; }
  if (host.status === "on") {
    el.innerHTML = `<span class="tv-code-label">Phone remote code</span><strong>${esc(host.code)}</strong>
      <span class="tv-code-state ${host.online ? "ok" : "warn"}">${host.online ? "Connected" : "Reconnecting…"}</span>`;
  } else if (host.status === "connecting") {
    el.innerHTML = `<span class="tv-code-label">Connecting the phone remote…</span>`;
  } else {
    el.innerHTML = `${host.err ? `<span class="tv-code-state warn">${esc(host.err)}</span>` : ""}
      <button class="btn" data-remote="${host.status === "other" ? "claim" : "on"}">${host.status === "other" ? "Use this window as the TV" : "Turn on phone remote"}</button>`;
  }
}

function renderRemotePage() {
  return `
    <h1 class="page-title">Phone Remote</h1>
    <p class="page-sub">Use your phone as a remote for the workout on your TV.</p>
    <div id="remPage"><div id="remBody"></div></div>`;
}

function drawRemotePage() {
  const box = document.getElementById("remBody");
  if (!box) return;
  const url = location.origin + location.pathname + "?mode=remote";
  let html = "";

  if (!fbConfigured()) {
    html = `<div class="card"><h3>Not set up yet</h3>
      <p class="muted rm-p">The phone remote needs a free Firebase project. Follow the setup steps, paste your config into
      <code>firebase-config.js</code>, then reload this page. Everything else in LiftDeck works without it.</p></div>`;
  } else if (host.status === "on") {
    html = `
      <div class="card">
        <h3>Your remote code</h3>
        <div class="rm-bigcode">${esc(host.code)}</div>
        <p class="rm-p"><span class="tv-code-state ${host.online ? "ok" : "warn"}">${host.online ? "Connected" : "Reconnecting…"}</span>
          <span class="muted"> This window is acting as the TV.</span></p>
        <div class="ex-actions">
          <button class="btn" data-remote="new">New code</button>
          <button class="btn btn-danger" data-remote="off">Turn off</button>
        </div>
      </div>
      <div class="card" style="margin-top:18px">
        <h3>On your phone</h3>
        <p class="muted rm-p">Open this address and type the code:</p>
        <p class="rm-p"><code>${esc(url)}</code></p>
        <a class="btn btn-ghost" href="?mode=remote" target="_blank" rel="noopener">Open the remote in a new tab (to test)</a>
      </div>`;
  } else if (host.status === "connecting") {
    html = `<div class="card"><h3>Connecting…</h3><p class="muted rm-p">Setting up your remote.</p></div>`;
  } else {
    const other = host.status === "other";
    html = `<div class="card">
      <h3>${other ? "Another window is the TV" : "Phone remote is off"}</h3>
      ${host.err ? `<p class="form-error">${esc(host.err)}</p>` : ""}
      <p class="muted rm-p">${other
        ? "Only one window can act as the TV at a time."
        : "Turn it on to get a code. Your phone types the code to connect."}</p>
      <button class="btn btn-primary" data-remote="${other ? "claim" : "on"}">${other ? "Use this window as the TV" : "Turn on phone remote"}</button>
    </div>`;
  }
  box.innerHTML = html;
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-remote]");
  if (!b) return;
  const a = b.dataset.remote;
  const saved = Store.load("remoteHost", null) || {};
  if (a === "on" || a === "claim") { Store.save("remoteHost", { on: true, code: saved.code || "" }); hostStart(false); }
  else if (a === "off") { Store.save("remoteHost", { on: false, code: "" }); hostStop(true); }
  else if (a === "new") { Store.save("remoteHost", { on: true, code: "" }); hostStop(true).then(() => hostStart(true)); }
});

// =====================================================
// REMOTE (the phone)
// =====================================================
function renderRemoteApp() {
  const view = document.getElementById("view");
  if (!view.querySelector("#rmRoot")) view.innerHTML = `<div id="rmRoot" class="rm-root"></div>`;
  drawRemote();
  if (!rem.booted) {
    rem.booted = true;
    const saved = Store.load("remoteCode", "");
    if (saved && fbConfigured()) remoteConnect(saved);
  }
}

function remoteDisconnect() {
  rem.unsubs.forEach(u => { try { u(); } catch (e) {} });
  rem.unsubs = [];
  clearInterval(rem.tick);
  rem.tick = null;
  rem.state = null;
}

async function remoteConnect(code) {
  remoteDisconnect();
  rem.code = code; rem.status = "connecting"; rem.err = "";
  drawRemote();
  try {
    const fb = await fbInit();
    const m = fb.m;
    let first = true;

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 12000);
      rem.unsubs.push(m.onValue(m.ref(fb.db, `sessions/${code}/state`), snap => {
        const raw = snap.val();
        if (first) {
          first = false;
          clearTimeout(timer);
          if (raw == null) { reject(new Error("notfound")); return; }
          resolve();
        }
        let st = null;
        if (raw != null) { try { st = JSON.parse(raw); } catch (e) {} }
        const changed = !st || !rem.state || rem.state.sig !== st.sig;
        rem.state = st;
        if (rem.status === "connected") { if (changed) drawRemote(); else remoteTick(); }
      }, err => { clearTimeout(timer); reject(err); }));
    });

    rem.unsubs.push(m.onValue(m.ref(fb.db, ".info/connected"), s => { rem.online = !!s.val(); remoteTick(); }));
    rem.status = "connected";
    Store.save("remoteCode", code);
    rem.tick = setInterval(remoteTick, 250);
    requestWake();   // keep the phone screen on (works on secure https pages)
    drawRemote();
  } catch (err) {
    remoteDisconnect();
    rem.status = "error";
    rem.err = fbErrText(err);
    drawRemote();
  }
}

async function remoteSend(action, extra) {
  if (!FB || rem.status !== "connected") return;
  if (navigator.vibrate) navigator.vibrate(12);
  try {
    const m = FB.m;
    await m.push(m.ref(FB.db, `sessions/${rem.code}/commands`),
      Object.assign({ a: action, t: m.serverTimestamp() }, extra || {}));
  } catch (err) {
    console.log("Could not send command:", err);
    rem.err = fbErrText(err);
  }
}

function remoteMode() {
  if (!rem.online) return "reconnecting";
  const st = rem.state;
  return st && serverNow() - st.at < 25000 ? "ok" : "offline";
}

function remoteMs(t, at) {
  const d = t.running ? Math.max(0, serverNow() - at) : 0;
  return t.kind === "down" ? Math.max(0, t.ms - d) : t.ms + d;
}

function remoteTick() {
  if (!REMOTE_MODE || rem.status !== "connected") return;
  const mode = remoteMode();
  if (mode !== rem.pillMode) { drawRemote(); return; }
  const st = rem.state;
  if (!st) return;
  const t = document.getElementById("rmTime");
  if (t && st.timer) {
    const ms = remoteMs(st.timer, st.at);
    t.textContent = fmtClock(st.timer.kind === "down" ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
    t.classList.toggle("urgent", st.timer.kind === "down" && st.timer.running && ms <= 3000);
  }
  const o = document.getElementById("rmOverall");
  if (o && st.overall) o.textContent = fmtClock(remoteMs(st.overall, st.at) / 1000);
}

// ---------- Phone screens ----------
function drawRemote() {
  const root = document.getElementById("rmRoot");
  if (!root) return;
  let html;
  if (!fbConfigured()) {
    html = `<div class="rm-card"><h2>Not set up yet</h2>
      <p class="muted">Firebase isn't configured. Paste your config into firebase-config.js, then reload.</p></div>`;
  } else if (rem.status === "connecting") {
    html = `<div class="rm-center"><div class="rm-spin"></div><p class="muted">Connecting…</p></div>`;
  } else if (rem.status === "connected") {
    rem.pillMode = remoteMode();
    html = connectedHTML();
  } else {
    html = joinHTML();
  }
  root.innerHTML = html;
  remoteTick();
}

function joinHTML() {
  return `
    <div class="rm-head"><span class="brand"><span class="brand-dot"></span> LiftDeck</span></div>
    <div class="rm-card">
      <h2>Connect to your TV</h2>
      <p class="muted">Type the 6-character code shown on the TV.</p>
      <form id="rmJoin" novalidate>
        <input class="input rm-input" maxlength="6" autocomplete="off" autocorrect="off"
               autocapitalize="characters" spellcheck="false" placeholder="ABC123" value="${esc(rem.code)}">
        ${rem.err ? `<div class="form-error">${esc(rem.err)}</div>` : ""}
        <button class="rm-btn primary" type="submit">Connect</button>
      </form>
    </div>`;
}

function connectedHTML() {
  const st = rem.state, mode = rem.pillMode;
  const pill = mode === "ok" ? `<span class="rm-pill ok">Connected</span>`
    : mode === "reconnecting" ? `<span class="rm-pill warn">Reconnecting…</span>`
    : `<span class="rm-pill bad">TV offline</span>`;
  const head = `<div class="rm-head">${pill}<span class="muted">Code ${esc(rem.code)}</span>
                <button class="rm-link" data-rm="leave">Change</button></div>`;
  const banner = mode === "offline"
    ? `<div class="rm-banner">The TV isn't responding. Make sure the TV display is open with the phone remote turned on.</div>` : "";

  if (!st) {
    return head + `<div class="rm-card"><h2>Remote turned off</h2>
      <p class="muted">The TV stopped sharing. Turn the remote back on in LiftDeck, then reconnect.</p>
      <button class="rm-btn primary" data-rm="retry">Reconnect</button></div>`;
  }
  let body = "";
  if (st.screen === "home") body = remoteHomeHTML(st);
  else if (st.screen === "overview") body = remoteOverviewHTML(st);
  else if (st.screen === "summary") body = remoteSummaryHTML(st);
  else body = remoteWorkoutHTML(st);
  return head + banner + body + (st.ending ? remoteEndSheet(st) : "");
}

function remoteHomeHTML(st) {
  const list = st.list || [];
  if (!list.length) {
    return `<div class="rm-card"><h2>No workouts yet</h2><p class="muted">Add workouts in LiftDeck on your computer.</p></div>`;
  }
  return `<h2 class="rm-h">Pick a workout</h2><div class="rm-list">` + list.map(w => `
    <button class="rm-item" data-rl="${esc(w.k)}" data-rid="${esc(w.id)}">
      <span class="rm-tag">${w.d ? "Today · " : ""}${w.k === "fs" ? "Four-square" : "Workout"}</span>
      <span class="rm-item-name">${esc(w.n)}</span>
      <span class="muted">${esc(w.m)}</span>
    </button>`).join("") + `</div>`;
}

function remoteOverviewHTML(st) {
  return `<div class="rm-card"><span class="rm-phase">READY</span>
      <div class="rm-name">${esc(st.title)}</div>
      <p class="muted">Tap start when you're ready.</p></div>
    <button class="rm-btn primary" data-ra="start">Start workout</button>
    <button class="rm-btn" data-ra="cancel">Cancel</button>`;
}

function remoteSummaryHTML(st) {
  const s = st.summary;
  return `<div class="rm-card"><span class="rm-phase">${esc(s.status.toUpperCase())}</span>
      <div class="rm-name">${esc(st.title)}</div>
      <div class="rm-stats">
        <div><strong>${esc(s.time)}</strong><span>Time</span></div>
        <div><strong>${s.pct}%</strong><span>Complete</span></div>
        <div><strong>${esc(s.sets)}</strong><span>Sets</span></div>
      </div>
      ${s.prs ? `<p class="muted">New personal records: ${s.prs}</p>` : ""}
      <p class="muted">Add notes on the computer. This workout is saved in History.</p></div>
    <button class="rm-btn primary" data-ra="dash">Back to TV home</button>
    <button class="rm-btn" data-ra="repeat">Repeat workout</button>`;
}

function remoteWorkoutHTML(st) {
  const fsMode = st.mode === "fs";
  const phaseName = { ready: "GET READY", work: "WORK", rest: "REST" }[st.phase] || "";
  return `
    <div class="rm-card phase-${st.phase}">
      <span class="rm-phase">${phaseName}</span>
      <div class="rm-name">${esc(st.name)}</div>
      <div class="rm-sub">${esc(st.sub)}</div>
      <div class="rm-time" id="rmTime">0:00</div>
      ${st.paused ? `<div class="rm-paused">PAUSED</div>` : ""}
      <div class="rm-over">Workout <span id="rmOverall">0:00</span> · ${st.pct}% done</div>
      <div class="rm-bar"><div style="width:${st.pct}%"></div></div>
      <div class="rm-pos">${esc(st.section)} · ${esc(st.pos)}</div>
    </div>
    ${st.phase === "work" && st.canDone ? `<button class="rm-btn primary" data-ra="setdone">${esc(st.doneLabel)}</button>` : ""}
    ${st.phase !== "work" && st.canSkip ? `<button class="rm-btn primary" data-ra="skipphase">${st.phase === "ready" ? "Skip countdown" : "Skip rest"}</button>` : ""}
    <div class="rm-grid">
      <button class="rm-btn" data-ra="prev">${fsMode ? "Prev square" : "Previous"}</button>
      <button class="rm-btn" data-ra="pause">${st.paused ? "Resume" : "Pause"}</button>
      <button class="rm-btn" data-ra="${fsMode ? "skipex" : "next"}">${fsMode ? "Skip exercise" : "Next"}</button>
      <button class="rm-btn" data-ra="add">+15 sec</button>
      <button class="rm-btn" data-ra="restart">Restart timer</button>
      ${fsMode ? `<button class="rm-btn" data-ra="next">Next square</button>` : `<button class="rm-btn danger" data-ra="end">End</button>`}
    </div>
    ${fsMode ? `<button class="rm-btn danger" data-ra="end">End workout</button>` : ""}
    ${st.next ? `<div class="rm-next"><span class="muted">UP NEXT</span><strong>${esc(st.next)}</strong></div>` : ""}`;
}

function remoteEndSheet(st) {
  return `<div class="rm-sheet"><div class="rm-sheetp">
      <h2>End workout?</h2>
      ${st.canSave ? `<button class="rm-btn primary" data-ra="endsave">Save and finish</button>`
                   : `<p class="muted">No sets completed yet, so there's nothing to save.</p>`}
      <button class="rm-btn danger" data-ra="enddiscard">Discard workout</button>
      <button class="rm-btn" data-ra="endcancel">Keep going</button>
    </div></div>`;
}

// ---------- Phone taps ----------
document.addEventListener("click", e => {
  if (!REMOTE_MODE) return;
  const ra = e.target.closest("[data-ra]");
  if (ra) { remoteSend(ra.dataset.ra); return; }
  const rl = e.target.closest("[data-rl]");
  if (rl) { remoteSend("launch", { k: rl.dataset.rl, id: rl.dataset.rid }); return; }
  const rm = e.target.closest("[data-rm]");
  if (rm) {
    if (rm.dataset.rm === "retry") remoteConnect(rem.code);
    else if (rm.dataset.rm === "leave") {
      remoteDisconnect();
      Store.save("remoteCode", "");
      rem.status = "join"; rem.err = ""; rem.code = "";
      drawRemote();
    }
  }
});

document.addEventListener("submit", e => {
  if (e.target.id !== "rmJoin") return;
  e.preventDefault();
  const code = e.target.querySelector("input").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 6) { rem.err = "Codes are 6 letters and numbers."; rem.code = code; drawRemote(); return; }
  remoteConnect(code);
});