// Makes the Settings page show every section, and tells you if a file didn't load.
(function () {
  const SECTIONS = [
    ["spSettings", "drawSpSettings", "spotify.js"],
    ["hpSettings", null, "settings-extras.js"],
    ["sndSettings", "drawSndSettings", "sounds.js"],
    ["defSettings", "drawDefaults", "sounds.js"],
    ["bkSettings", "drawBackup", "backup.js"]
  ];
  const hpState = () => Store.load("hpMode", null) || {};

  // ---------- Headphones mode card ----------
  function drawHp() {
    const box = document.getElementById("hpSettings");
    if (!box) return;
    const hp = hpState();
    box.innerHTML = `
      <div class="card" style="margin-top:18px">
        <h3>Headphones mode</h3>
        <p class="rm-p"><strong>Why it takes a few steps:</strong> when an iPhone mirrors to the TV, the TV takes the phone's
          audio, and Bluetooth headphones on the phone stop hearing it. A web page can't change that. The fix that works is
          Roku's own Headphone Mode.</p>
        <ol style="margin:10px 0 16px 22px;line-height:1.6">
          <li>Connect your Bluetooth headphones to the iPhone.</li>
          <li>Install the free <strong>Roku</strong> app, connect it to your Roku TV (same Wi-Fi), and open its <strong>Remote</strong> screen.</li>
          <li>Tap the <strong>headphone icon</strong>. The TV speakers go quiet.</li>
          <li>Mirror your phone (Control Center, Screen Mirroring) and open LiftDeck.</li>
          <li>In the MiniPlayer, tap <strong>Devices</strong> and play Spotify on your <strong>Roku TV</strong>.</li>
        </ol>
        <label class="chk"><input type="checkbox" id="hpMode" ${hp.on ? "checked" : ""}>
          <span><strong>Headphones mode</strong><br><small class="muted">Silences LiftDeck's workout beeps and uses screen flashes and messages instead. Your music isn't affected.</small></span></label>
        <p class="muted rm-p" style="margin-top:12px">No headphone icon in the Roku app means your Roku may not support Headphone Mode.</p>
      </div>`;
  }

  document.addEventListener("change", e => {
    if (e.target.id !== "hpMode") return;
    const hp = hpState();
    hp.on = e.target.checked;
    Store.save("hpMode", hp);
    if (hp.on && typeof sndConfig === "function" && typeof sndSave === "function") {
      const c = sndConfig(); c.visual = true; sndSave(c);   // keep screen flashes on
    }
    if (document.getElementById("sndSettings") && typeof window.drawSndSettings === "function") window.drawSndSettings();
  });

  // Headphones mode silences the workout beeps.
  if (typeof window.sndEvent === "function") {
    const original = window.sndEvent;
    window.sndEvent = function () { return hpState().on ? false : original.apply(this, arguments); };
  }

  // ---------- The Settings page ----------
  window.initSettings = function () {
    const view = document.getElementById("view");
    SECTIONS.forEach(([id, fn, file]) => {
      let box = document.getElementById(id);
      if (!box) { box = document.createElement("div"); box.id = id; }
      view.appendChild(box);   // keeps the sections in order
      if (id === "hpSettings") { drawHp(); return; }
      if (typeof window[fn] !== "function") {
        box.innerHTML = `<div class="card" style="margin-top:18px"><div class="form-error">
          This section can't show because <strong>${file}</strong> didn't load. Check that the file is in your project folder,
          that index.html has &lt;script src="${file}"&gt;&lt;/script&gt; before script.js, and that you committed and synced it.</div></div>`;
        return;
      }
      try { window[fn](); }
      catch (err) {
        console.log(err);
        box.innerHTML = `<div class="card" style="margin-top:18px"><div class="form-error">
          This section hit an error: ${String(err.message).replace(/</g, "&lt;")}</div></div>`;
      }
    });
  };
})();