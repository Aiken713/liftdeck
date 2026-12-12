// =====================================================
// BENCH CALCULATOR (barbell plate calculator)
// =====================================================
const BENCH_PLATES = [100, 55, 45, 35, 25, 15, 10, 5, 2.5, 1.25];
const BENCH_BARS = [["45", "Standard bar (45 lb)"], ["35", "Women's bar (35 lb)"], ["25", "Light bar (25 lb)"], ["custom", "Custom weight..."]];
const BENCH_DEFAULT_ON = { "45": true, "35": true, "25": true, "10": true, "5": true, "2.5": true };

function benchState() {
  const saved = Store.load("benchCalc", {}) || {};
  return {
    target: saved.target != null ? saved.target : "",
    bar: saved.bar || "45",
    customBar: saved.customBar || "",
    on: Object.assign({}, BENCH_DEFAULT_ON, saved.on || {}),
    pairs: Object.assign({}, saved.pairs || {})
  };
}
function benchPairs(s, p) { return s.pairs[String(p)] != null && s.pairs[String(p)] !== "" ? s.pairs[String(p)] : "10"; }
function benchFmt(n) { return String(Math.round(n * 100) / 100); }

// Your most recent and best logged barbell bench weights (from real history only)
function benchLogged() {
  let last = 0;
  const hist = getHistory();
  outer: for (let i = hist.length - 1; i >= 0; i--) {
    for (const e of (hist[i].exercises || [])) {
      if (e.exerciseId !== "s_bench") continue;
      const w = (e.sets || []).filter(s => s.done && typeof s.weight === "number" && s.weight > 0).map(s => s.weight);
      if (w.length) { last = Math.max(...w); break outer; }
    }
  }
  return { last, best: bestWeight("s_bench") };
}

// ---------- The math ----------
// Works in quarter-pounds so everything is a whole number. Finds the fewest plates
// per side that add up exactly, using only the plates (and pairs) you own.
function benchCalc(s) {
  if (String(s.target).trim() === "") return { empty: true };
  const target = Number(s.target);
  if (!isFinite(target) || target < 0 || target > 2000) return { error: "Enter a target weight from 0 to 2000 lbs." };
  const bar = s.bar === "custom" ? Number(s.customBar) : Number(s.bar);
  if ((s.bar === "custom" && String(s.customBar).trim() === "") || !isFinite(bar) || bar < 0 || bar > 150)
    return { error: "Enter the bar weight (0 to 150 lbs)." };
  if (target < bar) return { error: `That's lighter than the bar (${benchFmt(bar)} lb). Enter ${benchFmt(bar)} or more.` };

  const items = [];
  for (const p of BENCH_PLATES) {
    if (!s.on[String(p)]) continue;
    const raw = benchPairs(s, p), n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 12) return { error: `Pairs of ${p} lb plates must be a whole number from 0 to 12.` };
    for (let i = 0; i < n; i++) items.push({ lb: p, u: Math.round(p * 4) });
  }
  if (!items.length) return { error: "Tick at least one plate you own, with at least 1 pair." };

  const per = (target - bar) / 2;
  const S = Math.round(per * 4);
  const rounded = Math.abs(per * 4 - S) > 1e-9;
  const N = items.reduce((n, it) => n + it.u, 0);

  const INF = 1e9;
  const dp = new Int32Array(N + 1).fill(INF);
  dp[0] = 0;
  const pick = items.map(() => new Uint8Array(N + 1));
  for (let i = 0; i < items.length; i++) {
    const w = items[i].u;
    for (let x = N; x >= w; x--) {
      if (dp[x - w] + 1 < dp[x]) { dp[x] = dp[x - w] + 1; pick[i][x] = 1; }
    }
  }

  const build = x => {
    const counts = {};
    let rest = x;
    for (let i = items.length - 1; i >= 0 && rest > 0; i--) {
      if (pick[i][rest]) { counts[items[i].lb] = (counts[items[i].lb] || 0) + 1; rest -= items[i].u; }
    }
    const plates = Object.keys(counts).map(Number).sort((a, b) => b - a).map(lb => ({ lb, n: counts[lb] }));
    return { total: bar + x / 2, perLb: x / 4, plates, perCount: plates.reduce((n, p) => n + p.n, 0) };
  };

  if (S <= N && dp[S] < INF) return { exact: true, rounded, bar, ...build(S) };

  let below = null, above = null;
  for (let x = Math.min(S, N); x >= 0; x--) if (dp[x] < INF) { below = build(x); break; }
  for (let x = S + 1; x <= N; x++) if (dp[x] < INF) { above = build(x); break; }
  return { exact: false, target, bar, below, above };
}

// ---------- Drawing ----------
function benchListHTML(plates) {
  if (!plates.length) return `<p><strong>Nothing.</strong> Just the bar.</p>`;
  return `<ul class="lv-list bc-list">${plates.map(p =>
    `<li><strong>${p.n} × ${p.lb} lb</strong><span class="muted">${benchFmt(p.n * p.lb)} lb</span></li>`).join("")}</ul>`;
}

function benchDiagramHTML(plates) {
  const parts = plates.flatMap(p => Array.from({ length: p.n }, () => p.lb));
  const label = parts.length
    ? "One side of the bar, from the middle outward: " + plates.map(p => `${p.n} times ${p.lb} pounds`).join(", ")
    : "An empty bar";
  return `
    <div class="bc-bar" role="img" aria-label="${esc(label)}"><span class="bc-stop"></span>${
      parts.map(lb => `<span class="bc-plate bp-${String(lb).replace(".", "_")}"><b>${lb}</b></span>`).join("")
    }<span class="bc-tip"></span></div>
    <div class="bc-cap" aria-hidden="true"><span>Middle of the bar</span><span>End of the bar</span></div>`;
}

function benchLoadHTML(r) {
  return `
    <div class="bc-total"><span>${benchFmt(r.total)}</span> lb</div>
    <p class="rm-p">Bar ${benchFmt(r.bar)} lb + ${benchFmt(r.perLb)} lb on each side</p>
    <h3>Load on each side</h3>
    ${benchListHTML(r.plates)}
    ${benchDiagramHTML(r.plates)}
    <p class="muted rm-p">${r.perCount} plate${r.perCount === 1 ? "" : "s"} per side, ${r.perCount * 2} in total.
      Put the biggest plates on first, closest to the middle of the bar, and use the same plates on both sides.</p>`;
}

function benchResultHTML(r) {
  if (r.empty) {
    return `<div class="card"><div class="empty"><div class="empty-icon">🧮</div>
      Type the weight you want on the bar and the plates will show up here.</div></div>`;
  }
  if (r.error) return `<div class="form-error" role="alert">${esc(r.error)}</div>`;

  let body;
  if (r.exact) {
    body = `${r.rounded ? `<p class="mini-err">Rounded to the nearest 0.5 lb.</p>` : ""}${benchLoadHTML(r)}`;
  } else {
    const opt = (o, label) => !o ? "" : `
      <div class="bc-opt"><h3>${label}: ${benchFmt(o.total)} lb</h3>
        ${benchListHTML(o.plates)}
        <button class="btn btn-primary" data-bc-use="${benchFmt(o.total)}">Use ${benchFmt(o.total)} lb</button></div>`;
    body = `<p class="rm-p"><strong>Your plates can't make exactly ${benchFmt(r.target)} lb.</strong>
      Here are the closest weights you can load:</p>
      ${opt(r.below, "Lighter")}${opt(r.above, "Heavier")}
      ${!r.above ? `<p class="muted rm-p">That's the heaviest your plates can go. Add more plates or pairs under "Plates I own".</p>` : ""}`;
  }
  return `<div class="card bc-result">${body}
    <p class="muted rm-p bc-safe">Use collars, and a spotter or safety bars, for heavy bench presses.</p></div>`;
}

// ---------- The page ----------
function renderBench() {
  const s = benchState(), logged = benchLogged();
  return `
    <h1 class="page-title">Bench Calculator</h1>
    <p class="page-sub">Enter the weight you want on the bar. It shows which plates go on each side.</p>
    <div class="bc-grid">
      <div class="card">
        <label class="field">Target weight (lbs)
          <input class="input bc-target" id="bcTarget" type="number" inputmode="decimal" min="0" max="2000" step="2.5"
                 placeholder="225" value="${esc(s.target)}">
        </label>
        <div class="bc-chips" role="group" aria-label="Adjust the target weight">
          <button class="btn btn-ghost" data-bc-adj="-10">−10</button>
          <button class="btn btn-ghost" data-bc-adj="-5">−5</button>
          <button class="btn btn-ghost" data-bc-adj="5">+5</button>
          <button class="btn btn-ghost" data-bc-adj="10">+10</button>
          ${logged.last ? `<button class="btn" data-bc-use="${benchFmt(logged.last)}">Last bench: ${benchFmt(logged.last)}</button>` : ""}
          ${logged.best ? `<button class="btn" data-bc-use="${benchFmt(logged.best)}">Best bench: ${benchFmt(logged.best)}</button>` : ""}
        </div>

        <label class="field">Bar
          <select class="input" id="bcBar">
            ${BENCH_BARS.map(([v, l]) => `<option value="${v}" ${v === s.bar ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </label>
        <label class="field" id="bcCustomWrap" ${s.bar === "custom" ? "" : "hidden"}>Custom bar weight (lbs)
          <input class="input" id="bcCustom" type="number" inputmode="decimal" min="0" max="150" step="0.5" value="${esc(s.customBar)}">
        </label>

        <h3 style="margin:6px 0 8px">Plates I own</h3>
        <div class="bc-plates">
          ${BENCH_PLATES.map(p => `<label class="chk"><input type="checkbox" data-plate="${p}" ${s.on[String(p)] ? "checked" : ""}> ${p} lb</label>`).join("")}
        </div>
        <details class="an-details">
          <summary>How many pairs of each? (optional)</summary>
          <p class="muted rm-p" style="margin-top:8px">A pair is one plate for each side. Leave these alone if you have plenty.</p>
          <div class="bc-pairs">
            ${BENCH_PLATES.map(p => `<label class="field">${p} lb
              <input class="input" type="number" inputmode="numeric" min="0" max="12" data-pairs="${p}" value="${esc(benchPairs(s, p))}"></label>`).join("")}
          </div>
        </details>
      </div>
      <div id="bcResult" aria-live="polite"></div>
    </div>`;
}

function benchRead() {
  const $ = id => document.getElementById(id);
  const s = { target: $("bcTarget").value, bar: $("bcBar").value, customBar: $("bcCustom").value, on: {}, pairs: {} };
  document.querySelectorAll("[data-plate]").forEach(c => { s.on[c.dataset.plate] = c.checked; });
  document.querySelectorAll("[data-pairs]").forEach(i => { s.pairs[i.dataset.pairs] = i.value; });
  return s;
}

function benchUpdate() {
  const s = benchRead();
  document.getElementById("bcCustomWrap").hidden = s.bar !== "custom";
  Store.save("benchCalc", s);
  document.getElementById("bcResult").innerHTML = benchResultHTML(benchCalc(s));
}

function benchSetTarget(v) {
  document.getElementById("bcTarget").value = v;
  benchUpdate();
}

function initBench() {
  const page = document.getElementById("view");
  page.addEventListener("input", e => { if (e.target.closest(".bc-grid")) benchUpdate(); });
  page.addEventListener("change", e => { if (e.target.closest(".bc-grid")) benchUpdate(); });
  page.addEventListener("click", e => {
    const adj = e.target.closest("[data-bc-adj]");
    if (adj) {
      const cur = Number(document.getElementById("bcTarget").value);
      const bar = Number(document.getElementById("bcBar").value) || 45;
      const base = isFinite(cur) && String(document.getElementById("bcTarget").value).trim() !== "" ? cur : bar;
      benchSetTarget(benchFmt(Math.max(0, Math.min(2000, base + Number(adj.dataset.bcAdj)))));
      return;
    }
    const use = e.target.closest("[data-bc-use]");
    if (use) benchSetTarget(use.dataset.bcUse);
  });
  benchUpdate();
}