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

    /* What a phone's bar cannot hold on one row: the two sections past the
       five that fit, and the theme switch and the CV button, which used to
       take a whole line above the tabs. All four end up in a panel behind
       "More". Nothing is folded away until this runs: the markup leaves the
       links in the bar, where a phone stacks them onto a second line, leaves
       the utilities beside the logo, and hides the button instead. Only once
       the script is here does the bar go compact, so a visitor without
       JavaScript still reaches every one of them. On a wide screen the
       stylesheet hands the links back to the row and hides the button,
       whatever we do here. */
    var more = document.getElementById("navMore");
    var extra = document.getElementById("navExtra");
    var navEl = document.getElementById("nav");
    var tools = document.querySelector(".bar .tools");
    var barInner = document.querySelector(".bar-inner");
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
      /* The theme switch and the CV button are moved into the panel rather
         than copied into it: one of each in the document, so the button the
         click handler above was wired to is the one under the thumb, and a
         screen reader is not offered the CV twice. Moving them back on a wide
         screen puts them where the markup already had them, last in the bar. */
      var place = function (yes) {
        if (!tools || !barInner) return;
        var home = yes ? extra : barInner;
        if (tools.parentNode !== home) home.appendChild(tools);
      };
      var fold = function () {
        var yes = narrow.matches;
        place(yes);
        root.classList.toggle("nav-compact", yes);
        navEl.classList.toggle("is-folded", yes);
        more.hidden = !yes;
        if (yes) { open(false); }
        else { extra.hidden = false; more.classList.remove("is-open"); more.removeAttribute("aria-expanded"); }
      };
      fold();
      narrow.addEventListener("change", fold);
      more.addEventListener("click", function (e) { e.stopPropagation(); open(extra.hidden); });
      /* Anything tapped in the panel closes it, the theme switch included. The
         switch used to be the exception, on the reasoning that it changes the
         page you are already looking at rather than taking you somewhere, so
         leaving the panel up let you see the change. In the hand it reads as
         the panel having failed to close: every other row shuts it, and the
         page it is meant to show you is the part the open panel covers. */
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
