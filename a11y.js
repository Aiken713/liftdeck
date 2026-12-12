// Accessibility helpers (no visual changes)
(function () {
  // Icon-only buttons and links get an accessible name from their title.
  function label(node) {
    if (!node || node.nodeType !== 1) return;
    const els = node.matches("[title]") ? [node] : [];
    node.querySelectorAll("[title]").forEach(el => els.push(el));
    els.forEach(el => {
      if ((el.tagName === "BUTTON" || el.tagName === "A") && !el.hasAttribute("aria-label")) {
        el.setAttribute("aria-label", el.getAttribute("title"));
      }
    });
    const sels = node.matches(".mini-select") ? [node] : [];
    node.querySelectorAll(".mini-select").forEach(el => sels.push(el));
    sels.forEach(el => el.setAttribute("aria-label", "Music source"));
  }
  label(document.body);
  new MutationObserver(muts => muts.forEach(m => m.addedNodes.forEach(label)))
    .observe(document.body, { childList: true, subtree: true });

  // If you've asked your device to reduce motion, never scroll smoothly.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (opts) {
      return original.call(this, typeof opts === "object" && opts ? Object.assign({}, opts, { behavior: "auto" }) : opts);
    };
  }
})();