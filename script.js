// ---------- 1. List of all pages ----------
// "tab: true" means it also appears in the phone's bottom bar.
const PAGES = [
  { id: "dashboard",  label: "Dashboard",         icon: "🏠", tab: true,  text: "Your training at a glance." },
  { id: "start",      label: "Start Workout",     icon: "▶️", tab: true,  text: "Pick a workout and begin training." },
  { id: "create",     label: "Create Workout",    icon: "➕", tab: false, text: "Build a custom workout." },
  { id: "library",    label: "Workout Library",   icon: "📚", tab: true,  text: "Your saved workouts." },
  { id: "foursquare", label: "Four-Square Mode",  icon: "▦",  tab: false, text: "Four training sections on one screen." },
  { id: "exercises",  label: "Exercise Library",  icon: "🏋️", tab: false, text: "Search and manage exercises." },
  { id: "calendar",   label: "Calendar",          icon: "📅", tab: true,  text: "Plan your training schedule." },
  { id: "generator",  label: "Workout Generator", icon: "✨", tab: false, text: "Generate a workout from your choices." },
  { id: "templates",  label: "Templates",         icon: "🧩", tab: false, text: "Reusable workout structures." },
  { id: "bench",      label: "Bench Calculator",  icon: "🧮", tab: false, text: "Plates to load for any bench weight." },
  { id: "history",    label: "History",           icon: "🕘", tab: false, text: "Your completed workouts." },
  { id: "analytics",  label: "Analytics",         icon: "📈", tab: false, text: "Your progress over time." },
  { id: "tv",         label: "TV Display",        icon: "📺", tab: false, text: "A big-screen view for your TV." },
  { id: "remote",     label: "Phone Remote",      icon: "📱", tab: false, text: "Control your workout from your phone." },
  { id: "settings",   label: "Settings",          icon: "⚙️", tab: false, text: "Sounds, music, units, and backup." }
];

// ---------- 2. Grab page elements ----------
const sideNav   = document.getElementById("sideNav");
const tabBar    = document.getElementById("tabBar");
const moreSheet = document.getElementById("moreSheet");
const moreList  = document.getElementById("moreList");
const view      = document.getElementById("view");

// ---------- 3. Build the menus ----------
function linkHTML(page) {
  return `<a class="nav-link" href="#${page.id}" data-id="${page.id}">
            <span class="nav-icon">${page.icon}</span>${page.label}
          </a>`;
}

function buildMenus() {
  sideNav.innerHTML = PAGES.map(linkHTML).join("");

  const tabs = PAGES.filter(p => p.tab).map(p =>
    `<a class="tab" href="#${p.id}" data-id="${p.id}">
       <span class="nav-icon">${p.icon}</span>${p.label.split(" ")[0]}
     </a>`
  ).join("");
  tabBar.innerHTML = tabs +
    `<button class="tab" id="moreBtn"><span class="nav-icon">⋯</span>More</button>`;

  moreList.innerHTML = PAGES.filter(p => !p.tab).map(linkHTML).join("");

  document.getElementById("moreBtn").addEventListener("click", () => {
    moreSheet.hidden = false;
  });
}

// ---------- 4. Page content ----------
function emptyCard(title, icon, message) {
  return `<div class="card"><h3>${title}</h3>
            <div class="empty"><div class="empty-icon">${icon}</div>${message}</div>
          </div>`;
}

function renderDashboard() {
  return `
    <h1 class="page-title">Welcome back</h1>
    <p class="page-sub">Here's your training at a glance.</p>
    <div class="grid">
           ${upcomingCardHTML()}
            ${recentCardHTML()}
            ${quickStartCardHTML()}
            ${weeklyCardHTML()}
            ${statsCardHTML()}
           ${templatesCardHTML()}
    </div>`;
}

function renderPlaceholder(page) {
  return `
    <h1 class="page-title">${page.label}</h1>
    <p class="page-sub">${page.text}</p>
    <div class="card big-empty">
      <div class="empty">
        <div class="empty-icon">${page.icon}</div>
        <h3>Coming in a later stage</h3>
        This page is part of the plan and will be built soon.
      </div>
    </div>`;
}

// ---------- 5. Show the right page ----------
function showPage() {
  // TV display mode shows the TV home screen instead of the normal pages.
    if (TV_MODE) { renderTvHome(); return; }
  if (REMOTE_MODE) { renderRemoteApp(); return; }
  const id = location.hash.slice(1) || "dashboard";
  const page = PAGES.find(p => p.id === id) || PAGES[0];

   // Leaving the Create page throws away an unsaved draft.
   if (page.id !== "create") draft = null;
  if (page.id !== "foursquare") fsDraft = null;

  if (page.id === "dashboard") {
    view.innerHTML = renderDashboard();
  } else if (page.id === "exercises") {
    view.innerHTML = renderExercises();
    initExercises();
  } else if (page.id === "create") {
    view.innerHTML = renderCreate();
    initCreator();
    } else if (page.id === "library") {
    view.innerHTML = renderLibrary();
    initLibrary();
    } else if (page.id === "start") {
    view.innerHTML = renderStart();
    initStart();
   } else if (page.id === "foursquare") {
    view.innerHTML = renderFourSquare();
    initFourSquare();
  } else if (page.id === "calendar") {
    view.innerHTML = renderCalendar();
    initCalendar();
  } else if (page.id === "generator") {
    view.innerHTML = renderGenerator();
    initGenerator();
  } else if (page.id === "templates") {
    view.innerHTML = renderTemplates();
    initTemplates();
    } else if (page.id === "tv") {
    view.innerHTML = renderTvLauncher();
   } else if (page.id === "remote") {
    view.innerHTML = renderRemotePage();
    drawRemotePage();
    } else if (page.id === "settings") {
    view.innerHTML = renderSettings();
    initSettings();
  } else if (page.id === "history") {
    view.innerHTML = renderHistory();
    initHistory();
    } else if (page.id === "analytics") {
    view.innerHTML = renderAnalytics();
    initAnalytics();
  } else if (page.id === "bench") {
    view.innerHTML = renderBench();
    initBench();
  } else {
    view.innerHTML = renderPlaceholder(page);
  }
  document.querySelectorAll("[data-id]").forEach(el => {
    el.classList.toggle("active", el.dataset.id === page.id);
  });

  moreSheet.hidden = true;
  window.scrollTo(0, 0);
}

// Tapping the dark area closes the "More" menu
moreSheet.addEventListener("click", e => {
  if (e.target === moreSheet) moreSheet.hidden = true;
});

window.addEventListener("hashchange", showPage);

buildMenus();
showPage();
remoteBoot();
spotifyBoot();
sndBoot();