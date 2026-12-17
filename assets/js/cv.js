/* The CV page's own behaviour. The theme switch, the bar and everything else
   the shell does live in theme.js, the same file the rest of the site loads. */
(function(){
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Reveal on scroll. The stylesheet hides nothing on its own, so a block is
     hidden only once this runs and only if it is still below the fold: with no
     script, or with motion reduced, the CV reads in full. */
  if(!reduce && "IntersectionObserver" in window){
    var observer = new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(entry.isIntersecting){
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold:.15, rootMargin:"0px 0px -40px 0px" });
    document.querySelectorAll(".reveal").forEach(function(el){
      if(el.getBoundingClientRect().top > window.innerHeight){
        el.classList.add("pre");
        observer.observe(el);
      }
    });
  }

  /* A list that opens on demand: the certifications, and the technical skills.
     Nothing is folded away until this runs, so without JavaScript both read in
     full. The arrow is wrapped so it can move on its own: a label that says
     "show more" is more convincing when its arrow leans the way the list will
     go. */
  function label(text, arrow){ return text + ' <span class="more-arrow">' + arrow + "</span>"; }

  function foldable(buttonId, listId, more, less){
    var btn = document.getElementById(buttonId);
    var list = document.getElementById(listId);
    if(!btn || !list || !list.querySelector(".cv-extra")){ return; }
    list.classList.add("is-foldable");
    btn.hidden = false;
    btn.innerHTML = label(more, "\u2193");
    btn.addEventListener("click", function(){
      var open = list.classList.toggle("is-expanded");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.classList.toggle("is-open", open);
      btn.innerHTML = open ? label(less, "\u2191") : label(more, "\u2193");
    });
  }

  foldable("moreCerts", "certPills", "Show all certifications listed here", "Show fewer certifications");
  foldable("moreSkills", "skillList", "Show all technical skills", "Show fewer technical skills");
})();
