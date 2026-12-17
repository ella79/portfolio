/* Runs in the head, before the page paints, so a returning visitor never sees the wrong theme flash.
   The theme follows the system until the visitor picks one, then remembers that choice. */
(function () {
  "use strict";
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem("theme");
    root.setAttribute("data-theme", saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  } catch (e) {}

  /* An address like cv.html#home names a section that lives on the home page,
     not here: it is a leftover from an old link or from the address bar's
     memory. The page itself is the right one, so the address is tidied rather
     than the visitor sent to a 404. The home page keeps its own handling,
     which maps the anchors the redesign replaced, so it is left alone. */
  document.addEventListener("DOMContentLoaded", function () {
    var hash = location.hash.slice(1);
    if (hash && history.replaceState && !document.querySelector('script[src*="home.js"]')) {
      var target = null;
      try { target = document.getElementById(decodeURIComponent(hash)); } catch (e) { target = document.getElementById(hash); }
      if (!target) history.replaceState(null, "", location.pathname + location.search);
    }

    var button = document.getElementById("theme");
    var bar = document.getElementById("bar");
    function label() {
      if (button) button.setAttribute("aria-label", root.getAttribute("data-theme") === "dark" ? "Switch to light theme" : "Switch to dark theme");
    }
    label();
    if (button) button.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
      label();
    });
    if (bar) {
      var sync = function () { bar.classList.toggle("scrolled", window.scrollY > 8); };
      window.addEventListener("scroll", sync, { passive: true });
      sync();
    }
  });
})();
