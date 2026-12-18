/* Runs in the head, before the page paints, so a returning visitor never sees the wrong theme flash.
   The theme follows the system until the visitor picks one, then remembers that choice. */
(function () {
  "use strict";
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem("theme");
    root.setAttribute("data-theme", saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  } catch (e) {}

  /* An address like terms.html#home names a section that lives on the home
     page, not here: it is a leftover from an old link or from the address
     bar's memory. The page itself is the right one, so the address is tidied
     rather than the visitor sent to a 404. The home page keeps its own
     handling, which maps the anchors the redesign replaced, so it is left
     alone. */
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

    /* The two sections that do not fit the phone's row of tabs. Nothing is
       folded away until this runs: the markup leaves both links in the bar,
       where a phone stacks them onto a second line, and hides the button
       instead. Only once the script is here does the nav become foldable and
       the button appear, so a visitor without JavaScript still reaches Reads
       and Contact. On a wide screen the stylesheet hands the links back to
       the row and hides the button, whatever we do here. */
    var more = document.getElementById("navMore");
    var extra = document.getElementById("navExtra");
    var navEl = document.getElementById("nav");
    if (more && extra && navEl) {
      var open = function (yes) {
        extra.hidden = !yes;
        more.setAttribute("aria-expanded", yes ? "true" : "false");
        more.classList.toggle("is-open", yes);
      };
      /* Only a screen too narrow for seven labels folds anything away. Asking
         the viewport rather than leaving the fold on and letting the wide
         stylesheet undo it keeps the markup honest at every width: on a wide
         screen the two links are simply in the bar, not hidden links that a
         rule happens to show. It is also what answers a phone turned on its
         side, where the bar goes from six tabs to all seven. */
      var narrow = window.matchMedia("(max-width: 640px)");
      var fold = function () {
        navEl.classList.toggle("is-folded", narrow.matches);
        more.hidden = !narrow.matches;
        if (narrow.matches) { open(false); }
        else { extra.hidden = false; more.classList.remove("is-open"); more.removeAttribute("aria-expanded"); }
      };
      fold();
      narrow.addEventListener("change", fold);
      more.addEventListener("click", function (e) { e.stopPropagation(); open(extra.hidden); });
      extra.addEventListener("click", function () { open(false); });
      document.addEventListener("click", function (e) {
        if (!extra.hidden && e.target !== more && !extra.contains(e.target)) open(false);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !extra.hidden) { open(false); more.focus(); }
      });
    }
  });
})();
