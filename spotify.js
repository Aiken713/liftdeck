// =====================================================
// SPOTIFY CONTROLLER + MINIPLAYER
// Music plays on your Roku's Spotify app. LiftDeck only controls it.
// =====================================================
const SP_AUTH = "https://accounts.spotify.com/authorize";
const SP_TOKEN = "https://accounts.spotify.com/api/token";
const SP_API = "https://api.spotify.com/v1";
const SP_SCOPES = "user-read-playback-state user-modify-playback-state user-read-currently-playing";

const sp = { player: null, polledAt: 0, devices: [], err: "", nextPoll: 0, backoff: 0, polling: false, noDevice: false };
const mini = {
  el: null, html: "", pref: Store.load("miniPref", "compact"), expanded: false,
  autoDismissed: false, pos: Store.load("miniPos", null), showDevices: false, drag: null
};

class SpErr extends Error { constructor(code, msg) { super(msg || String(code)); this.code = code; } }

function musicSource() { return Store.load("musicSource", "none") === "spotify" ? "spotify" : "none"; }
function spConfigured() {
  const c = window.SPOTIFY_CONFIG;
  return !!(c && c.clientId && !/PASTE|YOUR/i.test(c.clientId));
}
function spRedirect() { return location.origin + location.pathname.replace(/index\.html$/, ""); }
function spTokens() { return Store.load("spTokens", null); }
function spActive() {
  return !REMOTE_MODE && musicSource() === "spotify" && spConfigured() && !!spTokens() && document.visibilityState === "visible";
}

// ---------- Sign-in (official Spotify login, PKCE, no secret) ----------
function spRandom(n) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, x => chars[x % chars.length]).join("");
}
async function spChallenge(v) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function spPost(body) {
  return fetch(SP_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body)
  });
}

async function spSignIn() {
  if (!spConfigured()) { location.hash = "settings"; return; }
  if (location.hostname === "localhost") {
    alert("Open the app at http://127.0.0.1:5500 instead of localhost. Spotify doesn't allow localhost.");
    return;
  }
  const verifier = spRandom(64), state = spRandom(16);
  Store.save("spPkce", { verifier, state, t: Date.now() });
  const params = new URLSearchParams({
    client_id: window.SPOTIFY_CONFIG.clientId, response_type: "code", redirect_uri: spRedirect(),
    state, code_challenge_method: "S256", code_challenge: await spChallenge(verifier), scope: SP_SCOPES
  });
  location.assign(SP_AUTH + "?" + params);
}

async function spHandleCallback() {
  const q = new URLSearchParams(location.search);
  const code = q.get("code"), err = q.get("error"), state = q.get("state");
  if (!code && !err) return;
  history.replaceState({}, "", location.pathname + location.hash);   // hide the one-time code
  const saved = Store.load("spPkce", null);
  Store.save("spPkce", null);

  if (err) { sp.err = err === "access_denied" ? "Spotify sign-in was cancelled." : "Spotify sign-in failed: " + err; return; }
  if (!saved || saved.state !== state || Date.now() - saved.t > 600000) {
    sp.err = "Spotify sign-in couldn't be verified. Please try connecting again from this same tab.";
    return;
  }
  try {
    const res = await spPost({
      client_id: window.SPOTIFY_CONFIG.clientId, grant_type: "authorization_code", code,
      redirect_uri: spRedirect(), code_verifier: saved.verifier
    });
    if (!res.ok) throw new Error("token " + res.status);
    const j = await res.json();
    spSaveTokens(j, j.refresh_token);
    Store.save("musicSource", "spotify");
    sp.err = "";
  } catch (e) {
    sp.err = "Couldn't finish connecting to Spotify. Check the Redirect URI in your Spotify app settings.";
  }
}

function spSaveTokens(r, refresh) {
  const t = { access: r.access_token, refresh: refresh || r.refresh_token, exp: Date.now() + r.expires_in * 1000 };
  Store.save("spTokens", t);
  return t;
}

let spRefreshing = null;
async function spToken() {
  const t = spTokens();
  if (!t) return null;
  if (Date.now() < t.exp - 60000) return t.access;
  if (!spRefreshing) {
    spRefreshing = (async () => {
      try {
        const res = await spPost({ client_id: window.SPOTIFY_CONFIG.clientId, grant_type: "refresh_token", refresh_token: t.refresh });
        if (!res.ok) {
          const b = await res.json().catch(() => ({}));
          if (b.error === "invalid_grant") { spSignOut(); return null; }
          throw new SpErr(res.status);
        }
        const j = await res.json();
        return spSaveTokens(j, j.refresh_token || t.refresh).access;
      } finally { spRefreshing = null; }
    })();
  }
  return spRefreshing;
}

function spSignOut() {
  Store.save("spTokens", null);
  sp.player = null; sp.devices = []; sp.noDevice = false;
  mini.expanded = false; mini.showDevices = false;
  miniRender();
  settingsRefresh();
}

// ---------- Talking to Spotify ----------
async function spApi(method, path, body, retried) {
  const token = await spToken();
  if (!token) throw new SpErr("auth");
  let res;
  try {
    res = await fetch(SP_API + path, {
      method,
      headers: Object.assign({ Authorization: "Bearer " + token }, body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) { throw new SpErr("net"); }

  if (res.status === 401 && !retried) {
    const t = spTokens();
    if (t) { t.exp = 0; Store.save("spTokens", t); }
    return spApi(method, path, body, true);
  }
  if (res.status === 401) { spSignOut(); throw new SpErr("auth"); }
  if (res.status === 429) {
    sp.backoff = Date.now() + (Number(res.headers.get("Retry-After")) || 5) * 1000;
    throw new SpErr(429);
  }
  if (!res.ok) throw new SpErr(res.status);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function spErrText(e) {
  const c = e && e.code;
  if (c === "auth") return "Spotify disconnected. Connect again.";
  if (c === 404) return "No active Spotify device. Open Spotify on your Roku, then pick it under Devices.";
  if (c === 403) return "Spotify refused that. Playback control needs Premium, and extra users must be added in your Spotify app's User Management.";
  if (c === 429) return "Spotify asked us to slow down. Trying again shortly.";
  if (c === "net") return "Couldn't reach Spotify. Check your internet.";
  return "Spotify had a problem (" + c + ").";
}

async function spPoll() {
  if (sp.polling || !spActive() || Date.now() < sp.backoff) return;
  sp.polling = true;
  try {
    const st = await spApi("GET", "/me/player?additional_types=track,episode");
    sp.player = st; sp.polledAt = Date.now(); sp.noDevice = !st; sp.err = "";
  } catch (e) { sp.err = spErrText(e); }
  sp.polling = false;
  miniRender();
}

async function spCmd(kind) {
  const p = sp.player;
  try {
    if (kind === "toggle") {
      if (p && p.is_playing) { await spApi("PUT", "/me/player/pause"); p.progress_ms = spProgress().pos; p.is_playing = false; sp.polledAt = Date.now(); }
      else { await spApi("PUT", "/me/player/play"); if (p) { p.is_playing = true; sp.polledAt = Date.now(); } }
    } else if (kind === "next") await spApi("POST", "/me/player/next");
    else if (kind === "prev") await spApi("POST", "/me/player/previous");
    sp.err = "";
    sp.nextPoll = Date.now() + 4000;
    setTimeout(spPoll, 600);
  } catch (e) {
    sp.err = spErrText(e);
    if (e.code === 404) { mini.expanded = true; mini.showDevices = true; spLoadDevices(); }
  }
  miniRender();
}

async function spLoadDevices() {
  try {
    const r = await spApi("GET", "/me/player/devices");
    sp.devices = ((r && r.devices) || []).filter(d => d.id);
    if (sp.devices.length) sp.err = "";
  } catch (e) { sp.err = spErrText(e); }
  miniRender();
}

async function spTransfer(id) {
  try {
    await spApi("PUT", "/me/player", { device_ids: [id], play: true });
    sp.err = "";
    sp.nextPoll = Date.now() + 4000;
    setTimeout(spPoll, 900);
  } catch (e) { sp.err = spErrText(e); }
  miniRender();
}

function spProgress() {
  const p = sp.player;
  if (!p || !p.item) return { pos: 0, dur: 0 };
  let pos = p.progress_ms || 0;
  if (p.is_playing) pos += Date.now() - sp.polledAt;
  return { pos: Math.max(0, Math.min(pos, p.item.duration_ms)), dur: p.item.duration_ms };
}

function spLoop() {
  if (!spActive()) return;
  const now = Date.now(), p = sp.player;
  if (now >= sp.nextPoll) {
    sp.nextPoll = now + (p && p.is_playing ? 4000 : 8000);
    spPoll();
  } else if (p && p.is_playing && p.item && spProgress().pos >= p.item.duration_ms - 400) {
    sp.nextPoll = now + 3000;
    setTimeout(spPoll, 800);   // the song just ended, so check what's next
  }
  miniTick();
}

// ---------- The MiniPlayer card ----------
function spArtists(item) {
  if (item.artists) return item.artists.map(a => a.name).join(", ");
  return item.show ? item.show.name : "";
}
function spArt(item, size) {
  const imgs = (item.album && item.album.images) || (item.images) || [];
  if (!imgs.length) return "";
  return size === "big" ? imgs[Math.min(1, imgs.length - 1)].url : imgs[imgs.length - 1].url;
}

function autoBubbleNow() {
  return !!((fs && fsEl) || (live && liveEl));
}

function miniMode() {
  if (mini.expanded) return "expanded";
  if (mini.pref === "bubble") return "bubble";
  if (autoBubbleNow() && !mini.autoDismissed) return "bubble";
  return "compact";
}

function miniBodyHTML(mode) {
  const p = sp.player, item = p && p.item, playing = !!(p && p.is_playing);

  if (mode === "bubble") {
    const art = item ? spArt(item, "small") : "";
    return `<div class="mini-bubble-in"${art ? ` style="background-image:url(${esc(art)})"` : ""}>${art ? "" : "♪"}</div>`;
  }
  const head = mode === "expanded" ? miniHeadHTML() : "";
  if (!spConfigured()) {
    return head + `<div class="mini-msg"><strong>Spotify isn't set up yet</strong>
      <span>Add your Client ID in spotify-config.js.</span><a class="mini-link" href="#settings">Open Settings</a></div>`;
  }
  if (!spTokens()) {
    return head + `<div class="mini-msg"><strong>Spotify</strong>
      ${sp.err ? `<span class="mini-err">${esc(sp.err)}</span>` : `<span>Connect to control the music on your Roku.</span>`}
      <button class="mini-cta" data-sp="signin">Connect Spotify</button></div>`;
  }

  const title = item ? item.name : (sp.noDevice ? "Nothing playing" : "Spotify");
  const artist = item ? spArtists(item) : (sp.noDevice ? "Start Spotify on your Roku" : "");
  const err = sp.err ? `<div class="mini-err">${esc(sp.err)}</div>` : "";
  const art = item ? spArt(item, mode === "expanded" ? "big" : "small") : "";
  const artStyle = art ? ` style="background-image:url(${esc(art)})"` : "";
  const toggle = `<button class="mini-btn mini-play" data-sp="toggle" title="${playing ? "Pause" : "Play"}">${playing ? "❚❚" : "▶"}</button>`;

  if (mode === "compact") {
    return `<div class="mini-row">
        <div class="mini-art"${artStyle}></div>
        <div class="mini-meta"><div class="mini-title">${esc(title)}</div><div class="mini-artist">${esc(artist)}</div></div>
        ${toggle}<button class="mini-btn" data-sp="next" title="Next">⏭</button>
        <button class="mini-x" data-sp="hide" title="Shrink to a bubble">–</button>
      </div>
      <div class="mini-bar"><div id="miniBar"></div></div>${err}`;
  }

  const dev = p && p.device ? p.device.name : "no device";
  const link = item && item.external_urls && item.external_urls.spotify ? item.external_urls.spotify : "https://open.spotify.com";
  const devices = mini.showDevices ? `<div class="mini-devs">
      ${sp.devices.length ? sp.devices.map(d => `<button class="mini-dev ${d.is_active ? "on" : ""}" data-sp="dev" data-id="${esc(d.id)}">
          <span>${esc(d.name)}</span><span class="mini-sub">${esc(d.type)}${d.is_active ? " · playing here" : ""}</span></button>`).join("")
        : `<div class="mini-note">No devices found. Open Spotify on your Roku TV, then tap Refresh.</div>`}
      <button class="mini-cta small" data-sp="devices-refresh">Refresh</button></div>` : "";
  return head + `
      <div class="mini-bigart"${artStyle}></div>
      <div class="mini-title big">${esc(title)}</div>
      <div class="mini-artist">${esc(artist)}</div>
      <div class="mini-time"><span id="miniT0">0:00</span><div class="mini-bar"><div id="miniBar"></div></div><span id="miniT1">0:00</span></div>
      <div class="mini-ctl"><button class="mini-btn" data-sp="prev" title="Previous">⏮</button>${toggle}<button class="mini-btn" data-sp="next" title="Next">⏭</button></div>
      <div class="mini-dev-row"><span>Playing on <strong>${esc(dev)}</strong></span>
        <button class="mini-cta small" data-sp="devices">${mini.showDevices ? "Hide devices" : "Devices"}</button></div>
      ${devices}${err}
      <a class="mini-link" href="${esc(link)}" target="_blank" rel="noopener">Open Spotify</a>`;
}

function miniHeadHTML() {
  return `<div class="mini-head"><span class="mini-brand">MUSIC</span>
    <select class="mini-select" data-sp="source">
      <option value="spotify" ${musicSource() === "spotify" ? "selected" : ""}>Spotify</option>
      <option value="none">None</option></select>
    <button class="mini-x" data-sp="min" title="Make smaller">⌄</button></div>`;
}

function miniApplyPos() {
  const el = mini.el;
  if (!el) return;
  if (!mini.pos) { el.style.left = el.style.top = el.style.right = el.style.bottom = ""; return; }
  const x = Math.max(4, Math.min(mini.pos.x, innerWidth - el.offsetWidth - 4));
  const y = Math.max(4, Math.min(mini.pos.y, innerHeight - el.offsetHeight - 4));
  el.style.left = x + "px"; el.style.top = y + "px"; el.style.right = "auto"; el.style.bottom = "auto";
}

function miniTick() {
  if (!mini.el || mini.el.hidden) return;
  const { pos, dur } = spProgress();
  const bar = mini.el.querySelector("#miniBar");
  if (bar) bar.style.width = dur ? Math.round(pos / dur * 1000) / 10 + "%" : "0%";
  const t0 = mini.el.querySelector("#miniT0"), t1 = mini.el.querySelector("#miniT1");
  if (t0) t0.textContent = fmtClock(pos / 1000);
  if (t1) t1.textContent = fmtClock(dur / 1000);
}

function miniTap() {
  const mode = miniMode();
  if (mode === "bubble") {
    if (mini.pref === "bubble") { mini.pref = "compact"; Store.save("miniPref", "compact"); }
    else mini.autoDismissed = true;
  } else if (mode === "compact") mini.expanded = true;
  miniRender();
}

function miniEnsure() {
  if (mini.el) return;
  const el = document.createElement("div");
  el.id = "miniPlayer"; el.className = "mini"; el.hidden = true;
  document.body.appendChild(el);
  mini.el = el;

  // Drag it anywhere. A tap (no movement) expands it or brings it back from a bubble.
  el.addEventListener("pointerdown", e => {
    if (e.target.closest("button, select, a, input")) return;
    const r = el.getBoundingClientRect();
    mini.drag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
  });
  el.addEventListener("pointermove", e => {
    const d = mini.drag;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) > 6) d.moved = true;
    if (d.moved) { mini.pos = { x: d.ox + dx, y: d.oy + dy }; miniApplyPos(); }
  });
  el.addEventListener("pointerup", () => {
    const d = mini.drag;
    if (!d) return;
    mini.drag = null;
    if (d.moved) Store.save("miniPos", mini.pos); else miniTap();
  });
  el.addEventListener("pointercancel", () => { mini.drag = null; });
  el.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target === el && el.classList.contains("mini-bubble")) {
      e.preventDefault();
      e.stopPropagation();
      miniTap();
    }
  });
}
function miniRender() {
  miniEnsure();
  if (REMOTE_MODE || musicSource() !== "spotify") { mini.el.hidden = true; return; }
  if (!autoBubbleNow()) mini.autoDismissed = false;
  const mode = miniMode();
  const cls = "mini mini-" + mode;
  const html = miniBodyHTML(mode);
  if (mini.el.className !== cls) mini.el.className = cls;
  if (html !== mini.html) { mini.el.innerHTML = html; mini.html = html; }
   mini.el.hidden = false;
  if (mode === "bubble") {
    mini.el.setAttribute("role", "button");
    mini.el.setAttribute("tabindex", "0");
    mini.el.setAttribute("aria-label", "Open music player");
  } else {
    mini.el.removeAttribute("role");
    mini.el.removeAttribute("tabindex");
    mini.el.removeAttribute("aria-label");
  }
  miniApplyPos();
  miniTick();
}

function setMusicSource(v) {
  Store.save("musicSource", v === "spotify" ? "spotify" : "none");
  if (v !== "spotify") { mini.expanded = false; mini.showDevices = false; sp.player = null; }
  sp.nextPoll = 0;
  miniRender();
  settingsRefresh();
}

// ---------- Clicks ----------
document.addEventListener("click", e => {
  const b = e.target.closest("[data-sp]");
  if (!b || b.tagName === "SELECT") return;
  const a = b.dataset.sp;
  if (a === "toggle" || a === "next" || a === "prev") spCmd(a);
  else if (a === "signin") spSignIn();
  else if (a === "signout") { spSignOut(); }
  else if (a === "hide") { mini.pref = "bubble"; Store.save("miniPref", "bubble"); mini.autoDismissed = false; miniRender(); }
  else if (a === "min") { mini.expanded = false; mini.showDevices = false; miniRender(); }
  else if (a === "devices") { mini.showDevices = !mini.showDevices; if (mini.showDevices) spLoadDevices(); miniRender(); }
  else if (a === "devices-refresh") spLoadDevices();
  else if (a === "dev") spTransfer(b.dataset.id);
  else if (a === "resetpos") { mini.pos = null; Store.save("miniPos", null); miniApplyPos(); }
});
document.addEventListener("change", e => {
  const s = e.target.closest('[data-sp="source"]');
  if (s) setMusicSource(s.value);
});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sp.nextPoll = 0; });
window.addEventListener("resize", miniRender);

// =====================================================
// SETTINGS PAGE (music section; more sections come in later stages)
// =====================================================
function renderSettings() {
  return `
    <h1 class="page-title">Settings</h1>
    <p class="page-sub">Music, sounds, defaults, and backup.</p>
           <div id="spSettings"></div>
    <div id="hpSettings"></div>
    <div id="sndSettings"></div>
    <div id="defSettings"></div>
    <div id="bkSettings"></div>`;
}

function drawSpSettings() {
  const box = document.getElementById("spSettings");
  if (!box) return;
  const src = musicSource(), conf = spConfigured(), signed = !!spTokens();
  let conn;
  if (!conf) {
    conn = `<p class="muted rm-p">Spotify isn't set up yet. Create your Spotify app, then paste its Client ID into <code>spotify-config.js</code> and publish the change.</p>`;
  } else if (signed) {
    conn = `<p class="rm-p"><span class="tv-code-state ok">Connected</span> <span class="muted">Music plays on your Roku's Spotify app.</span></p>
            <button class="btn btn-danger" data-sp="signout">Disconnect Spotify</button>`;
  } else {
    conn = `<p class="muted rm-p">Not connected yet. You'll sign in on Spotify's own page. LiftDeck never sees your password.</p>
            <button class="btn btn-primary" data-sp="signin">Connect Spotify</button>`;
  }
  box.innerHTML = `
    <div class="card">
      <h3>Music source</h3>
      <label class="field">Show the MiniPlayer for
        <select class="input" data-sp="source">
          <option value="none" ${src === "none" ? "selected" : ""}>None (hide the player)</option>
          <option value="spotify" ${src === "spotify" ? "selected" : ""}>Spotify</option>
        </select>
      </label>
      <p class="muted rm-p">None hides the player. It never affects your workout timer, and music already playing on your Roku keeps playing.</p>
      <button class="btn btn-ghost" data-sp="resetpos">Reset player position</button>
    </div>
    <div class="card" style="margin-top:18px">
      <h3>Spotify connection</h3>
      ${sp.err ? `<div class="form-error">${esc(sp.err)}</div>` : ""}
      ${conn}
      <details style="margin-top:14px"><summary class="muted">Setup details</summary>
        <p class="muted rm-p" style="margin-top:10px">The Redirect URI registered in your Spotify app must match this exactly (including the trailing slash):</p>
        <p class="rm-p"><code>${esc(spRedirect())}</code></p>
        <p class="muted rm-p">When testing on your computer, open the app at <code>http://127.0.0.1:5500</code>, not localhost.</p>
      </details>
    </div>`;
}
function initSettings() { drawSpSettings(); drawHpSettings(); drawSndSettings(); drawDefaults(); drawBackup(); }
function settingsRefresh() { if (document.getElementById("spSettings")) drawSpSettings(); }

// =====================================================
// START-UP
// =====================================================
async function spotifyBoot() {
  if (REMOTE_MODE) return;
  await spHandleCallback();
  if (sp.err && location.hash.slice(1) !== "settings") location.hash = "settings";
  miniRender();
  settingsRefresh();
  setInterval(spLoop, 1000);
}