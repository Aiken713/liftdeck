// Saves and loads data in this browser. All keys start with "liftdeck_".
const Store = {
  load(key, fallback) {
    try {
      const raw = localStorage.getItem("liftdeck_" + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error("Could not load", key, err);
      return fallback;
    }
  },
  save(key, value) {
    try {
      localStorage.setItem("liftdeck_" + key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error("Could not save", key, err);
      alert("Sorry, your data could not be saved in this browser.");
      return false;
    }
  }
};

// Makes user-typed text safe to show on the page.
function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}