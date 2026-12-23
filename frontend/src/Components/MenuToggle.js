/* Menu icon + current page title. Import once, e.g. in index.js:
     import "./menu-toggle";
   Opens/closes the menu by toggling body.menu-open (see dashboard.css). */
(function () {
  if (window.__menuToggleReady) return;
  window.__menuToggleReady = true;

  /* Optional: set exact titles per route (lower-case path -> title) */
  var TITLES = {
    "/": "Dashboard",
    "/dashboard": "Dashboard"
    // "/goldloandetails": "Gold Loan",
  };

  var small = window.matchMedia("(max-width: 991.98px)");

  function titleFromPath() {
    var path = (location.pathname || "/").replace(/\/+$/, "") || "/";
    if (TITLES[path.toLowerCase()]) return TITLES[path.toLowerCase()];
    var last = path.split("/").pop() || "Dashboard";
    return last
      .replace(/[-_]+/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "menu-fab";
  btn.setAttribute("aria-label", "Toggle menu");
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>' +
    '<span class="menu-fab-title"></span>';
  var label = btn.querySelector(".menu-fab-title");

  var backdrop = document.createElement("div");
  backdrop.className = "menu-backdrop";

  document.body.appendChild(backdrop);
  document.body.appendChild(btn);

  function setOpen(v) {
    document.body.classList.toggle("menu-open", v);
    btn.setAttribute("aria-expanded", v ? "true" : "false");
  }
  function refreshTitle() {
    var t = titleFromPath();
    label.textContent = t;
    document.title = t;
  }

  btn.addEventListener("click", function () {
    setOpen(!document.body.classList.contains("menu-open"));
  });
  backdrop.addEventListener("click", function () { setOpen(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") setOpen(false);
  });

  /* After clicking a menu link: update the title; close the menu on small screens */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest(".app-body > :first-child a");
    if (!a) return;
    setTimeout(refreshTitle, 60);
    if (small.matches) setOpen(false);
  });
  window.addEventListener("popstate", function () { setTimeout(refreshTitle, 60); });

  refreshTitle();
})();