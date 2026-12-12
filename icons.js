// Replaces emoji and symbol characters with crisp line icons.
// To undo: delete the <script src="icons.js"> line in index.html.
(function () {
  const P = {
    home: '<path d="M3 11l9-8 9 8M5 10v11h14V10"/>',
    play: '<path class="f" d="M6 3l15 9-15 9z"/>',
    plus: '<path d="M12 4v16M4 12h16"/>',
    books: '<path d="M4 3h5v18H4zM11 3h5v18h-5zM18 3h3v18h-3z"/>',
    grid4: '<path d="M3 3h18v18H3zM12 3v18M3 12h18"/>',
    dumbbell: '<path d="M2 9v6M6 6v12M18 6v12M22 9v6M6 12h12"/>',
    calendar: '<path d="M3 5h18v16H3zM3 10h18M8 2v5M16 2v5"/>',
    spark: '<path class="f" d="M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>',
    blocks: '<path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM15 15h6v6h-6z"/>',
    clock: '<path d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l4 2"/>',
    chart: '<path d="M3 3v18h18M7 15l4-5 3 3 6-7"/>',
    gear: '<path d="M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    tv: '<path d="M3 6h18v12H3zM8 21h8M9 2l3 4 3-4"/>',
    phone: '<path d="M7 2h10v20H7zM11 18h2"/>',
    calc: '<path d="M5 2h14v20H5zM8 6h8M8 11h2M12 11h4M8 15h2M12 15h4M8 19h2M12 19h4"/>',
    trophy: '<path d="M7 3h10v7a5 5 0 01-10 0zM7 5H3v2a4 4 0 004 4M17 5h4v2a4 4 0 01-4 4M12 15v4M8 21h8"/>',
    note: '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4"/>',
    moon: '<path d="M20 14A8 8 0 1110 4a7 7 0 0010 10z"/>',
    search: '<path d="M10 3a7 7 0 100 14 7 7 0 000-14zM15 15l6 6"/>',
    question: '<path d="M8 8a4 4 0 118 0c0 3-4 3-4 6M12 19v2"/>',
    bars: '<path d="M4 21V12M12 21V4M20 21V9"/>',
    shuffle: '<path d="M3 6h4l10 12h4M3 18h4l3-4M21 6h-4l-3 4M18 3l3 3-3 3M18 15l3 3-3 3"/>',
    save: '<path d="M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-7h8v7"/>',
    pencil: '<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>',
    full: '<path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/>',
    prev: '<path class="f" d="M4 4h3v16H4zM21 4v16L9 12z"/>',
    next: '<path class="f" d="M17 4h3v16h-3zM3 4l12 8L3 20z"/>',
    pause: '<path class="f" d="M5 4h5v16H5zM14 4h5v16h-5z"/>',
    check: '<path d="M3 13l6 6L21 6"/>',
    x: '<path d="M5 5l14 14M19 5L5 19"/>',
    up: '<path d="M12 21V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 3v16M5 12l7 7 7-7"/>',
    copy: '<path d="M8 8h13v13H8zM3 3h13v5M3 3v13h5"/>',
    redo: '<path d="M20 12a8 8 0 11-3-6M20 3v6h-6"/>',
    undo: '<path d="M4 12a8 8 0 103-6M4 3v6h6"/>',
    left: '<path d="M15 4l-8 8 8 8"/>',
    right: '<path d="M9 4l8 8-8 8"/>',
    chevdown: '<path d="M4 9l8 8 8-8"/>',
    music: '<path d="M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z"/>',
    flame: '<path d="M12 22c-4 0-7-3-7-7 0-4 4-6 4-12 4 2 10 6 10 12 0 4-3 7-7 7z"/>',
    snow: '<path d="M12 2v20M3 7l18 10M21 7L3 17"/>'
  };
  const MAP = [
    ["🏠", "home"], ["▶", "play"], ["➕", "plus"], ["📚", "books"], ["▦", "grid4"], ["🏋", "dumbbell"],
    ["📅", "calendar"], ["✨", "spark"], ["🧩", "blocks"], ["🕘", "clock"], ["📈", "chart"], ["⚙", "gear"],
    ["📺", "tv"], ["📱", "phone"], ["🧮", "calc"], ["🏆", "trophy"], ["📝", "note"], ["😴", "moon"],
    ["🔍", "search"], ["🤔", "question"], ["📊", "bars"], ["🔀", "shuffle"], ["💾", "save"], ["✎", "pencil"],
    ["⛶", "full"], ["⏮", "prev"], ["⏭", "next"], ["⏸", "pause"], ["❚❚", "pause"], ["✓", "check"],
    ["✕", "x"], ["↑", "up"], ["↓", "down"], ["⧉", "copy"], ["↻", "redo"], ["↺", "undo"],
    ["‹", "left"], ["›", "right"], ["⌄", "chevdown"], ["♪", "music"], ["🔥", "flame"], ["🧊", "snow"]
  ];
  const lookup = {};
  MAP.forEach(m => { lookup[m[0]] = m[1]; });
  const keys = MAP.map(m => m[0]).sort((a, b) => b.length - a.length);
  const re = new RegExp("(" + keys.join("|") + ")\\uFE0F?", "g");
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, SELECT: 1, INPUT: 1, svg: 1 };

  function icon(name) {
    const t = document.createElement("template");
    t.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + P[name] + "</svg>";
    return t.content.firstChild;
  }
  function fix(node) {
    const par = node.parentNode;
    if (!par || !node.nodeValue || SKIP[par.nodeName]) return;
    re.lastIndex = 0;
    if (!re.test(node.nodeValue)) return;
    re.lastIndex = 0;
    const text = node.nodeValue, frag = document.createDocumentFragment();
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      frag.appendChild(icon(lookup[m[1]]));
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    par.replaceChild(frag, node);
  }
  function scan(root) {
    if (root.nodeType === 3) { fix(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(fix);
  }

  new MutationObserver(muts => muts.forEach(m => {
    if (m.type === "characterData") fix(m.target);
    else m.addedNodes.forEach(scan);
  })).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan(document.body);
})();