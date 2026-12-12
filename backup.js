// =====================================================
// BACKUP AND RESTORE
// =====================================================
const BK_LISTS = ["workouts", "fsLayouts", "templates", "history", "schedule", "customExercises"];
const BK_LABELS = {
  workouts: "workouts", fsLayouts: "four-square layouts", templates: "templates",
  history: "history entries", schedule: "calendar entries", customExercises: "custom exercises"
};
let bkPending = null;   // a backup that has been read but not yet applied
let bkMsg = "";

// ---------- Checking that a file is really a LiftDeck backup ----------
function bkItemOK(it) {
  return !!it && typeof it.name === "string" && (it.type === "reps" || it.type === "time") &&
    Number.isFinite(Number(it.sets)) && Number.isFinite(Number(it.amount)) && Number.isFinite(Number(it.rest));
}
const BK_PARTS = ["warmup", "main", "cooldown"];
const BK_CHECK = {
  workouts: w => typeof w.name === "string" && BK_PARTS.every(k => Array.isArray(w[k]) && w[k].every(bkItemOK)),
  fsLayouts: l => typeof l.name === "string" && Array.isArray(l.sections) && l.sections.length === 4 &&
    l.sections.every(s => s && typeof s.name === "string" && Array.isArray(s.items) && s.items.every(bkItemOK)),
  templates: t => typeof t.name === "string" && (t.kind === "fs"
    ? Array.isArray(t.sections) && t.sections.every(s => s && Array.isArray(s.items) && s.items.every(bkItemOK))
    : BK_PARTS.every(k => Array.isArray(t[k]) && t[k].every(bkItemOK))),
  history: h => typeof h.workoutName === "string" && typeof h.date === "string" && Array.isArray(h.exercises),
  schedule: e => typeof e.date === "string" && validDateString(e.date) && typeof e.refId === "string" &&
    (e.kind === "fs" || e.kind === "workout"),
  customExercises: x => typeof x.name === "string" && typeof x.category === "string" &&
    typeof x.group === "string" && (x.type === "reps" || x.type === "time")
};

function bkParse(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return { error: "That file couldn't be read as a backup." }; }
  if (!obj || obj.app !== "LiftDeck" || !obj.data || typeof obj.data !== "object")
    return { error: "That doesn't look like a LiftDeck backup file." };
  if (typeof obj.version === "number" && obj.version > 1)
    return { error: "This backup is from a newer version of LiftDeck. Update the app first." };

  const data = {};
  for (const k of BK_LISTS) {
    const list = obj.data[k];
    if (list === undefined) continue;
    const bad = { error: `The "${BK_LABELS[k]}" part of the backup is damaged, so nothing was changed.` };
    if (!Array.isArray(list)) return bad;
    for (const it of list) {
      if (!it || typeof it !== "object" || typeof it.id !== "string" || !BK_CHECK[k](it)) return bad;
    }
    data[k] = list;
  }
  if (obj.data.musicSource === "spotify" || obj.data.musicSource === "none") data.musicSource = obj.data.musicSource;
  if (!BK_LISTS.some(k => data[k])) return { error: "That backup doesn't contain any data." };
  return { data, exportedAt: obj.exportedAt || "" };
}

// ---------- Saving a backup ----------
function bkCollect() {
  const data = {};
  BK_LISTS.forEach(k => { data[k] = Store.load(k, []); });
  data.musicSource = Store.load("musicSource", "none");
  return data;
}

async function bkExport() {
  const payload = { app: "LiftDeck", version: 1, exportedAt: new Date().toISOString(), data: bkCollect() };
  const text = JSON.stringify(payload, null, 1);
  const name = `liftdeck-backup-${todayStr()}.json`;
  const file = new File([text], name, { type: "application/json" });

  // On phones, use the share sheet (Save to Files, AirDrop, Messages...)
  try {
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "LiftDeck backup" });
      bkSaved();
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;   // you closed the share sheet
  }

  // Everywhere else: a normal download
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  bkSaved();
}

function bkSaved() {
  Store.save("lastBackupAt", Date.now());
  bkMsg = "Backup saved. Keep the file somewhere safe, like Files, iCloud, or email it to yourself.";
  drawBackup();
}

// ---------- Restoring ----------
function bkMerge(data) {
  const added = [];
  BK_LISTS.forEach(k => {
    if (!data[k]) return;
    const local = Store.load(k, []);
    const ids = new Set(local.map(x => x.id));
    const named = ["workouts", "fsLayouts", "templates", "customExercises"].includes(k);
    const names = named ? local.map(x => x.name) : [];
    let n = 0;
    data[k].forEach(item => {
      if (ids.has(item.id)) return;
      const copy = JSON.parse(JSON.stringify(item));
      if (named) {
        if (names.some(nm => String(nm).toLowerCase() === String(copy.name).toLowerCase()))
          copy.name = uniqueName(copy.name + " (imported)", names);
        names.push(copy.name);
      }
      local.push(copy); ids.add(copy.id); n++;
    });
    if (n) { Store.save(k, local); added.push(`${n} ${BK_LABELS[k]}`); }
  });
  return added;
}

function bkReplace(data) {
  // Keep a safety copy first. If there's no room for one, stop.
  if (!Store.save("preRestore", { at: Date.now(), data: bkCollect() })) return false;
  BK_LISTS.forEach(k => Store.save(k, data[k] || []));
  if (data.musicSource) Store.save("musicSource", data.musicSource);
  return true;
}

function bkUndo() {
  const snap = Store.load("preRestore", null);
  if (!snap || !snap.data) return;
  if (!confirm("Undo the last restore and bring back what was on this device before it?")) return;
  BK_LISTS.forEach(k => Store.save(k, snap.data[k] || []));
  if (snap.data.musicSource) Store.save("musicSource", snap.data.musicSource);
  Store.save("preRestore", null);
  bkMsg = "Restore undone. Your previous data is back.";
  miniRender();
  drawBackup();
}

function bkReadFile(file) {
  bkPending = null; bkMsg = "";
  if (!file) { drawBackup(); return; }
  if (file.size > 5000000) { bkMsg = "That file is too big to be a LiftDeck backup."; drawBackup(); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const res = bkParse(String(reader.result));
    if (res.error) bkMsg = res.error; else bkPending = res;
    drawBackup();
  };
  reader.onerror = () => { bkMsg = "That file couldn't be opened."; drawBackup(); };
  reader.readAsText(file);
}

// ---------- The Settings card ----------
function drawBackup() {
  const box = document.getElementById("bkSettings");
  if (!box) return;
  const last = Store.load("lastBackupAt", 0);
  const counts = BK_LISTS.map(k => `${Store.load(k, []).length} ${BK_LABELS[k]}`).join(" · ");
  const pre = Store.load("preRestore", null);

  let preview = "";
  if (bkPending) {
    const when = bkPending.exportedAt ? new Date(bkPending.exportedAt).toLocaleString() : "an unknown date";
    preview = `
      <div class="card" style="margin-top:14px">
        <h3>Backup found</h3>
        <p class="muted rm-p">Saved ${esc(when)}</p>
        <ul class="lv-list">
          ${BK_LISTS.filter(k => bkPending.data[k]).map(k =>
            `<li><span>${esc(BK_LABELS[k])}</span><strong>${bkPending.data[k].length}</strong></li>`).join("")}
        </ul>
        <p class="muted rm-p" style="margin-top:10px"><strong>Merge</strong> keeps everything on this device and adds what's missing.
          <strong>Replace</strong> makes this device match the backup exactly (a safety copy is kept so you can undo).</p>
        <div class="ex-actions">
          <button class="btn btn-primary" data-bk="merge">Merge</button>
          <button class="btn btn-danger" data-bk="replace">Replace everything</button>
          <button class="btn btn-ghost" data-bk="cancel">Cancel</button>
        </div>
      </div>`;
  }

  box.innerHTML = `
    <div class="card" style="margin-top:18px">
      <h3>Backup and restore</h3>
      <p class="muted rm-p">Your workouts, history, calendar, and templates live in this browser on this device.
        Clearing website data, or switching to a new phone or computer, loses them. Save a backup now and then.
        Spotify sign-in is never included.</p>
      <p class="rm-p"><strong>On this device:</strong> <span class="muted">${esc(counts)}</span><br>
        <strong>Last backup:</strong> <span class="muted">${last ? esc(new Date(last).toLocaleString()) : "never"}</span></p>
      ${bkMsg ? `<div class="form-error" role="status">${esc(bkMsg)}</div>` : ""}
      <div class="ex-actions" style="margin-bottom:16px">
        <button class="btn btn-primary" data-bk="export">Save backup file</button>
        ${pre ? `<button class="btn btn-ghost" data-bk="undo">Undo last restore</button>` : ""}
      </div>
      <label class="field">Restore from a backup file
        <input class="input" type="file" id="bkFile" accept=".json,application/json">
      </label>
      <div aria-live="polite">${preview}</div>
    </div>`;
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-bk]");
  if (!b) return;
  const a = b.dataset.bk;
  if (a === "export") bkExport();
  else if (a === "cancel") { bkPending = null; bkMsg = ""; drawBackup(); }
  else if (a === "undo") bkUndo();
  else if (a === "merge" && bkPending) {
    const added = bkMerge(bkPending.data);
    bkMsg = added.length ? "Added " + added.join(", ") + "." : "Nothing new to add. Everything in that backup is already here.";
    bkPending = null;
    drawBackup();
  } else if (a === "replace" && bkPending) {
    if (!confirm("Replace the workouts, history, calendar, and templates on this device with the backup? A safety copy will be kept so you can undo.")) return;
    if (bkReplace(bkPending.data)) {
      bkMsg = "Restored. This device now matches the backup.";
      bkPending = null;
      miniRender();
    } else {
      bkMsg = "Not enough storage space to keep a safety copy, so nothing was changed. Use Merge, or save a backup first.";
    }
    drawBackup();
  }
});

document.addEventListener("change", e => {
  if (e.target.id === "bkFile") bkReadFile(e.target.files && e.target.files[0]);
});