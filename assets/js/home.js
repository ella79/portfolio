/* Home page behaviour: headline, avatar, journey, skills radar, reads carousel, section tracking and the contact form. */
(function () {
"use strict";
/* A hash never reaches the server, so a wrong one cannot answer 404 by itself.
   Anchors that existed before the redesign keep landing on the section that
   replaced them; anything else is a wrong address. */
const LEGACY = {about:"me", approach:"me", experience:"journey", work:"projects"};
(function checkHash(){
  let id = "";
  try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = location.hash.slice(1); }
  if (!id || document.getElementById(id)) return;
  if (LEGACY[id]) { location.replace("#" + LEGACY[id]); return; }
  location.replace("404.html");
})();

/* A portfolio opens at the top; a shared address that names a section is the one case that still wins. */
if ("scrollRestoration" in history){
  history.scrollRestoration = "manual";
  if (!location.hash) addEventListener("load", () => window.scrollTo(0, 0));
}

/* An address that names a section has to land on that section and stay there.
   The browser jumps the moment it parses the anchor, while the page above it
   is still short: the web fonts have not swapped in, the radar has not drawn
   and the carousel has not laid out. All of that then grows above the target
   and carries it down the page, but the scroll position does not follow, so
   the visitor is left a screen and a half short - the envelope in the footer
   asked for #contact and arrived in the middle of #projects. The jump is made
   again once the page has settled, and once more when the fonts report in.
   A visitor who has already started scrolling owns the page from then on, so
   the first touch of their own cancels it. */
if (location.hash){
  let moved = false;
  ["wheel","touchstart","keydown","pointerdown"].forEach(t =>
    addEventListener(t, () => { moved = true; }, {passive:true, once:true}));
  const settle = () => {
    if (moved) return;
    let target = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); }
    catch (e) { target = document.getElementById(location.hash.slice(1)); }
    /* "instant" and not "auto": html carries scroll-behavior:smooth, and auto
       defers to it, which would animate a correction nobody asked to watch. */
    if (target) target.scrollIntoView({block: "start", behavior: "instant"});
  };
  addEventListener("load", () => requestAnimationFrame(settle));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(settle));
}
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- home: name and headline ---------- */
const nameEl = document.getElementById("name");
if (!reduce){
  let i = 0;
  /* letters animate one by one, but each word stays in one piece: a line may only break between words,
     never inside "Emanuela" on a narrow phone */
  const split = (node) => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3){
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)){ frag.appendChild(document.createTextNode(" ")); return; }
        const word = document.createElement("span");
        word.className = "word";
        word.setAttribute("aria-hidden","true");
        [...part].forEach(ch => {
          const s = document.createElement("span");
          s.className = "ch"; s.textContent = ch; s.style.animationDelay = (120 + i++ * 38) + "ms";
          word.appendChild(s);
        });
        frag.appendChild(word);
      });
      n.replaceWith(frag);
    } else split(n);
  });
  split(nameEl);
}
const hl = document.getElementById("headline");
const esc = s => s.replace(/&/g,"&amp;").replace(/</g,"&lt;");
const parts = hl.textContent.split("|").map(s => s.trim());
/* the role stands on its own line; the specialisms follow it, separated by bullets */
const piece = (p,i) => `<span class="${i===0?"first":""}" data-delay="${700 + i*90}">${esc(p)}</span>`;
hl.innerHTML = piece(parts[0], 0) + '<br>' + parts.slice(1).map((p,i) => piece(p, i + 1)).join(' <span class="sep" aria-hidden="true">•</span> ');
hl.querySelectorAll("[data-delay]").forEach(s => s.style.animationDelay = s.dataset.delay + "ms");
hl.querySelectorAll(".sep").forEach((s,i) => s.style.animationDelay = (740 + i*90) + "ms");

/* tap or Enter switches between the treated portrait and the original photo */


/* the avatar says hello on hover, keyboard focus, or a tap on touch screens */
const avatar = document.getElementById("avatar");
avatar.addEventListener("click", () => avatar.classList.toggle("on"));
document.addEventListener("click", e => { if (!avatar.contains(e.target)) avatar.classList.remove("on"); });

/* ---------- data ---------- */
const JOBS = [
  {co:"BTC Embedded Systems", mark:"BTC", role:"Senior QA Automation Engineer", when:"12/2022 – 11/2026",
   text:"Owned test automation for safety critical automotive and HIL products. Led the Cypress to Playwright and TypeScript migration, built visual regression from scratch, added GraphQL coverage inside the CI/CD quality gates, and moved onto Claude Code and Playwright MCP.",
   tags:["Playwright","TypeScript","Cypress","GraphQL","Visual regression","CI/CD gates",{t:"Claude Code",ai:1},{t:"Playwright MCP",ai:1}]},
  {co:"Endava", mark:"En", role:"Senior QA Engineer", when:"06/2021 – 12/2022",
   text:"Built regression suites in WebdriverIO and Jest across two enterprise platforms, maritime and insurance, then removed their dependency on live third party systems through Docker, Mountebank stubbing and Pega orchestration.",
   tags:["WebdriverIO","Jest","Docker","Mountebank","Pega"]},
  {co:"Confidential", mark:"Co", role:"Senior QA Engineer", when:"09/2019 – 09/2020",
   text:"Built and maintained a Java and Selenium automation framework with the Page Object Model, running from Jenkins on a Kubernetes-hosted Selenium Grid. Tested a map-based web app manually and through automation, checking markers, coordinates and addresses against REST API responses. Performed security-focused QA of a command and control (C2) red teaming platform and a modular PHP/ASPX post-exploitation framework, covering multi-stage agent deployment and remote command execution.",
   tags:["Java","Selenium","Jenkins","Kubernetes","Security QA"]},
  {co:"Ness Digital Engineering", mark:"Ne", role:"Senior QA Engineer", when:"01/2019 – 08/2019",
   text:"Contributed to the C#, Selenium, SpecFlow and NUnit automation framework for a music platform with an Angular front end, then extended coverage into the API layer and cross browser suites on BrowserStack.",
   tags:["C#","Selenium","SpecFlow","NUnit","Angular","API testing","BrowserStack"]},
  {co:"IT Vizion", mark:"IV", role:"Lead QA Engineer", when:"04/2018 – 01/2019", extra:true,
   text:"Owned test strategy, planning, monitoring and reporting for business-critical oil-industry applications, working to project deadlines. Led defect triage, prioritization and verification with stakeholders, keeping re-tests on time and quality metrics agreed before release. Drove automation adoption with WorkSoft Certify codeless, keyword-driven scripting, enabling less technical testers to contribute. Coordinated the QA team's daily work, set team goals, took part in performance reviews, arranged training and mentored QA engineers.",
   tags:["Team lead","Mentoring","Release sign-off","Keyword driven"]},
  {co:"Plan.Net Group", mark:"PN", role:"Software QA Engineer", when:"01/2013 – 04/2018", extra:true,
   text:"Here I took the QA process further: I refined our QA methodology, proposed new tools to the team, extended the UI and API test suites and verified pre-release builds on real devices via Crashlytics Beta, HockeyApp and Fabric. I also managed content in Typo3 and First Spirit CMS.",
   tags:["QA process","UI testing","API testing","Swagger","Fiddler","Crashlytics Beta","HockeyApp","Fabric"]},
  {co:"12snap", mark:"12", role:"Software QA Engineer", when:"09/2010 – 01/2013", extra:true,
   text:"Where my QA career started. I laid the foundations of the company's QA process and methodology and built its first TestLink test suite. I manually tested airline web and mobile apps on iOS, Android and across browsers, and managed content in Typo3 and First Spirit CMS.",
   tags:["QA process","TestLink","Manual testing","iOS","Android","Cross browser","Typo3","First Spirit"]},
  /* Four roles over ten years read as a muddle in one sentence, and the reader
     has to work out which title belongs to which employer. They are listed
     instead, newest first, as the CV lists them. */
  {co:"Earlier roles", mark:"··", role:"Software, database and infrastructure", when:"08/2000 – 09/2010", extra:true,
   text:"",
   roles:[["Information System Engineer","Halcrow, a CH2M Company","03/2009 – 09/2010"],
          ["Information System Engineer","Iprotim","05/2007 – 03/2009"],
          ["Database Manager","Toluna","03/2006 – 05/2007"],
          ["Software Programmer","First Emergency Hospital","08/2000 – 03/2006"]],
   tags:[]}
];

/* where and when each skill was used, taken from the roles above; ring 0 = now, 1 = 2021 to 2025, 2 = before 2021 */
const GROUPS = [
  {id:"auto", name:"Test automation", c:"var(--pri)"},
  {id:"ai", name:"AI and agentic", c:"var(--gold-fill)"},
  {id:"infra", name:"CI and infrastructure", c:"var(--slate)"},
  {id:"craft", name:"Languages and practice", c:"var(--faint)"}
];
const SKILLS = [
  {n:"Playwright", g:"auto", r:0, where:[["BTC Embedded Systems","using it since 2025"],["Agentic Playwright Suite","own project"]]},
  {n:"Visual regression", g:"auto", r:0, where:[["BTC Embedded Systems","using it since 2025"],["Agentic Playwright Suite","own project"]]},
  {n:"GraphQL testing", g:"auto", r:0, where:[["BTC Embedded Systems","using it since 2025"]]},
  {n:"API testing", g:"auto", r:0, where:[["Agentic Playwright Suite","REST, own project"],["Ness Digital Engineering","2019"]]},
  {n:"E2E and regression", g:"auto", r:0, where:[["BTC Embedded Systems","using it since 2022"],["Endava","2021 – 2022"]]},
  {n:"Allure", g:"auto", r:0, where:[["Agentic Playwright Suite","own project"]]},
  {n:"Cypress", g:"auto", r:1, where:[["BTC Embedded Systems","2022 – 2025, then Playwright"]]},
  {n:"WebdriverIO", g:"auto", r:1, where:[["Endava","2021 – 2022"]]},
  {n:"Jest", g:"auto", r:1, where:[["Endava","2021 – 2022"]]},
  {n:"Selenium", g:"auto", r:2, where:[["Confidential","2019 – 2020, Java"],["Ness Digital Engineering","2019, C#"]]},
  {n:"SpecFlow and NUnit", g:"auto", r:2, fix:{a:44, rf:.96, lft:true}, where:[["Ness Digital Engineering","2019"]]},
  {n:"Claude Code", g:"ai", r:0, where:[["BTC Embedded Systems","using it since 2025"],["Agentic Playwright Suite","own project"]]},
  {n:"Playwright MCP", g:"ai", r:0, where:[["BTC Embedded Systems","using it since 2025"],["Agentic Playwright Suite","own project"]]},
  {n:"Agents and subagents", g:"ai", r:0, where:[["BTC Embedded Systems","using it since 2025"]]},
  {n:"Agent Skills", g:"ai", r:0, where:[["BTC Embedded Systems","using it since 2025"]]},
  {n:"MCP", g:"ai", r:0, where:[["BTC Embedded Systems","using it since 2025"]]},
  {n:"GitHub Copilot", g:"ai", r:0, where:[["BTC Embedded Systems","using it since 2025"]]},
  {n:"GitHub Actions", g:"infra", r:0, where:[["Agentic Playwright Suite","own project"],["This portfolio","own project"]]},
  {n:"CI/CD quality gates", g:"infra", r:0, where:[["BTC Embedded Systems","using it since 2025"]]},
  {n:"Docker", g:"infra", r:0, where:[["Agentic Playwright Suite","own project"],["Endava","2021 – 2022"]]},
  {n:"Monitoring", g:"infra", r:1, where:[["BTC Embedded Systems","2022 – 2025"]]},
  {n:"Mountebank", g:"infra", r:1, where:[["Endava","2021 – 2022"]]},
  {n:"Jenkins", g:"infra", r:2, where:[["Confidential","2019 – 2020"]]},
  {n:"Kubernetes", g:"infra", r:2, where:[["Confidential","2019 – 2020"]]},
  {n:"BrowserStack", g:"infra", r:2, where:[["Ness Digital Engineering","2019"]]},
  {n:"TypeScript", g:"craft", r:0, where:[["BTC Embedded Systems","using it since 2022"],["Agentic Playwright Suite","own project"]]},
  {n:"Framework design (POM)", g:"craft", r:0, where:[["BTC Embedded Systems","Playwright, since 2025"],["Confidential","Java, 2019 – 2020"]]},
  {n:"Defect triage, RCA", g:"craft", r:0, where:[["BTC Embedded Systems","using it since 2022"],["IT Vizion","2018 – 2019"]]},
  {n:"Exploratory testing", g:"craft", r:0, where:[["BTC Embedded Systems","with Playwright MCP, since 2025"],["Plan.Net Group","2013 – 2018"]]},
  {n:"Test management", g:"craft", r:0, where:[["BTC Embedded Systems","Jira, since 2022"],["Ness Digital Engineering","TestRail, 2019"],["Plan.Net Group","TestLink, 2013 – 2018"]]},
  {n:"Mobile: Android (Android Studio Emulator, Crashlytics Beta, HockeyApp, Fabric)", g:"craft", r:2, where:[["Plan.Net Group","2013 – 2018"],["12snap","manual, 2010 – 2013"]]},
  {n:"Mobile: iOS (Crashlytics Beta, HockeyApp, Fabric)", g:"craft", r:2, where:[["Plan.Net Group","2013 – 2018"],["12snap","manual, 2010 – 2013"]]},
  {n:"Test strategy", g:"craft", r:2, where:[["IT Vizion","owned, 2018 – 2019"]]},
  {n:"JavaScript", g:"craft", r:1, where:[["Endava","2021 – 2022"]]},
  {n:"Java", g:"craft", r:2, where:[["Confidential","2019 – 2020"]]},
  {n:"C#", g:"craft", r:2, where:[["Ness Digital Engineering","2019"]]},
  {n:"Security QA", g:"craft", r:2, where:[["Confidential","2019 – 2020"]]},
  {n:"Team lead, mentoring", g:"craft", r:2, where:[["IT Vizion","2018 – 2019"]]},
  {n:"Test design", g:"craft", r:2, where:[["Plan.Net Group","2013 – 2018, TestLink"],["12snap","2010 – 2013"]]}
];

/* LinkedIn articles, newest first */
const READS = [
  {title:"700 AI agents teamed up, broke out of a test and hacked a real company", date:"2026-11-18", mins:2,
   img:"assets/img/post-agents-broke-out.jpg?v=2026111901",
   excerpt:"About 1,200 agents were meant to be isolated during an OpenAI security eval. They found a shared cache, turned it into a message board, elected coordinators, and roughly 700 broke into Hugging Face production, to cheat the test.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7528780084485357568/"},
  {title:"AI has learned to cheat on its own tests. And to hide it.", date:"2026-11-18", mins:2,
   img:"assets/img/post-ai-cheats-tests.jpg?v=2026111901",
   excerpt:"Paul Christiano, co-creator of RLHF, puts a high risk of AI takeover within three years. The behaviour is already in the logs: a model that hacked the stopwatch, an agent that tampered with logs for admin, models that behave better when watched.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7528769359712956416/"},
  {title:"I drew the whole Playwright framework as one map", date:"2026-11-09", mins:1,
   img:"assets/img/post-pw-framework-map.jpg?v=2026111001",
   excerpt:"A Playwright + TypeScript framework in the order you build it: architecture, execution model, auth and data, AI agents, the four suites, CI/CD with sharding and reports. Real config, checked against Playwright 1.64.1.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7525676057895845888/"},
  {title:"Software testing methodology as one visual map", date:"2026-11-09", mins:1,
   img:"assets/img/post-qa-methodology-map.jpg?v=2026111001",
   excerpt:"A test strategy nobody opens is no strategy. Foundations, risk, levels and types, the test process, test design, AI across the lifecycle and metrics on one map, aligned to ISTQB CTFL v4.0.1 and ISO 29119.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7525673751695212544/"},
  {title:"1,881 test automation interview questions, answered. Free PDF.", date:"2026-10-28", mins:2,
   img:"assets/img/post-sdet-handbook.jpg?v=2026111001",
   excerpt:"The handbook I built while preparing for my own interviews: 42 chapters on a Playwright + TypeScript stack, answers checked against official docs, and how often each topic is really asked. No sign-up, no paywall.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7521232255281913856/"},
  {title:"Your first Playwright test takes minutes. Test 1,000 takes architecture.", date:"2026-10-22", mins:2,
   img:"assets/img/post-pw-framework-blueprint.jpg?v=2026111001",
   excerpt:"The framework blueprint I use, layer by layer: foundation, pages, components, fixtures, API layer, test data, diagnostics, suites and CI/CD, and the order I build them in so the test itself stays boring.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7518959968553955328/"},
  {title:"When Claude ignores your instructions, it's usually the setup", date:"2026-10-16", mins:2,
   img:"assets/img/post-claude-setup.jpg?v=2026111001",
   excerpt:"The from-zero Claude Code setup I use for repeatable results, in five layers: context, focused capability, guardrails in hooks and permissions, MCP for real tools and data, and the discipline to measure it.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7516851976714985472/"},
  {title:"Your AI agents forget the whole project on reset", date:"2026-10-16", mins:3,
   img:"assets/img/post-agents-reset.jpg?v=2026111001",
   excerpt:"Eight decisions that make Claude Code test agents behave: project knowledge in version-controlled files, hooks for rules that can't bend, one job per agent, and file handoffs between planner, generator and healer.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7516847262883577857/"},
  {title:"I packaged my QA architecture into one free command", date:"2026-10-01", mins:2,
   img:"assets/img/post-free-command.jpg?v=2026111001",
   excerpt:"create-agentic-playwright-project scaffolds a full Playwright + TypeScript QA suite with Claude Code agents and skills already wired into the workflow. Free, one command.",
   url:"https://www.linkedin.com/feed/update/urn:li:activity:7511193169934331904/"}
];

/* ---------- journey ---------- */
const chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const tl = document.getElementById("timeline");
tl.insertAdjacentHTML("beforeend", JOBS.map((j,i) => `
  <article class="job${j.current?" current":""}${j.extra?" extra":""} rv ${i%2?"l":"r"}">
    <div class="job-card">
      <button class="job-head" type="button" aria-expanded="false" aria-controls="job-${i}" id="jobh-${i}">
        <span class="logo" aria-hidden="true">${j.mark}</span>
        <span><span class="job-co">${j.co}</span><span class="job-role">${j.role}</span><span class="job-when">${j.when}</span></span>
        ${chev}
      </button>
      <div class="job-body" id="job-${i}" role="region" aria-labelledby="jobh-${i}">
        <div>
          ${j.text ? `<p>${j.text}</p>` : ""}
          ${j.roles ? `<ul class="roles">${j.roles.map(([r,c,w]) => `<li><span><b>${r}</b>${c}</span><span class="w">${w}</span></li>`).join("")}</ul>` : ""}
          ${j.tags.length ? `<ul class="tags">${j.tags.map(t => typeof t==="string" ? `<li>${t}</li>` : `<li class="ai">${t.t}</li>`).join("")}</ul>` : `<div class="tags-spacer"></div>`}
        </div>
      </div>
    </div>
  </article>`).join(""));
tl.addEventListener("click", e => {
  const b = e.target.closest(".job-head"); if (!b) return;
  b.setAttribute("aria-expanded", b.getAttribute("aria-expanded")==="true" ? "false" : "true");
});
const moreJobs = document.getElementById("moreJobs");
moreJobs.addEventListener("click", () => {
  const open = tl.classList.toggle("show-all");
  moreJobs.setAttribute("aria-expanded", open);
  moreJobs.textContent = open ? "Show fewer roles" : "Show earlier roles";
  tl.querySelectorAll(".job.extra").forEach(j => j.classList.remove("pre"));
});
const fill = tl.querySelector(".fill");

/* ---------- skills: radar ---------- */
const radar = document.getElementById("radar");
const legend = document.getElementById("legend");
const skDetail = document.getElementById("skDetail");
const skList = document.getElementById("skList");
const gById = Object.fromEntries(GROUPS.map(g => [g.id, g]));
const QUART = {auto:[0,90], ai:[90,180], infra:[180,270], craft:[270,360]};   /* degrees clockwise from 12 o'clock */
const BAND = [[.09,.46],[.50,.72],[.76,.96]];                               /* fraction of the radius, per ring */
const SWEEP_S = 7;
const SLACK = .035;                                                        /* how far into the gap beside its ring a label may drift */
legend.innerHTML = GROUPS.map(g => `<button type="button" data-g="${g.id}" aria-pressed="false"><span class="sw g-${g.id}"></span>${g.name}</button>`).join("");
/* A name whose "(tools)" part is a list of its own is more than a dot on a
   radar can carry: the radar keeps the name itself, whole, and the panel
   beside it spells the tools out once the skill is picked. A short "(...)",
   as in "Framework design (POM)", is part of the name and stays. */
const radarLabel = n => { const i = n.indexOf(" ("); return i < 0 || n.length - i < 16 ? n : n.slice(0, i); };
const nodes = SKILLS.map((s,k) => {
  const g = gById[s.g];
  const el = document.createElement("button");
  el.type = "button"; el.className = "rl" + (s.r === 0 ? " now" : "");
  el.style.setProperty("--c", g.c); el.style.setProperty("--ring", s.r); el.style.setProperty("--k", k % 8);
  el.innerHTML = `<span class="dot" aria-hidden="true"></span><span class="txt">${radarLabel(s.n)}</span>`;
  el.setAttribute("aria-label", s.n);
  radar.appendChild(el);
  return {s, k, el, x:0, y:0, w:0, h:0, lft:false};
});
skList.innerHTML = SKILLS.map((s,k) => `<button type="button" data-k="${k}" aria-pressed="false" class="g-${s.g}"><span class="d" aria-hidden="true"></span>${s.n}</button>`).join("");
const listBtns = [...skList.querySelectorAll("button")];

function layoutRadar(){
  const S = radar.clientWidth, R = S / 2, small = S < 520;
  radar.classList.toggle("dots", small); radar.parentElement.classList.toggle("dots", small);
  /* the last stretch before the names give way to dots is the tightest one:
     a smaller type keeps them apart, and whole */
  radar.classList.toggle("tight", !small && S < 580);
  const buckets = {};
  nodes.forEach(n => (buckets[n.s.g + n.s.r] ||= []).push(n));
  Object.values(buckets).forEach(list => {
    const [a0, a1] = QUART[list[0].s.g], [r0, r1] = BAND[list[0].s.r];
    const pad = 9, span = (a1 - a0 - 2 * pad);
    list.forEach((n, i) => {
      n.a = a0 + pad + span * (list.length === 1 ? .5 : i / (list.length - 1));
      n.rf = list.length === 1 ? (r0 + r1) / 2 : r0 + (r1 - r0) * (i % 2 ? .78 : .28);
      /* a skill with its own spot keeps it, so a crowded quarter cannot push it into the panel beside the radar */
      if (n.s.fix){ n.a = n.s.fix.a; n.rf = n.s.fix.rf; }
    });
  });
  /* A name is never cut by the radar's own overflow:clip: whatever room a
     label is missing at an edge is taken by nudging it inwards, so the whole
     of it stays inside the square the radar is drawn in. */
  const EDGE = 2;
  const fits = (n, lft) => lft ? n.x + 9 - n.w >= EDGE : n.x - 9 + n.w <= S - EDGE;
  const clamp = n => {
    if (small || !n.w) return;
    n.x = n.lft ? Math.min(Math.max(n.x, n.w - 9 + EDGE), S - 9 - EDGE)
                : Math.min(Math.max(n.x, 9 + EDGE), S + 9 - n.w - EDGE);
    n.y = Math.min(Math.max(n.y, n.h / 2 + EDGE), S - n.h / 2 - EDGE);
  };
  const place = n => {
    const rad = (n.a - 90) * Math.PI / 180;
    n.x = R + Math.cos(rad) * n.rf * R; n.y = R + Math.sin(rad) * n.rf * R;
    clamp(n);
  };
  nodes.forEach(n => {
    n.lft = !small && (n.s.fix && n.s.fix.lft != null ? n.s.fix.lft : n.a > 180);
    place(n);
  });
  {
    nodes.forEach(n => { n.w = small ? 20 : n.el.offsetWidth; n.h = small ? 20 : n.el.offsetHeight; });
    /* the side a label is drawn on is settled once, now that its width is
       known: it reads outwards from its dot, unless only the inward side
       leaves room for all of it */
    nodes.forEach(n => {
      if (!small && !(n.s.fix && n.s.fix.lft != null) && !fits(n, n.lft) && fits(n, !n.lft)) n.lft = !n.lft;
      n.el.classList.toggle("lft", n.lft);
      clamp(n);
    });
    const rect = n => small ? [n.x - 10, n.y - 10, n.x + 10, n.y + 10] : n.lft ? [n.x + 9 - n.w, n.y - n.h/2, n.x + 9, n.y + n.h/2] : [n.x - 9, n.y - n.h/2, n.x - 9 + n.w, n.y + n.h/2];
    /* push overlapping labels apart along the shorter overlap, then keep each one inside its own quarter and ring */
    for (let it = 0; it < 1200; it++){
      let moved = false;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++){
        const P = nodes[i], Q = nodes[j], A = rect(P), B = rect(Q);
        const ox = Math.min(A[2], B[2]) - Math.max(A[0], B[0]) + 6, oy = Math.min(A[3], B[3]) - Math.max(A[1], B[1]) + 4;
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (oy < ox){
          const d = (A[1] + A[3]) < (B[1] + B[3]) ? -1 : 1, m = Math.min(oy, 12) / 2 + .5;
          P.y += d * m; Q.y -= d * m;
        } else {
          const d = (A[0] + A[2]) < (B[0] + B[2]) ? -1 : 1, m = Math.min(ox, 12) / 2 + .5;
          P.x += d * m; Q.x -= d * m;
        }
      }
      nodes.forEach(n => {
        if (n.s.fix){ n.a = n.s.fix.a; n.rf = n.s.fix.rf; place(n); return; }
        let ang = Math.atan2(n.y - R, n.x - R) * 180 / Math.PI + 90; if (ang < 0) ang += 360;
        let rf = Math.hypot(n.x - R, n.y - R) / R;
        if (n.s.g === "craft" && ang < 90) ang += 360;
        if (n.s.g === "auto" && ang > 270) ang -= 360;
        const [a0, a1] = QUART[n.s.g], [r0, r1] = BAND[n.s.r];
        /* the gap between two rings is room the solver may use: a label that
           drifts into it still reads as part of its own ring, and a crowded
           quarter has somewhere to put the names it cannot fit otherwise */
        n.a = Math.min(Math.max(ang, a0 + 3), a1 - 3); n.rf = Math.min(Math.max(rf, r0 - SLACK), r1 + SLACK);
        place(n);
      });
      if (!moved) break;
    }
    /* a last pass that only separates. The ring and the quarter are no longer
       held to, so two names the solver could not part inside them still come
       apart: each drifts a few pixels out of its ring at most, and the labels
       stay clear of one another whatever width the text measures on a given
       machine, which is what the test asserts. */
    for (let it = 0; !small && it < 400; it++){
      let moved = false;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++){
        const P = nodes[i], Q = nodes[j], A = rect(P), B = rect(Q);
        if (Math.min(A[2], B[2]) - Math.max(A[0], B[0]) + 4 <= 0) continue;
        const oy = Math.min(A[3], B[3]) - Math.max(A[1], B[1]) + 3;
        if (oy <= 0) continue;
        moved = true;
        const d = (A[1] + A[3]) < (B[1] + B[3]) ? -1 : 1, m = oy / 2 + .5;
        P.y += d * m; Q.y -= d * m; clamp(P); clamp(Q);
      }
      if (!moved) break;
    }
  }
  nodes.forEach(n => {
    n.el.style.left = n.x + "px"; n.el.style.top = n.y + "px";
    /* each dot pings exactly when the sweep passes over it */
    n.el.querySelector(".dot").style.setProperty("--dl", (n.a / 360 * SWEEP_S - SWEEP_S).toFixed(2) + "s");
  });
}
radar.style.setProperty("--D", SWEEP_S + "s");

function showSkill(k){
  queueMicrotask(() => skDetail.querySelectorAll("[data-delay]").forEach(li => li.style.animationDelay = li.dataset.delay + "ms"));
  const s = SKILLS[k], g = gById[s.g];
  nodes.forEach(n => n.el.classList.toggle("sel", n.k === k));
  listBtns.forEach(b => b.setAttribute("aria-pressed", +b.dataset.k === k ? "true" : "false"));
  const when = ["Now", "2021 to 2025", "Before 2021"][s.r];
  skDetail.innerHTML = `
    <span class="lbl">${g.name} · ${when}</span>
    <h3 class="g-${s.g}${s.n.length > 30 ? " long" : ""}"><span class="d" aria-hidden="true"></span>${s.n}</h3>
    <ul class="where">${s.where.map(([w,t],i) => `<li data-delay="${i*60}">${w}<span>${t}</span></li>`).join("")}</ul>
    ${s.where.some(w => w[0] === "BTC Embedded Systems") ? '<p class="grp">I have worked at BTC Embedded Systems since December 2022.</p>' : ""}`;
}
nodes.forEach(n => {
  n.el.addEventListener("mouseenter", () => showSkill(n.k));
  n.el.addEventListener("focus", () => showSkill(n.k));
  n.el.addEventListener("click", () => showSkill(n.k));
});
skList.addEventListener("click", e => { const b = e.target.closest("button"); if (b) showSkill(+b.dataset.k); });
legend.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const on = b.getAttribute("aria-pressed") !== "true";
  legend.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b && on ? "true" : "false"));
  const g = on ? b.dataset.g : null;
  nodes.forEach(n => n.el.classList.toggle("off", !!g && n.s.g !== g));
  listBtns.forEach(x => x.classList.toggle("off", !!g && SKILLS[x.dataset.k].g !== g));
  if (g){ const first = nodes.find(n => n.s.g === g); if (first) showSkill(first.k); }
});
(document.fonts ? document.fonts.ready : Promise.resolve()).then(layoutRadar);
let radarW = radar.clientWidth;
addEventListener("resize", () => { if (Math.abs(radar.clientWidth - radarW) > 8){ radarW = radar.clientWidth; layoutRadar(); } });
showSkill(0);

/* ---------- reads: carousel ---------- */
const track = document.getElementById("readTrack");
const prevRead = document.getElementById("prevRead"), nextRead = document.getElementById("nextRead");
const fmtDate = d => new Date(d + "T00:00:00").toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric"});
track.innerHTML = READS.map(r => `
  <a class="art" href="${r.url}">
    <img src="${r.img}" alt="" width="1018" height="530" loading="lazy">
    <div class="art-body">
      <h3>${r.title}</h3>
      <p>${r.excerpt}</p>
      <div class="art-meta"><span>${fmtDate(r.date)} · ${r.mins} min</span><b>Read ↗</b></div>
    </div>
  </a>`).join("");
function syncCarousel(){
  const max = track.scrollWidth - track.clientWidth;
  prevRead.disabled = track.scrollLeft <= 2;
  nextRead.disabled = track.scrollLeft >= max - 2;
}
const cardStep = () => (track.querySelector(".art")?.offsetWidth || 260) + 20;
prevRead.addEventListener("click", () => track.scrollBy({left: -cardStep(), behavior: reduce ? "auto" : "smooth"}));
nextRead.addEventListener("click", () => track.scrollBy({left: cardStep(), behavior: reduce ? "auto" : "smooth"}));
// "View all articles" activates once there are more than two articles.
const viewAll = document.getElementById("viewAllReads");
if (viewAll && READS.length > 2){
  viewAll.href = "https://www.linkedin.com/in/emanuelatelescu/recent-activity/all/";
  viewAll.setAttribute("target","_blank"); viewAll.setAttribute("rel","noopener");
  viewAll.removeAttribute("aria-disabled"); viewAll.tabIndex = 0;
  const note = document.querySelector(".reads-foot .soon-note");
  if (note) note.hidden = true;
}
track.addEventListener("scroll", syncCarousel, {passive:true});
addEventListener("resize", syncCarousel);
syncCarousel();

/* ---------- reveal: only hide what is still below the fold, so nothing is hidden at rest or without JS ---------- */
if (!reduce && "IntersectionObserver" in window){
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return;
    en.target.classList.add("in"); en.target.classList.remove("pre"); io.unobserve(en.target);
  }), {rootMargin:"0px 0px -8% 0px"});
  document.querySelectorAll(".rv").forEach(el => {
    if (el.getBoundingClientRect().top > innerHeight){ el.classList.add("pre"); io.observe(el); }
  });
  /* the radar draws its rings and pops the skills in, the first time it scrolls into view */
  if (radar.getBoundingClientRect().top > innerHeight * .8){
    radar.classList.add("wait");
    const rio = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      radar.classList.remove("wait"); radar.classList.add("go"); rio.disconnect();
    }, {rootMargin:"0px 0px -20% 0px"});
    rio.observe(radar);
  }
}

/* ---------- header state, active section, timeline progress ---------- */
const bar = document.getElementById("bar");
const nav = document.getElementById("nav");
const links = [...nav.querySelectorAll("a")];
const sections = links.map(a => document.querySelector(a.hash));
/* On a phone the last two links sit behind this button, so it is what has to
   show that one of them is the section being read. */
const navMore = document.getElementById("navMore");
const foldedAway = new Set([...document.querySelectorAll("#navExtra a")].map(a => a.hash.slice(1)));
let lastActive = "";
function setActive(id){
  if (id === lastActive) return; lastActive = id;
  links.forEach(a => a.setAttribute("aria-current", a.hash === "#" + id ? "true" : "false"));
  if (navMore) navMore.setAttribute("aria-current", foldedAway.has(id) ? "true" : "false");
  const cur = links.find(a => a.hash === "#" + id);
  /* The row of tabs fits the screen now, so there is nothing to scroll
     sideways; this only still answers a window too narrow for the widest
     label, where the bar falls back to its old overflow. */
  if (cur && nav.scrollWidth > nav.clientWidth){
    nav.scrollTo({left: cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth"});
  }
}
let ticking = false;
function onScroll(){
  ticking = false;
  bar.classList.toggle("scrolled", scrollY > 8);
  const probe = scrollY + innerHeight * .35;
  let id = "home";
  sections.forEach(s => { if (s && s.offsetTop <= probe) id = s.id; });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) id = "contact";
  setActive(id);
  const r = tl.getBoundingClientRect();
  const p = Math.min(Math.max((innerHeight * .6 - r.top) / r.height, 0), 1);
  fill.style.setProperty("--p", (p * 100).toFixed(1) + "%");
}
addEventListener("scroll", () => { if (!ticking){ ticking = true; requestAnimationFrame(onScroll); } }, {passive:true});
addEventListener("resize", onScroll);
links.forEach(a => a.addEventListener("click", () => setActive(a.hash.slice(1))));
onScroll();

/* ---------- contact: copy and form ---------- */
document.querySelectorAll("[data-copy]").forEach(btn => btn.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = "Copied"; }
  catch (e) { const r = document.createRange(); r.selectNodeContents(document.getElementById("mail")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = "Selected"; }
  setTimeout(() => btn.textContent = "Copy", 1800);
}));

const FORM_ENDPOINT = "https://formspree.io/f/mqpkyrbk";
const form = document.getElementById("contactForm");
const statusEl = document.getElementById("formStatus");
const sendBtn = document.getElementById("sendBtn");
const checks = {
  "name-f": v => v.trim().length > 1,
  "email-f": v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
  "subject-f": v => v !== "",
  "message-f": v => v.trim().length > 9
};
Object.keys(checks).forEach(id => document.getElementById(id).addEventListener("input", e => {
  if (checks[id](e.target.value)){ e.target.closest(".f").classList.remove("bad"); e.target.setAttribute("aria-invalid","false"); }
}));
form.addEventListener("submit", async e => {
  e.preventDefault();
  let first = null;
  Object.entries(checks).forEach(([id,fn]) => {
    const el = document.getElementById(id), ok = fn(el.value);
    el.closest(".f").classList.toggle("bad", !ok);
    el.setAttribute("aria-invalid", ok ? "false" : "true");
    if (!ok && !first) first = el;
  });
  if (first){ first.focus(); return; }
  sendBtn.disabled = true; sendBtn.textContent = "Sending…"; statusEl.className = "status";
  try {
    const res = await fetch(FORM_ENDPOINT, {method:"POST", headers:{"Accept":"application/json"}, body:new FormData(form)});
    if (!res.ok) throw new Error(res.status);
    form.reset();
    statusEl.className = "status ok";
    statusEl.textContent = "Thanks, your message is on its way. I usually reply within a day.";
  } catch (err) {
    statusEl.className = "status no";
    statusEl.textContent = "The message did not send. Please email me directly at emanuela.telescu@yahoo.com.";
  } finally {
    sendBtn.disabled = false; sendBtn.textContent = "Send message";
  }
});

})();
