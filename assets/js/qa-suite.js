(function () {
  "use strict";

  /* This page shows a run it did not start. A browser cannot launch Playwright,
     so the honest version of a runner here is a replay: read the Allure report
     that GitHub Actions published for the suite, then play back the run it
     recorded, with the statuses and the durations it recorded. Every number on
     the page is read from that report, which is also why none of them can go
     stale: the next CI run rewrites them without this page being touched. */
  var REPORT = "https://ella79.github.io/agentic-playwright-suite/";

  var suiteList = document.getElementById("suiteList");
  var log = document.getElementById("consoleLog");
  var runButton = document.getElementById("runSuites");
  if (!suiteList || !log || !runButton) { return; }

  var runLabel = runButton.querySelector(".run-label") || runButton;
  var hint = document.getElementById("runHint");
  var progress = document.getElementById("runProgress");
  var consoleBrowser = document.getElementById("consoleBrowser");
  var counter = document.getElementById("consoleCount");
  var results = document.getElementById("runnerResults");
  var frame = document.getElementById("allureFrame");
  var reportLink = document.getElementById("reportLink");
  var embedMeta = document.getElementById("embedMeta");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var suites = [];
  var report = {};
  var running = false;
  /* true once the published report is in and the button can replay it */
  var ready = false;
  var drawn = false;

  var SVG_NS = "http://www.w3.org/2000/svg";
  var CHECK = "✓";
  var CROSS = "×";
  /* the verdict on a suite that did not come back clean. A cross in a circle at
     the head of a row that also expands is read as a close button, and this one
     never changed when the row opened, so it looked like a broken one. */
  var ALERT = "!";
  var ARROW = "▾";
  /* the order a run is summarised in, so the console line, the card and the bar
     all name the statuses the same way round */
  var STATUSES = ["passed", "failed", "broken", "skipped", "unknown"];

  /* ---------- formatting ---------- */

  function secs(ms) {
    return (ms / 1000).toFixed(1) + "s";
  }

  function wall(ms) {
    var total = Math.round(ms / 1000);
    var m = Math.floor(total / 60);
    return m ? m + "m " + (total % 60) + "s" : total + "s";
  }

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  function when(ms) {
    return new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  /* ---------- small dom helpers ---------- */

  function el(tag, className, textContent) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (textContent !== undefined) { node.textContent = textContent; }
    return node;
  }

  function svg(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (key) {
      node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function set(id, value) {
    var node = document.getElementById(id);
    if (node) { node.textContent = String(value); }
  }

  function fill(node, children) {
    node.innerHTML = "";
    children.forEach(function (child) { node.appendChild(child); });
  }

  /* ---------- reading the report ---------- */

  /* Allure nests suite, then area, then the describe block, then the tests.
     Depth is not worth assuming: a leaf is whatever carries a status. */
  function leaves(node, out) {
    if (!node) { return out; }
    if (node.children && node.children.length) {
      node.children.forEach(function (child) { leaves(child, out); });
    } else if (node.status) {
      out.push(node);
    }
    return out;
  }

  function duration(test) {
    return (test.time && test.time.duration) || 0;
  }

  /* A branch directly under a suite is either an engine or an area, and the
     tree alone does not say which: both are just names with tests underneath.
     The suite writes the engine twice, as the branch name and as a parameter on
     each of its results, so that is what tells them apart. Reading the tree
     position instead would break the next time a display grouping moves, which
     is exactly what happened when the cross browser results came home. */
  function isEngineBranch(branch) {
    var tests = leaves(branch, []);
    return (
      tests.length > 0 &&
      tests.every(function (test) { return (test.parameters || []).indexOf(branch.name) !== -1; })
    );
  }

  /* The whole verdict, not just the passing half: a bar drawn from the pass
     rate alone leaves the rest as track, and the track is grey, which is what
     this page uses for skipped. */
  function tally(tests) {
    var counts = {};
    STATUSES.forEach(function (status) { counts[status] = 0; });
    tests.forEach(function (test) {
      var status = counts[test.status] === undefined ? "unknown" : test.status;
      counts[status] += 1;
    });
    return counts;
  }

  /* "1 passed, 4 failed, 2 broken" rather than a percentage: a reader hovering
     a slice of a chart wants the numbers behind it, and the statuses it does
     not have are noise. */
  function describe(counts) {
    var parts = [];
    STATUSES.forEach(function (status) {
      if (counts[status]) { parts.push(counts[status] + " " + status); }
    });
    return parts.join(", ") || "no results";
  }

  /* One line per suite, and per engine where a suite ran on more than one.
     "Functional E2E on Chromium: 0 passed, 20 failed" is the sentence the
     charts could not say: the ring knew the total and the bar knew the suite,
     and neither of them knew which browser the failures came from. */
  function breakdown() {
    var lines = [];
    suites.forEach(function (suite) {
      if (suite.engines.length > 1) {
        suite.engines.forEach(function (engine) {
          lines.push(suite.name + " on " + engineName(engine.name) + ": " + describe(engine.counts));
        });
      } else {
        var only = suite.engines.length ? " on " + engineName(suite.engines[0].name) : "";
        lines.push(suite.name + only + ": " + describe(suite.counts));
      }
    });
    return lines;
  }

  /* Allure's Overview widget reads only the top level of the suites tree, so
     while both engines shared a parent it drew one bar for forty results and a
     run that failed everything on Chromium and passed everything on WebKit
     looked like one suite that half worked. The suite now puts the engine in
     the parent name, "Functional E2E · Chromium".
     Folding those back under one parent here means the rest of this file reads
     the tree it always read: the engine becomes a branch again, and the chips,
     the filter, the areas and the per engine tooltips carry on unchanged. It
     also means the page works against a report published before the change,
     which it has to, because the two repositories deploy separately. */
  var ENGINE_SEP = " · ";

  /* Allure does not promise the order of its own top level between runs
     either, the same instability the engine sort above exists to settle: this
     suite list came out Visual Regression first on one run and Functional
     E2E first on the next, with nothing in the run itself to explain the swap.
     Named suites sort to the front in this order; anything unrecognised keeps
     whatever relative order it arrived in, appended after. */
  var SUITE_ORDER = ["Functional E2E", "Visual Regression", "API"];

  function foldEngines(tree) {
    var out = [];
    var byBase = {};
    (tree.children || []).forEach(function (node) {
      var at = String(node.name || "").indexOf(ENGINE_SEP);
      if (at === -1) { out.push(node); return; }
      var base = node.name.slice(0, at);
      if (!byBase[base]) {
        byBase[base] = { name: base, children: [] };
        out.push(byBase[base]);
      }
      /* the engine node keeps its own address, which is the one a filtered
         replay should open the report on */
      byBase[base].children.push({
        name: node.name.slice(at + ENGINE_SEP.length),
        uid: node.uid,
        children: node.children || []
      });
    });
    out = out
      .map(function (node, index) { return { node: node, index: index }; })
      .sort(function (a, b) {
        var rank = function (entry) {
          var at = SUITE_ORDER.indexOf(entry.node.name);
          return at === -1 ? SUITE_ORDER.length + entry.index : at;
        };
        return rank(a) - rank(b);
      })
      .map(function (entry) { return entry.node; });
    return { name: tree.name, uid: tree.uid, children: out };
  }

  function readSuites(tree) {
    return (tree.children || []).map(function (suite) {
      var tests = leaves(suite, []);
      var sum = 0;
      tests.forEach(function (test) { sum += duration(test); });
      var branches = suite.children || [];
      var engines = branches.filter(isEngineBranch);
      var byEngine = engines.length === branches.length && engines.length > 0;

      /* When the branches are engines, the areas sit one level further down and
         the same area appears under every engine. Summing them by name keeps
         the column honest: Authentication has to read as all of its runs, not
         as the ones that happened to run first. */
      var areaTotals = {};
      var areaOrder = [];
      (byEngine ? branches : [suite]).forEach(function (holder) {
        (byEngine ? holder.children || [] : branches).forEach(function (area) {
          if (!areaTotals[area.name]) {
            areaTotals[area.name] = { name: area.name, count: 0, sum: 0 };
            areaOrder.push(area.name);
          }
          leaves(area, []).forEach(function (test) {
            areaTotals[area.name].count += 1;
            areaTotals[area.name].sum += duration(test);
          });
        });
      });

      return {
        name: suite.name,
        /* Allure gives every branch an address of its own. Carrying it lets a
           filtered replay open the report on the same branch it just played,
           instead of dropping the reader at the top of the whole run. */
        uid: suite.uid,
        counts: tally(tests),
        engines: engines.map(function (branch) {
          var inBranch = leaves(branch, []);
          return {
            name: branch.name,
            uid: branch.uid,
            total: inBranch.length,
            passed: inBranch.filter(function (test) { return test.status === "passed"; }).length,
            counts: tally(inBranch)
          };
        /* Allure does not promise the order of its top level between runs, so
           the chips came out WebKit first on one run and Chromium first on the
           next, and the same page read differently from one day to the other.
           Sorted by name, which is also the order Playwright lists its own
           browsers in: chromium, firefox, webkit. Everything that walks the
           engines reads this list, so the chips, the tooltips, the browser row
           and the console bar all settle on the same order at once. */
        }).sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }),
        /* Same reasoning as the engine sort above: Allure does not promise the
           order areas come out in, so this list read differently from one run
           to the next with nothing on the page explaining why. Sorted by
           name for the same stability. */
        areas: areaOrder
          .map(function (name) { return areaTotals[name]; })
          .sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }),
        /* start order is the order the run happened in, and a replay that loses
           it is an animation rather than a record of anything */
        tests: tests.sort(function (a, b) {
          return ((a.time && a.time.start) || 0) - ((b.time && b.time.start) || 0);
        }),
        passed: tests.filter(function (test) { return test.status === "passed"; }).length,
        total: tests.length,
        sum: sum
      };
    });
  }

  /* A suite that ran on a single engine has no engine branch to read: its tree
     forks on area instead, so the column had chips for the functional suite and
     nothing at all for the visual one, and there was no way to replay the
     visual suite on its own. The engine is still recorded on every result, so a
     name that every test in the suite carries, and that another suite has
     already proved is an engine rather than an area, is this suite's engine.
     Guessing from the environment note instead would be guessing: that field is
     written by hand and has been wrong before. */
  function deriveEngines(list) {
    var vocabulary = [];
    list.forEach(function (suite) {
      suite.engines.forEach(function (engine) {
        if (vocabulary.indexOf(engine.name) === -1) { vocabulary.push(engine.name); }
      });
    });

    list.forEach(function (suite) {
      if (suite.engines.length || !suite.tests.length) { return; }
      var found = vocabulary.filter(function (name) {
        return suite.tests.every(function (test) {
          return (test.parameters || []).indexOf(name) !== -1;
        });
      });
      /* one name, or none: two would mean the tests are not split by engine
         after all, and a chip that claims otherwise is worse than no chip */
      if (found.length !== 1) { return; }
      suite.engines = [{
        name: found[0],
        /* the whole suite is the branch here, so it is the suite's own address
           the report should open on */
        uid: suite.uid,
        total: suite.total,
        passed: suite.passed,
        counts: suite.counts
      }];
    });
    return list;
  }

  function value(list, name) {
    var found = (list || []).filter(function (row) { return row.name === name; })[0];
    return found && found.values && found.values.length ? found.values.join(", ") : "";
  }

  /* ---------- the header strip ---------- */

  function renderProvenance() {
    var executor = (report.executors || [])[0] || {};
    var env = report.environment || [];
    var retry = (report.retries || [])[0];
    var stop = (report.summary.time || {}).stop;

    set("provBuild", executor.buildName || "not recorded");
    set("provBranch", value(env, "Branch") || "not recorded");
    set("provCommit", (value(env, "Commit") || "").slice(0, 8) || "not recorded");
    set("provRetries", retry && retry.data ? String(retry.data.retry) : "0");
    set("provWhen", stop ? when(stop) : "not recorded");

    var link = document.getElementById("provLink");
    if (link && executor.buildUrl) { link.setAttribute("href", executor.buildUrl); }
  }

  function renderStats() {
    var stat = report.summary.statistic || {};
    var time = report.summary.time || {};
    var clean = stat.total && stat.passed === stat.total;
    /* Results, not tests. A case that runs on two browsers is two results and
       one case, so calling the total "tests" would claim twice the coverage
       that exists. The distinct count sits beside it and says what is really
       there. */
    var cases = distinctNames(
      suites.reduce(function (all, suite) { return all.concat(suite.tests); }, [])
    );
    set("statTests", stat.total || 0);
    set("statCases", cases);
    set("statSuites", suites.length);
    set("statPassing", (stat.total ? Math.round((stat.passed / stat.total) * 100) : 0) + "%");
    set("statDuration", wall(time.duration || 0));

    var passing = document.getElementById("statPassing");
    if (passing) { passing.classList.toggle("is-off", !clean); }
    if (embedMeta && time.stop) {
      embedMeta.textContent = "Allure report, published by GitHub Actions on " + when(time.stop);
    }
  }

  /* ---------- the suite column ---------- */

  function renderSuites() {
    suiteList.innerHTML = "";
    suites.forEach(function (suite, index) {
      var box = el("div", "suite");
      var head = el("button", "suite-head");
      head.type = "button";
      head.setAttribute("aria-expanded", "false");

      /* a verdict rather than a control: a tick when every result held, an
         exclamation when one did not. Both are readable at a glance and
         neither can be mistaken for the thing that opens the row. */
      var clean = suite.passed === suite.total;
      var mark = el("span", clean ? "suite-mark" : "suite-mark is-off", clean ? CHECK : ALERT);
      mark.setAttribute("role", "img");
      mark.setAttribute(
        "aria-label",
        clean ? "Every result passed" : suite.total - suite.passed + " of " + suite.total + " results did not pass"
      );
      mark.title = mark.getAttribute("aria-label");
      var count = el("span", "suite-count", plural(suite.total, "test"));
      var arrow = el("span", "suite-arrow", ARROW);
      arrow.setAttribute("aria-hidden", "true");

      head.appendChild(mark);
      head.appendChild(el("span", "suite-name", suite.name));
      head.appendChild(count);
      head.appendChild(arrow);

      var groups = el("ul", "suite-groups");
      groups.id = "suite-areas-" + index;

      /* A suite that ran on more than one browser says so in its own row. The
         same case on two browsers is two results and one case, so the chips
         count results and the areas below count them once per browser too. */
      /* The browsers sit outside the collapsible list, always visible. They are
         the filter for the runner, and a filter you have to expand a panel to
         discover is not one: this was hidden inside the areas and nobody found
         it, which is a fair description of a defect. */
      var browsers = null;
      if (suite.engines.length) {
        browsers = el("div", "suite-browsers");
        browsers.appendChild(el("span", "sb-label", "Ran on"));
        /* the chips get a column of their own so that a second one wrapping
           lands under the first rather than under the label */
        var chipRow = el("div", "sb-chips");
        browsers.appendChild(chipRow);
        suite.engines.forEach(function (engine) {
          var chip = el("button", engine.passed === engine.total ? "cb-engines-chip" : "cb-engines-chip is-off");
          chip.type = "button";
          chip.setAttribute("aria-pressed", "false");
          /* The number counts results that passed, and without the word it was
             read as results that ran: 0/20 next to 20/20 said Chromium never
             started, when in fact it started twenty times and held none. Both
             engines are under "Ran on", so both ran; what differs is how they
             came out. */
          var ran = el("span", "cb-ran", CHECK);
          ran.setAttribute("aria-hidden", "true");
          chip.appendChild(ran);
          chip.appendChild(el("span", "cb-engine", engine.name));
          chip.appendChild(el("span", "cb-n", engine.passed + "/" + engine.total));
          chip.appendChild(el("span", "cb-unit", "passed"));
          chip.dataset.title =
            engine.name + ": " + engine.passed + " of " + plural(engine.total, "result") +
            " passed. Press to replay " + suite.name + " on this browser alone.";
          chip.title = chip.dataset.title;
          chip.setAttribute(
            "aria-label",
            suite.name + " on " + engine.name + ", " + engine.passed + " of " +
              plural(engine.total, "result") + " passed"
          );
          chip.addEventListener("click", function () { toggleFilter(suite, engine); });
          chip.dataset.engine = engine.name;
          chip.dataset.suite = suite.name;
          chipRow.appendChild(chip);
        });
      }
      var widest = suite.areas.reduce(function (most, area) { return Math.max(most, area.sum); }, 1);
      suite.areas.forEach(function (area) {
        var row = el("li");
        row.appendChild(el("b", null, area.name));
        /* the bar is the share of the suite's time this area takes, which is
           something a test plan cannot tell you and a run can */
        var track = el("span", "area-bar");
        var span = el("span");
        span.style.width = Math.max(4, (area.sum / widest) * 100) + "%";
        /* the one bar on the page whose meaning is written nowhere beside it:
           the row says how many tests, the bar says how much of the clock */
        track.title =
          area.name + ": " + secs(area.sum) + " of test time, " +
          Math.round((area.sum / (suite.sum || 1)) * 100) + " per cent of this suite";
        track.appendChild(span);
        row.appendChild(track);
        row.appendChild(el("span", "n", plural(area.count, "test")));
        groups.appendChild(row);
      });
      head.setAttribute("aria-controls", groups.id);

      head.addEventListener("click", function () {
        var open = box.classList.toggle("is-open");
        head.setAttribute("aria-expanded", open ? "true" : "false");
      });

      box.appendChild(head);
      if (browsers) { box.appendChild(browsers); }
      box.appendChild(groups);
      suiteList.appendChild(box);

      suite.node = box;
      suite.countNode = count;
    });
  }

  /* One suite on one browser, or the whole run. The filter used to be an engine
     name and nothing else, which made it lie in both directions: choosing
     Chromium under the functional suite also replayed the visual suite, because
     the visual cases record Chromium too, and the visual suite could not be
     replayed on its own at all because it had no chip to press.
     A filter is a suite and an engine together, and it now scopes the embedded
     report as well: replaying one branch and then opening the report at the top
     of everything is half an answer. It does not touch the panels above, which
     describe the published run rather than the selection. */
  var filter = null;

  function testsOf(suite) {
    if (!filter) { return suite.tests; }
    if (filter.suite !== suite.name) { return []; }
    return suite.tests.filter(function (test) {
      return (test.parameters || []).indexOf(filter.engine) !== -1;
    });
  }

  /* The address the report should open on: the filtered branch when there is
     one, the whole run otherwise. A report without the branch addresses falls
     back to the top rather than to a link that goes nowhere. */
  function reportUrl() {
    return REPORT + (filter && filter.uid ? "#suites/" + filter.uid : "#");
  }

  /* "Functional E2E on WebKit" where the suite forked, "Visual Regression"
     where it did not: naming an engine the suite only ever ran on adds a word
     and no information. */
  function filterLabel() {
    if (!filter) { return ""; }
    return filter.suite + (filter.multi ? " on " + filter.display : "");
  }

  /* The console bar used to say Chromium whatever was selected, which is the
     kind of small lie that makes a reader doubt the rest of the page. It names
     what the runner is about to replay: one browser when one is chosen, all of
     them otherwise. */
  function describeBrowsers() {
    if (!consoleBrowser) { return; }
    var engines = fromEngineBranches().map(function (row) { return row.name; });
    var who = filter
      ? filter.display
      : engines.length ? engines.join(" and ") : value(report.environment, "Browser");
    /* The API suite has no browser, so it renders at no resolution either.
       The environment's one recorded viewport describes the UI suites; naming
       it beside REST would claim an API request rendered on screen. */
    var hasViewport = !filter || filter.suite !== "API";
    var viewport = hasViewport ? value(report.environment, "Viewport") : "";
    consoleBrowser.textContent = [who, viewport].filter(Boolean).join(" · ");
  }

  function chips() {
    return [].slice.call(document.querySelectorAll(".cb-engines-chip"));
  }

  /* The chip standing for one browser of one suite, or null when the suite has
     no chips to speak of. */
  function chipFor(suiteName, engineName) {
    return chips().filter(function (chip) {
      return chip.dataset.suite === suiteName && chip.dataset.engine === engineName;
    })[0] || null;
  }

  /* A suite is replayed one browser at a time, the way Playwright runs it:
     every functional case on Chromium, then every case again on WebKit. The
     legs are what the console and the chips follow, so one chip is lit at a
     time rather than the whole row at once.
     A test lands in the first leg whose engine it records; anything the engine
     names do not account for plays last in a leg with no chip, so a run never
     silently drops a case it cannot place. */
  function legsOf(suite, tests) {
    var placed = [];
    var legs = suite.engines.map(function (engine) {
      var own = tests.filter(function (test) {
        if (placed.indexOf(test) !== -1) { return false; }
        return (test.parameters || []).indexOf(engine.name) !== -1;
      });
      own.forEach(function (test) { placed.push(test); });
      return { display: engineName(engine.name), chip: chipFor(suite.name, engine.name), tests: own };
    });
    var rest = tests.filter(function (test) { return placed.indexOf(test) === -1; });
    if (rest.length) { legs.push({ display: "", chip: null, tests: rest }); }
    return legs.filter(function (leg) { return leg.tests.length; });
  }

  function toggleFilter(suite, engine) {
    if (running) { return; }
    var same = filter && filter.suite === suite.name && filter.engine === engine.name;
    filter = same
      ? null
      : {
        suite: suite.name,
        engine: engine.name,
        display: engineName(engine.name),
        uid: engine.uid,
        /* whether naming the engine adds anything, or only length */
        multi: suite.engines.length > 1
      };
    describeBrowsers();

    chips().forEach(function (chip) {
      var on = !!filter && chip.dataset.suite === filter.suite && chip.dataset.engine === filter.engine;
      chip.classList.toggle("is-on", on);
      chip.setAttribute("aria-pressed", on ? "true" : "false");
    });

    runLabel.textContent = filter ? "Run " + filterLabel() : "Run the QA suites";
    if (hint) {
      hint.textContent = filter
        ? "Replays " + filterLabel() + " alone, then opens the report on that branch. Press the chip again for the whole run."
        : "Replays the last run recorded in the Allure report, then opens that report below.";
    }
    /* the embed follows the selection, and a report already on screen is moved
       rather than left showing the branch that was chosen before */
    pointReport();
  }

  /* The width at which the embedded report stops being worth embedding. It is
     the stylesheet's phone breakpoint, and the stylesheet hides the frame at
     the same width; this is what keeps the page from fetching a whole report
     it is not going to show. */
  function tooNarrowToEmbed() {
    return window.matchMedia("(max-width: 640px)").matches;
  }

  /* Both the frame and the link beside it, so opening the report in a tab lands
     where the embedded one is. */
  function pointReport() {
    var url = reportUrl();
    if (frame) {
      frame.setAttribute("data-src", url);
      if (frame.getAttribute("src")) { frame.setAttribute("src", url); }
    }
    if (reportLink) { reportLink.setAttribute("href", url); }
  }

  /* ---------- the console ---------- */

  function write(value, tone) {
    log.appendChild(el("span", tone || null, value + "\n"));
    log.scrollTop = log.scrollHeight;
  }

  function wait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, reduce ? 0 : ms); });
  }

  var PROJECT = { "Functional E2E": "e2e-playwright", "Visual Regression": "visual-regression" };

  function replay() {
    if (running || !suites.length) { return; }
    running = true;
    runButton.disabled = true;
    runLabel.textContent = "Running";
    log.innerHTML = "";
    /* the ticks belong to the replay that is starting, not the one before it */
    chips().forEach(function (chip) {
      chip.classList.remove("is-ran");
      chip.classList.remove("is-playing");
      if (chip.dataset.title) { chip.title = chip.dataset.title; }
    });

    /* a filtered replay plays a subset, and a suite that has nothing left in it
       is skipped rather than announced and then left empty */
    var playing = suites
      .map(function (suite) { return { suite: suite, tests: testsOf(suite) }; })
      .filter(function (row) { return row.tests.length; });
    var total = playing.reduce(function (sum, row) { return sum + row.tests.length; }, 0);
    var done = 0;
    var passed = 0;
    /* counted by the status Allure recorded, not lumped together: failed and
       broken mean different things and a QA reader knows the difference */
    var failures = {};
    var chain = Promise.resolve();

    playing.forEach(function (row) {
      var suite = row.suite;
      var legs = legsOf(suite, row.tests);
      /* the count on the suite's own row keeps climbing across the legs, so it
         reads as one suite running and not as two short ones */
      var inSuite = 0;

      chain = chain.then(function () {
        suite.node.classList.add("is-running");
        write("> yarn playwright test --project=" + (PROJECT[suite.name] || suite.name), "head");
        write(
          "Running " + plural(row.tests.length, "test") +
            (filter ? " on " + filter.display : " on every browser this suite covers"),
          "muted"
        );
        return wait(420);
      });

      legs.forEach(function (leg, legIndex) {
        chain = chain.then(function () {
          if (leg.chip) { leg.chip.classList.add("is-playing"); }
          /* only worth announcing when the suite forked: on a single browser
             the line above has already said it */
          if (leg.display && legs.length > 1) {
            write("  " + leg.display + ": " + plural(leg.tests.length, "test"), "muted");
          }
          return wait(leg.display && legs.length > 1 ? 260 : 0);
        });

        leg.tests.forEach(function (test) {
          chain = chain.then(function () {
            var ok = test.status === "passed";
            if (ok) { passed += 1; } else { failures[test.status] = (failures[test.status] || 0) + 1; }
            done += 1;
            inSuite += 1;
            write(
              "  " + (ok ? CHECK : CROSS) + "  " + test.name + "  (" + secs(duration(test)) + ")" +
                (ok ? "" : "  " + test.status),
              ok ? "ok" : "warn"
            );
            suite.countNode.textContent = inSuite + " / " + row.tests.length;
            if (progress) { progress.style.width = (done / total) * 100 + "%"; }
            if (counter) { counter.textContent = done + " / " + total + " tests"; }
            return wait(70);
          });
        });

        chain = chain.then(function () {
          /* the browser that has just finished keeps its tick from here on
             rather than waiting for the whole run to end */
          if (leg.chip) {
            leg.chip.classList.remove("is-playing");
            leg.chip.classList.add("is-ran");
            leg.chip.title = "Replayed in this run. " + leg.chip.dataset.title;
          }
          /* a beat between one browser and the next, and none after the last,
             where the suite's own pause follows anyway */
          return wait(legIndex === legs.length - 1 ? 0 : 180);
        });
      });

      chain = chain.then(function () {
        suite.node.classList.remove("is-running");
        suite.countNode.textContent = plural(suite.total, "test");
        write("");
        return wait(180);
      });
    });

    return chain.then(function () {
      var time = report.summary.time || {};
      /* a fixed order, so the summary line reads the same way every run rather
         than in whatever order the failures happened to come back */
      var parts = [plural(passed, "test") + " passed"];
      ["failed", "broken", "skipped", "unknown"].forEach(function (status) {
        if (failures[status]) { parts.push(failures[status] + " " + status); }
      });
      Object.keys(failures).forEach(function (status) {
        if (["failed", "broken", "skipped", "unknown"].indexOf(status) === -1) {
          parts.push(failures[status] + " " + status);
        }
      });
      write(parts.join(", ") + "  (" + wall(time.duration || 0) + " wall time)", "head");
      write("Report published to ella79.github.io/agentic-playwright-suite", "muted");
      /* the console scrolls away, so the browsers that were replayed keep a
         tick: which engine the run covered is still on screen afterwards */
      chips().forEach(function (chip) {
        if (!filter || (chip.dataset.suite === filter.suite && chip.dataset.engine === filter.engine)) {
          chip.classList.add("is-ran");
          chip.title = "Replayed in this run. " + chip.dataset.title;
        }
      });
      runButton.disabled = false;
      runLabel.textContent = "Run again";
      running = false;
      showResults();
    });
  }

  /* ---------- the dashboard ---------- */

  function ring() {
    var stat = report.summary.statistic || {};
    var rate = stat.total ? stat.passed / stat.total : 0;
    var radius = 52;
    var circumference = 2 * Math.PI * radius;

    var chart = svg("svg", { viewBox: "0 0 120 120", "class": "ring", role: "img" });
    /* Hovering the ring used to repeat the number printed inside it, which is
       the one thing a reader already had. What it could not see is which suite
       and which browser the missing percent came from, so that is what the
       tooltip carries now. */
    var caption = svg("title", {});
    caption.textContent = [
      Math.round(rate * 100) + " per cent of " + plural(stat.total || 0, "result") + " passed"
    ]
      .concat(breakdown())
      .join("\n");
    chart.appendChild(caption);
    chart.appendChild(svg("circle", { "class": "ring-track", cx: 60, cy: 60, r: radius }));

    var arc = svg("circle", {
      /* a run that did not come back clean must not be drawn in the colour that
         means "clean". The number is the report's; so is the colour. */
      "class": rate < 1 ? "ring-fill is-off" : "ring-fill",
      cx: 60,
      cy: 60,
      r: radius,
      "stroke-dasharray": circumference,
      "stroke-dashoffset": circumference,
      transform: "rotate(-90 60 60)"
    });
    chart.appendChild(arc);

    var big = svg("text", { "class": "ring-v", x: 60, y: 58 });
    big.textContent = Math.round(rate * 100) + "%";
    var small = svg("text", { "class": "ring-l", x: 60, y: 78 });
    small.textContent = plural(stat.total || 0, "test");
    chart.appendChild(big);
    chart.appendChild(small);

    var wrap = document.getElementById("ringWrap");
    if (wrap) { fill(wrap, [chart]); }

    /* set after the circle is in the document, so the offset animates from
       empty rather than appearing already full */
    window.setTimeout(function () {
      arc.setAttribute("stroke-dashoffset", String(circumference * (1 - rate)));
    }, 80);

    var legend = document.getElementById("ringLegend");
    if (!legend) { return; }
    /* Failed and broken had the same amber dot, which put two different
       findings behind one colour in the only place the page explains them.
       A failed test is the application; a broken one is the suite or the box it
       ran in, and the legend has to be able to say so. */
    var rows = [
      { key: "passed", label: "Passed", tone: "is-pass" },
      { key: "failed", label: "Failed", tone: "is-fail" },
      { key: "broken", label: "Broken", tone: "is-broken" },
      { key: "skipped", label: "Skipped", tone: "is-skip" }
    ];
    fill(
      legend,
      rows.map(function (row) {
        var item = el("li", row.tone);
        item.appendChild(el("span", "dot"));
        item.appendChild(el("span", "label", row.label));
        item.appendChild(el("span", "n", String(stat[row.key] || 0)));
        return item;
      })
    );
  }

  /* An engine name arrives as the branch it labels, "Chromium" or "WebKit". A
     project that is the same engine at a different viewport says so in the same
     string, "WebKit on iPhone 15", and counting that as a second browser would
     overstate the coverage: it is one engine, two device profiles. The per
     project split belongs in the report, the trend and the health page, all of
     which are linked from this page. */
  function engineName(name) {
    return String(name || "").split(/\s+on\s+/i)[0].trim();
  }

  function fromEngineBranches() {
    var rows = [];
    suites.forEach(function (suite) {
      suite.engines.forEach(function (engine) {
        rows.push({ name: engineName(engine.name), total: engine.total, passed: engine.passed });
      });
    });
    /* two projects on one engine collapse into that engine, so a device profile
       is not counted as a second browser */
    var merged = {};
    var order = [];
    rows.forEach(function (row) {
      if (!merged[row.name]) {
        merged[row.name] = { name: row.name, total: 0, passed: 0 };
        order.push(row.name);
      }
      merged[row.name].total += row.total;
      merged[row.name].passed += row.passed;
    });
    return order.map(function (name) { return merged[name]; });
  }

  function distinctNames(tests) {
    var seen = {};
    tests.forEach(function (test) { seen[test.name] = true; });
    return Object.keys(seen).length;
  }

  /* A published run can legitimately carry failures. That is a result, not an
     error state of this page, and when it happens the trace is the artefact
     worth reaching for, not the dashboard. */
  function notClean() {
    var box = document.getElementById("notClean");
    var head = document.getElementById("ncHead");
    if (!box || !head) { return; }

    var stat = report.summary.statistic || {};
    var off = (stat.failed || 0) + (stat.broken || 0);
    if (!off) {
      box.hidden = true;
      return;
    }

    var parts = [];
    if (stat.failed) { parts.push(plural(stat.failed, "test") + " failed"); }
    if (stat.broken) { parts.push(stat.broken + " broke"); }
    head.textContent = "This run did not come back clean: " + parts.join(" and ") + " of " + stat.total + ".";
    box.hidden = false;
  }

  function suiteBars() {
    var host = document.getElementById("resultCards");
    if (!host) { return; }
    fill(
      host,
      suites.map(function (suite) {
        var card = el("div", "result-card");
        card.appendChild(el("h4", null, suite.name));
        card.appendChild(el("p", "meta", suite.passed + " of " + suite.total + " passed"));

        /* One segment per status the run recorded, in the colours the legend
           beside it names. The bar used to stop at the pass rate and leave the
           rest as track, and the track is grey, so a suite with twenty failures
           was drawing them in the colour this page uses for skipped. */
        var counts = suite.counts || {};
        var bar = el("div", "bar");
        /* Hovering a segment says which suite and which browser it came from,
           not just how many. The bar knew it was Functional E2E and the chips
           knew it was Chromium, and nothing on the card put the two together. */
        var perEngine = suite.engines.length > 1
          ? suite.engines.map(function (engine) {
            return engineName(engine.name) + ": " + describe(engine.counts);
          })
          : [];
        var segments = [];
        STATUSES.forEach(function (status) {
          var n = counts[status] || 0;
          if (!n) { return; }
          var span = el("span", "seg-" + status);
          span.title = [suite.name + ": " + n + " " + status + " of " + suite.total]
            .concat(perEngine)
            .join("\n");
          bar.appendChild(span);
          segments.push({ node: span, share: suite.total ? (n / suite.total) * 100 : 0 });
        });
        /* the empty case has no segment to hover, so the track carries it */
        bar.title = suite.name + ": " + describe(counts);
        card.appendChild(bar);

        /* the segments are named rather than left to the colour alone, so the
           card still reads without the legend and without colour at all */
        var key = el("ul", "bar-key");
        STATUSES.forEach(function (status) {
          var n = counts[status] || 0;
          if (!n) { return; }
          var item = el("li");
          item.appendChild(el("span", "swatch seg-" + status));
          item.appendChild(el("span", null, n + " " + status));
          key.appendChild(item);
        });
        if (key.childNodes.length > 1) { card.appendChild(key); }
        /* naming the browsers here matters: forty results out of twenty cases
           reads as twice the coverage unless the card says where the doubling
           came from */
        var where = suite.engines.length
          ? " on " + suite.engines.map(function (engine) { return engineName(engine.name); }).join(" and ")
          : "";
        card.appendChild(
          el(
            "p",
            "meta",
            secs(suite.sum) + " of test time across " + plural(suite.areas.length, "area") + where
          )
        );

        window.setTimeout(function () {
          segments.forEach(function (segment) { segment.node.style.width = segment.share + "%"; });
        }, 80);
        return card;
      })
    );
  }

  function environment() {
    var host = document.getElementById("envList");
    if (!host) { return; }
    var env = report.environment || [];
    var runner = value(env, "OS") + (value(env, "Node") ? ", node " + value(env, "Node") : "");
    /* The browser field is written by hand into the report's environment, and
       it said Chromium on a run that also covered WebKit. The engines derived
       from the results are the run itself rather than a note about it, so they
       win when there are any. */
    var engines = fromEngineBranches().map(function (row) { return row.name; });
    var rows = [
      ["Target", value(env, "Base URL")],
      ["Browser", engines.length ? engines.join(" and ") : value(env, "Browser")],
      ["Viewport", value(env, "Viewport")],
      ["Runner", runner],
      ["Pipeline", value(env, "CI")]
    ].filter(function (row) { return row[1]; });

    var card = document.getElementById("envCard");
    if (!rows.length) {
      if (card) { card.hidden = true; }
      return;
    }
    if (card) { card.hidden = false; }
    host.innerHTML = "";
    rows.forEach(function (row) {
      host.appendChild(el("dt", null, row[0]));
      var value_ = el("dd", null);
      /* Target names the application under test, an address worth opening
         rather than only reading, so it is the one row rendered as a link. */
      if (row[0] === "Target") {
        var link = document.createElement("a");
        link.href = row[1];
        link.textContent = row[1];
        link.target = "_blank";
        link.rel = "noopener";
        value_.appendChild(link);
      } else {
        value_.textContent = row[1];
      }
      host.appendChild(value_);
    });
  }

  function trend() {
    var host = document.getElementById("trend");
    if (!host) { return; }
    var history = (report.history || []).slice().reverse();
    var durations = (report.durations || []).slice().reverse();
    var card = document.getElementById("trendCard");
    if (!history.length) {
      if (card) { card.hidden = true; }
      return;
    }
    if (card) { card.hidden = false; }

    /* the duration widget is a separate file, so it can be the one that is
       missing. The history alone still draws a chart, it just measures the
       runs by the tests they carried rather than by the time they took. */
    var byTime = durations.length === history.length;
    var longest = (byTime ? durations : history).reduce(function (most, row) {
      var data = row.data || {};
      return Math.max(most, byTime ? data.duration || 0 : data.total || 0);
    }, 1);

    fill(
      host,
      history.map(function (row, index) {
        var data = row.data || {};
        var clean = !data.failed && !data.broken;
        var ms = ((durations[index] || {}).data || {}).duration || 0;
        var column = el("div", "trend-col" + (clean ? "" : " is-fail"));
        var bar = el("span", "trend-bar");
        bar.style.height = Math.max(6, ((byTime ? ms : data.total || 0) / longest) * 100) + "%";
        bar.title =
          (row.buildName || "Run " + (row.buildOrder || index + 1)) + ": " +
          plural(data.passed || 0, "test") + " passed" +
          (data.failed ? ", " + data.failed + " failed" : "") +
          (ms ? ", " + wall(ms) : "");
        column.appendChild(bar);
        column.appendChild(el("span", "trend-l", row.buildOrder ? "#" + row.buildOrder : "–"));
        return column;
      })
    );

    var note = document.getElementById("trendNote");
    if (note) {
      note.textContent =
        (byTime ? "Wall time of the last " : "Tests carried by the last ") +
        plural(history.length, "published run") +
        ", newest on the right. A bar turns amber when that run had a failure.";
    }
  }

  function slowest() {
    var host = document.getElementById("slowList");
    if (!host) { return; }
    var all = [];
    suites.forEach(function (suite) {
      suite.tests.forEach(function (test) { all.push(test); });
    });
    all.sort(function (a, b) { return duration(b) - duration(a); });
    var top = all.slice(0, 5);
    if (!top.length) { return; }
    var longest = duration(top[0]) || 1;

    fill(
      host,
      top.map(function (test) {
        var item = el("li");
        item.appendChild(el("span", "slow-name", test.name));
        var bar = el("span", "slow-bar");
        var span = el("span");
        bar.appendChild(span);
        item.appendChild(bar);
        item.appendChild(el("span", "slow-v", secs(duration(test))));
        window.setTimeout(function () {
          span.style.width = (duration(test) / longest) * 100 + "%";
        }, 80);
        return item;
      })
    );
  }

  function showResults() {
    if (!results) { return; }
    if (!drawn) {
      notClean();
      ring();
      suiteBars();
      environment();
      trend();
      slowest();
      drawn = true;
    }
    /* the report is a full application of its own, so it is fetched when it is
       asked for rather than on every visit to this page */
    pointReport();
    /* Not on a phone. The report is a desktop application that ships no
       viewport meta, so it lays itself out at 980px, and its side nav alone
       is 184px. Of the ~350px an iframe has here the nav takes half, the
       cards it means to put beside the nav have nowhere to go, and what is
       embedded is a tall blank panel - in its own light theme, since it
       keeps that per origin, so a dark page gets a white rectangle set into
       it. The button above opens the same report in a tab, where the phone
       scales all 980px of it as one piece. */
    if (frame && !frame.getAttribute("src") && !tooNarrowToEmbed()) {
      frame.setAttribute("src", frame.getAttribute("data-src"));
    }
    results.classList.add("is-ready");
    if (hint) {
      hint.textContent = filter
        ? "That is " + filterLabel() + " out of the published run, and the report below opens on it."
        : "That is the published run. What it says is below, report included.";
    }
    /* no scroll from here. The replay is short enough that the run finishes
       while the visitor is still reading the console, and moving the page
       under them reads as the button having navigated somewhere instead of
       having started anything. The hint above says the results are below,
       which is the whole prompt they need. */
  }

  /* ---------- start ---------- */

  function unreachable(message) {
    log.innerHTML = "";
    write("> Could not read the published report from this page.", "warn");
    write(message, "muted");
    write("The report is at " + REPORT, "muted");
    runButton.disabled = false;
    runLabel.textContent = "Open the report";
    runButton.addEventListener("click", function () {
      window.open(REPORT, "_blank", "noopener");
    });
  }

  /* The run needs the summary and the suites. Everything else only adds a
     panel, so a widget that is missing costs that panel rather than the page. */
  function ask(path) {
    return fetch(REPORT + path).then(function (response) {
      if (!response.ok) { throw new Error(path + " answered " + response.status); }
      return response.json();
    });
  }

  function pause(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  /* opened on the runner rather than on the top of the page */
  function asked() {
    return window.location.hash === "#run";
  }

  /* the page is long and the runner sits below the fold. The browser's own jump
     to #run is not dependable here: the anchor is inside a grid the stylesheet
     is still laying out when the fragment is read, and on a smooth-scrolling
     document it can end up not moving at all. So the page puts the runner in
     view itself. */
  function showRunner() {
    var box = document.getElementById("run");
    if (!box) { return; }
    var go = function (behavior) {
      box.scrollIntoView({ behavior: behavior, block: "start" });
    };
    /* arriving on the page: land on the runner outright, since there is no
       journey down the page to animate. A scroll asked for while the document
       is still loading is undone again as the last of the page lands, so it is
       asked for once more after the load, when the position sticks. */
    if (document.readyState !== "complete") {
      go("auto");
      window.addEventListener("load", function () { go("auto"); }, { once: true });
      return;
    }
    go(reduce ? "auto" : "smooth");
  }

  function json(path, fallback) {
    /* Publishing the report is not one atomic step: for a moment during a
       deploy a file can be gone, or half of the old report can be answering
       beside half of the new one. A single retry covers that window, and it is
       cheaper than showing a visitor an error for a run that is fine. */
    return ask(path)
      .catch(function () {
        return pause(1500).then(function () { return ask(path); });
      })
      .catch(function (error) {
        if (fallback === undefined) { throw error; }
        return fallback;
      });
  }

  if (!window.fetch) {
    unreachable("This browser does not support fetch, which is how the report is read.");
    return;
  }

  /* "Run the QA suites" on the home page links to #run here. The label says
     run, so arriving this way runs: the visitor lands on the runner and the
     replay starts itself. Before this, the same button had to be pressed
     twice under the same name, once on the home page to travel here and once
     again below to start anything, and the first press read as the page
     having reloaded rather than having done what it said.
     Opening the page without #run leaves the run where it belongs, with the
     visitor: nothing moves until they press the button. */
  if (asked()) { showRunner(); }
  window.addEventListener("hashchange", function () {
    if (!asked()) { return; }
    showRunner();
    /* the report may not be in yet; the load below starts the run instead */
    if (ready) { replay(); }
  });

  Promise.all([
    json("widgets/summary.json"),
    json("data/suites.json"),
    json("widgets/executors.json", []),
    json("widgets/environment.json", []),
    json("widgets/history-trend.json", []),
    json("widgets/duration-trend.json", []),
    json("widgets/retry-trend.json", [])
  ])
    .then(function (payload) {
      report = {
        summary: payload[0] || {},
        executors: payload[2],
        environment: payload[3],
        history: payload[4],
        durations: payload[5],
        retries: payload[6]
      };
      suites = deriveEngines(readSuites(foldEngines(payload[1] || {})));
      if (!suites.length) { throw new Error("The report holds no suites."); }
      renderSuites();
      renderStats();
      renderProvenance();
      describeBrowsers();
      /* the button waits for the report rather than pretending to be ready:
         until the numbers are in there is nothing for it to replay */
      runButton.addEventListener("click", replay);
      runLabel.textContent = "Run the QA suites";
      runButton.disabled = false;
      ready = true;
      /* asked for a run on the way in: it starts here rather than at the
         fragment, because until this point there was no report to replay */
      if (asked()) { replay(); }
    })
    .catch(function (error) {
      unreachable(error && error.message ? error.message : "The request did not complete.");
    });
})();
