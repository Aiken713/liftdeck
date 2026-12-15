// =====================================================
// WORKOUT SOUNDS (made in the browser, no audio files)
// =====================================================
const SND_EVENTS = [
  ["countdown", "Countdown", "3-2-1 ticks before a workout or square starts"],
  ["start", "Workout start", "When you tap Start"],
  ["pause", "Pause", ""],
  ["resume", "Resume", ""],
  ["rest", "Rest alerts", "A tone when rest begins, ticks in the last 3 seconds"],
  ["change", "Exercise changes", "When a new set or exercise begins"],
  ["timer", "Timer completion", "When a timed set runs out"],
  ["interval", "Interval warnings", "10 seconds left on a timed set, then ticks"],
  ["finish", "Workout finished", "When you complete the workout"]
];
const SND_STYLES = [["soft", "Subtle beeps"], ["digital", "Digital timer"], ["energetic", "More energetic"]];
const SND_DEFAULTS = {
  master: true, volume: 70, style: "soft", visual: true,
  events: { countdown: true, start: true, pause: true, resume: true, rest: true, change: true, timer: true, interval: true, finish: true }
};

// Each sound is a list of [pitch in Hz, start in seconds, length in seconds]
const SND_PATTERNS = {
  soft: { wave: "sine", gain: 0.6, p: {
    tick: [[660, 0, 0.09]],
    start: [[523, 0, 0.14], [784, 0.15, 0.22]],
    pause: [[440, 0, 0.1], [330, 0.12, 0.16]],
    resume: [[330, 0, 0.1], [440, 0.12, 0.16]],
    rest: [[392, 0, 0.22]],
    change: [[587, 0, 0.14]],
    timer: [[880, 0, 0.3], [880, 0.34, 0.3]],
    interval: [[740, 0, 0.09], [740, 0.15, 0.09]],
    finish: [[523, 0, 0.15], [659, 0.17, 0.15], [784, 0.34, 0.15], [1047, 0.51, 0.4]]
  } },
  digital: { wave: "square", gain: 0.2, p: {
    tick: [[1200, 0, 0.05]],
    start: [[880, 0, 0.08], [1175, 0.1, 0.08], [1480, 0.2, 0.14]],
    pause: [[600, 0, 0.07], [450, 0.09, 0.09]],
    resume: [[450, 0, 0.07], [600, 0.09, 0.09]],
    rest: [[800, 0, 0.1], [800, 0.14, 0.1]],
    change: [[1000, 0, 0.08], [1300, 0.1, 0.08]],
    timer: [[1500, 0, 0.12], [1500, 0.18, 0.12], [1500, 0.36, 0.25]],
    interval: [[1100, 0, 0.06], [1100, 0.1, 0.06], [1100, 0.2, 0.06]],
    finish: [[880, 0, 0.1], [1100, 0.12, 0.1], [1320, 0.24, 0.1], [1760, 0.36, 0.1], [1320, 0.5, 0.1], [1760, 0.62, 0.3]]
  } },
  energetic: { wave: "sawtooth", gain: 0.25, p: {
    tick: [[880, 0, 0.09]],
    start: [[392, 0, 0.1], [523, 0.1, 0.1], [659, 0.2, 0.1], [784, 0.3, 0.3]],
    pause: [[600, 0, 0.12], [400, 0.12, 0.2]],
    resume: [[400, 0, 0.1], [600, 0.1, 0.15]],
    rest: [[523, 0, 0.12], [392, 0.12, 0.2]],
    change: [[659, 0, 0.1], [880, 0.1, 0.18]],
    timer: [[988, 0, 0.15], [1319, 0.12, 0.4]],
    interval: [[880, 0, 0.1], [1109, 0.12, 0.1]],
    finish: [[523, 0, 0.12], [523, 0.14, 0.12], [523, 0.28, 0.12], [659, 0.42, 0.2], [784, 0.64, 0.12], [1047, 0.78, 0.45]]
  } }
};

function sndConfig() {
  const s = Store.load("sound", null) || {};
  const vol = Number(s.volume);
  return {
    master: s.master !== false,
    volume: Number.isFinite(vol) ? Math.max(0, Math.min(100, vol)) : SND_DEFAULTS.volume,
    style: SND_PATTERNS[s.style] ? s.style : "soft",
    visual: s.visual !== false,
    events: Object.assign({}, SND_DEFAULTS.events, s.events || {})
  };
}
function sndSave(cfg) { Store.save("sound", cfg); }

// ---------- The audio engine ----------
// Each sound is built as a tiny WAV clip and played through audio players. This keeps
// working when the iPhone's Ring/Silent switch is on, and in home-screen web apps.
const SND_RATE = 22050;
const sndCache = {};
let sndPool = [], sndPoolIdx = 0, sndUnlocked = false, sndSilent = "";

function sndWavUrl(buf) {
  const n = buf.length, data = new DataView(new ArrayBuffer(44 + n * 2));
  const tag = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  tag(0, "RIFF"); data.setUint32(4, 36 + n * 2, true); tag(8, "WAVE"); tag(12, "fmt ");
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, SND_RATE, true); data.setUint32(28, SND_RATE * 2, true);
  data.setUint16(32, 2, true); data.setUint16(34, 16, true); tag(36, "data"); data.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, buf[i]));
    data.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
  }
  return URL.createObjectURL(new Blob([data], { type: "audio/wav" }));
}

function sndBuild(styleName, pattern, vol) {
  const style = SND_PATTERNS[styleName], notes = style && style.p[pattern];
  if (!notes) return "";
  let total = 0;
  notes.forEach(([f, at, len]) => { total = Math.max(total, at + len + 0.05); });
  const buf = new Float32Array(Math.ceil(total * SND_RATE));
  const amp = style.gain * vol * 1.4;
  notes.forEach(([freq, at, len]) => {
    const start = Math.floor(at * SND_RATE), count = Math.floor(len * SND_RATE);
    for (let i = 0; i < count && start + i < buf.length; i++) {
      const t = i / SND_RATE, ph = (t * freq) % 1;
      const w = style.wave === "sine" ? Math.sin(2 * Math.PI * ph) : style.wave === "square" ? (ph < 0.5 ? 1 : -1) : 2 * ph - 1;
      buf[start + i] += w * amp * Math.min(1, t / 0.008) * Math.pow(0.001, t / len);
    }
  });
  return sndWavUrl(buf);
}

// Browsers only allow sound after a tap, so the first taps "unlock" a small set of audio players.
function sndUnlock() {
  if (sndUnlocked) return;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  if (!sndPool.length) {
    for (let i = 0; i < 4; i++) {
      const a = new Audio();
      a.preload = "auto";
      a.setAttribute("playsinline", "");
      sndPool.push(a);
    }
  }
  if (!sndSilent) sndSilent = sndWavUrl(new Float32Array(441));
  sndPool.forEach(a => {
    try {
      a.src = sndSilent;
      const p = a.play();
      if (p && p.then) p.then(() => { a.pause(); sndUnlocked = true; }).catch(() => {});
    } catch (e) {}
  });
}
["pointerdown", "touchend", "click", "keydown"].forEach(t =>
  document.addEventListener(t, sndUnlock, { capture: true, passive: true }));

function sndSynth(pattern, cfg) {
  if (!sndPool.length) return false;
  const key = cfg.style + "|" + pattern + "|" + Math.round(cfg.volume / 5);
  let url = sndCache[key];
  if (!url) {
    if (Object.keys(sndCache).length > 80) {
      Object.values(sndCache).forEach(u => URL.revokeObjectURL(u));
      for (const k in sndCache) delete sndCache[k];
    }
    url = sndCache[key] = sndBuild(cfg.style, pattern, cfg.volume / 100);
  }
  if (!url) return false;
  const a = sndPool[sndPoolIdx++ % sndPool.length];
  try {
    a.src = url;
    const p = a.play();
    if (p && p.catch) p.catch(err => console.log("Sound was blocked:", err && err.name));
  } catch (e) { return false; }
  return true;
}

// The master switch is checked first. When it's OFF, nothing here ever plays.
function sndEvent(setting, pattern) {
    if (REMOTE_MODE) return false;
  const hp = Store.load("hpMode", null) || {};
  if (hp.on) return false;   // headphones mode: no beeps
  const cfg = sndConfig();
  if (!cfg.master || !cfg.events[setting]) return false;
  return sndSynth(pattern || setting, cfg);
}

function sndVisual(msg) {
   const hpm = Store.load("hpMode", null) || {};
  if (!sndConfig().visual && !hpm.on) return;
  const el = (live && liveEl) ? liveEl : (fs && fsEl) ? fsEl : null;
  if (!el) return;
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  if (msg) { if (live && liveEl) liveToast(msg); else fsToast(msg); }
}

// ---------- Watching the workout and playing the right sound ----------
let sndPrev = null;
const sndFired = new Set();
const sndActive = p => p === "ready" || p === "work" || p === "rest";

function sndSnap(info) {
  const s = info.s, fsMode = info.pre === "fs";
  const item = fsMode ? (s.sections[s.secIdx] && s.sections[s.secIdx].items[s.idx]) : s.items[s.idx];
  const rem = (sndActive(s.phase) && s.phaseDur > 0) ? s.phaseDur - phaseElapsedMs(s) / 1000 : null;
  return {
    phase: s.phase, idx: s.idx, sec: s.secIdx || 0, set: s.setNum, paused: s.pausedAt !== null,
        start: s.phaseStart, dur: s.phaseDur, rem, timed: s.phase === "work" && s.phaseDur > 0,
    modal: !!info.root.querySelector(".modal")
  };
}

function sndTick() {
  const info = sessionInfo();
  if (!info) { sndPrev = null; sndFired.clear(); return; }
  const cur = sndSnap(info), prev = sndPrev;
  sndPrev = cur;
  if (!prev) return;

  if (prev.phase === "idle" && sndActive(cur.phase)) { sndEvent("start"); return; }
  if (prev.phase !== "done" && cur.phase === "done") { sndEvent("finish"); return; }
  if (!sndActive(prev.phase) || !sndActive(cur.phase)) return;

  // Pause and resume (the "End workout?" pop-up pauses on its own, so skip that)
  if (!cur.modal && !prev.modal && prev.paused !== cur.paused) sndEvent(cur.paused ? "pause" : "resume");

  // Moving to the next phase, set, or exercise
  const moved = prev.phase !== cur.phase || prev.idx !== cur.idx || prev.set !== cur.set || prev.sec !== cur.sec;
  if (moved) {
    const timedDone = prev.phase === "work" && prev.timed && prev.rem !== null && prev.rem <= 1.2;
    if (timedDone) sndVisual("Time!");
    if (cur.phase === "rest") {
      if (!(timedDone && sndEvent("timer"))) sndEvent("rest");
    } else if (cur.phase === "work") {
      sndEvent(timedDone ? "timer" : "change");
    } else if (cur.phase === "ready" && prev.phase !== "ready") {
      sndEvent("change");
    }
    return;
  }

  // Ticks and warnings as a timer runs down
  if (cur.paused || cur.rem === null) return;
  const sec = Math.ceil(cur.rem);
  if (sec < 1 || sec > 10) return;
  const key = [cur.start, cur.dur, cur.idx, cur.set, cur.sec, sec].join("|");
  if (sndFired.has(key)) return;
  if (cur.phase === "ready" && sec <= 3) { sndFired.add(key); sndEvent("countdown", "tick"); }
  else if (cur.phase === "rest" && sec <= 3) { sndFired.add(key); sndEvent("rest", "tick"); }
  else if (cur.phase === "work" && cur.timed) {
    if (sec === 10 && cur.dur >= 25) { sndFired.add(key); sndEvent("interval", "interval"); sndVisual("10 seconds left"); }
    else if (sec <= 3 && cur.dur >= 8) { sndFired.add(key); sndEvent("interval", "tick"); }
  }
  if (sndFired.size > 200) sndFired.clear();
}

function sndBoot() {
  if ((typeof REMOTE_MODE !== "undefined" && REMOTE_MODE) || window.__sndOn) return;
  window.__sndOn = true;
  setInterval(sndTick, 100);
}
window.addEventListener("load", sndBoot);

// =====================================================
// SETTINGS CARDS
// =====================================================
function drawSndSettings() {
  const box = document.getElementById("sndSettings");
  if (!box) return;
  const c = sndConfig(), dis = c.master ? "" : "disabled";
  box.innerHTML = `
    <div class="card" style="margin-top:18px">
      <h3>Workout sounds</h3>
      <label class="snd-master ${c.master ? "on" : ""}">
        <input type="checkbox" id="sndMaster" ${c.master ? "checked" : ""}>
        <span>Sound effects: ${c.master ? "ON" : "OFF"}</span>
      </label>
      <p class="muted rm-p">The master switch overrides everything below. Sound effects are separate from your music, so turning them off never stops Spotify.</p>
      <label class="field">Volume: <strong id="sndVolText">${c.volume}%</strong>
        <input type="range" id="sndVol" class="snd-range" min="0" max="100" step="5" value="${c.volume}" ${dis}>
      </label>
      <fieldset class="snd-styles" ${dis}><legend>Sound style</legend>
        ${SND_STYLES.map(([v, l]) => `<label class="chk"><input type="radio" name="sndStyle" value="${v}" ${c.style === v ? "checked" : ""}> ${l}</label>`).join("")}
      </fieldset>
      <h3 style="font-size:16px">Choose your sounds</h3>
      ${c.master ? "" : `<p class="mini-err" style="margin:8px 0">Sound effects are off, so these are disabled.</p>`}
      <ul class="snd-list">
        ${SND_EVENTS.map(([k, l, d]) => `
          <li>
            <label class="chk"><input type="checkbox" data-sndev="${k}" ${c.events[k] ? "checked" : ""} ${dis}>
              <span><strong>${l}</strong>${d ? `<br><small class="muted">${d}</small>` : ""}</span></label>
            <button class="btn btn-ghost" data-sndprev="${k}" ${dis} aria-label="Preview ${l}">Preview</button>
          </li>`).join("")}
      </ul>
      <label class="chk"><input type="checkbox" id="sndVisual" ${c.visual ? "checked" : ""}>
        <span><strong>Visual alerts</strong><br><small class="muted">Flash the screen and show a message for 10-second warnings and timer ends. Works with sound on or off.</small></span></label>
      <p class="muted rm-p" style="margin-top:12px">Sounds play on the device running the workout, and come through the TV when you mirror your phone.
        On iPhone, check that the Ring/Silent switch isn't on silent and the volume is up.</p>
    </div>`;
}

function drawDefaults() {
  const box = document.getElementById("defSettings");
  if (!box) return;
  const cd = Store.load("defCountdown", 5), rest = Store.load("defRest", 120);
  box.innerHTML = `
    <div class="card" style="margin-top:18px">
      <h3>Workout defaults</h3>
      <p class="muted rm-p">Used when you build new workouts. Anything already saved stays the same, and you can still change every workout and exercise.</p>
      <div class="row2">
        <label class="field">Get-ready countdown (seconds)
          <input class="input" id="defCd" type="number" min="0" max="60" step="1" value="${esc(cd)}"></label>
        <label class="field">Rest after strength sets (seconds)
          <input class="input" id="defRestIn" type="number" min="0" max="600" step="5" value="${esc(rest)}"></label>
      </div>
      <div class="form-error" id="defErr" role="alert" hidden></div>
      <button class="btn btn-primary" data-def="save">Save defaults</button>
    </div>`;
}

document.addEventListener("click", e => {
  const pv = e.target.closest("[data-sndprev]");
  if (pv) {
    sndUnlock();
    const cfg = sndConfig();
    if (!cfg.master) return;
    const k = pv.dataset.sndprev;
    sndSynth(k === "countdown" ? "tick" : k, cfg);
    return;
  }
  const d = e.target.closest("[data-def]");
  if (d) {
    const cd = Number(document.getElementById("defCd").value);
    const rest = Number(document.getElementById("defRestIn").value);
    const err = document.getElementById("defErr");
    let msg = "";
    if (!Number.isInteger(cd) || cd < 0 || cd > 60) msg = "The countdown must be a whole number from 0 to 60 seconds.";
    else if (!Number.isInteger(rest) || rest < 0 || rest > 600) msg = "Rest must be a whole number from 0 to 600 seconds.";
    if (msg) { err.textContent = msg; err.hidden = false; return; }
    err.hidden = true;
    Store.save("defCountdown", cd);
    Store.save("defRest", rest);
    showToast("Defaults saved.");
  }
});

document.addEventListener("input", e => {
  if (e.target.id === "sndVol") document.getElementById("sndVolText").textContent = e.target.value + "%";
});

document.addEventListener("change", e => {
  const t = e.target;
  if (!t || !t.closest || !t.closest("#sndSettings")) return;
  const c = sndConfig();
  if (t.id === "sndMaster") {
    c.master = t.checked;
    sndSave(c); drawSndSettings();
    if (c.master) { sndUnlock(); sndSynth("start", c); }
  } else if (t.id === "sndVol") {
    c.volume = Number(t.value); sndSave(c);
    if (c.master) sndSynth("tick", c);
  } else if (t.name === "sndStyle") {
    c.style = t.value; sndSave(c);
    if (c.master) sndSynth("change", c);
  } else if (t.dataset.sndev) {
    c.events[t.dataset.sndev] = t.checked; sndSave(c);
  } else if (t.id === "sndVisual") {
    c.visual = t.checked; sndSave(c);
  }
  // ---------- Headphones mode card (Settings) ----------
function drawHpSettings() {
  const box = document.getElementById("hpSettings");
  if (!box) return;
  const hp = Store.load("hpMode", null) || {};
  box.innerHTML = `
    <div class="card" style="margin-top:18px">
      <h3>Headphones mode</h3>
      <p class="rm-p"><strong>Why it takes a few steps:</strong> when an iPhone mirrors to the TV, the TV takes the phone's audio, and
        Bluetooth headphones on the phone stop hearing it. The fix is Roku's own Headphone Mode.</p>
      <ol class="hp-steps">
        <li>Connect your Bluetooth headphones to the iPhone.</li>
        <li>Install the free <strong>Roku</strong> app, connect it to your Roku TV (same Wi-Fi), and open its <strong>Remote</strong> screen.</li>
        <li>Tap the <strong>headphone icon</strong>. The TV speakers go quiet.</li>
        <li>Mirror your phone (Control Center, Screen Mirroring) and open LiftDeck.</li>
        <li>In the MiniPlayer, tap <strong>Devices</strong> and play Spotify on your <strong>Roku TV</strong>.</li>
      </ol>
      <label class="chk"><input type="checkbox" id="hpOn" ${hp.on ? "checked" : ""}>
        <span><strong>Headphones mode</strong><br><small class="muted">Silences LiftDeck's workout beeps and uses screen flashes and messages instead. Your music isn't affected.</small></span></label>
      <p class="muted rm-p" style="margin-top:12px">No headphone icon in the Roku app means your Roku may not support Headphone Mode.</p>
    </div>`;
}
document.addEventListener("change", e => {
  if (e.target.id !== "hpOn") return;
  const hp = Store.load("hpMode", null) || {};
  hp.on = e.target.checked;
  Store.save("hpMode", hp);
});
});