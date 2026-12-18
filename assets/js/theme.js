/* Runs in the head, before the page paints, so a returning visitor never sees the wrong theme flash.
   The theme follows the system until the visitor picks one, then remembers that choice. */
(function () {
  "use strict";
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem("theme");
    root.setAttribute("data-theme", saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  } catch (e) {}

  /* terms.html#home names a section of the home page, not this one - an old
     link, or the address bar's memory. Tidy the address rather than send the
     visitor to a 404. The home page has its own handling. */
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

    /* The two sections past the five that fit, plus the theme switch and the
       CV button, go into a panel behind "More". Nothing is folded away until
       this runs, so with no JavaScript everything stays reachable where the
       markup put it. */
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
      /* Ask the viewport rather than fold always and let the wide stylesheet
         undo it: on a wide screen the two links are simply in the bar. It is
         also what answers a phone turned on its side. */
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
      /* Anything tapped in the panel closes it, the theme switch included: a
         panel that stays up reads as one that failed to close, and it covers
         the page the new theme is meant to show you. */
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
