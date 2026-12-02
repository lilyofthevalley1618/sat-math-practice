/* Maple Math UI. Progress stays in localStorage key sat-math-practice-v1. */
(function () {
  "use strict";
  const $ = (sel, el) => (el || document).querySelector(sel);
  const STORAGE = "sat-math-practice-v1";
  const M = window.SATMath;
  const ES = window.ExamState;

  const LEVELS = [
    { id: 1, name: "Acorn", lo: 200, hi: 400, diffs: ["easy"] },
    { id: 2, name: "Kindling", lo: 400, hi: 500, diffs: ["easy"] },
    { id: 3, name: "Harvest", lo: 500, hi: 550, diffs: ["easy", "medium"] },
    { id: 4, name: "Amber", lo: 550, hi: 600, diffs: ["easy", "medium"] },
    { id: 5, name: "Russet", lo: 600, hi: 650, diffs: ["easy", "medium"] },
    { id: 6, name: "Maple", lo: 650, hi: 700, diffs: ["easy", "medium", "hard"] },
    { id: 7, name: "Cedar", lo: 700, hi: 750, diffs: ["medium", "hard"] },
    { id: 8, name: "Ember", lo: 750, hi: 800, diffs: ["medium", "hard"] }
  ];

  function problemTypes() {
    const list = [];
    let n = 1;
    M.TOPICS.forEach((t) => {
      ["easy", "medium", "hard"].forEach((d) => {
        list.push({ n: n++, topic: t, difficulty: d });
      });
    });
    return list;
  }

  function defaultState() {
    return { topics: {}, queue: [], exams: [], exam: null, selectedLevel: null, practiceTests: emptyPracticeTests(), similarStats: { attempted: 0, correct: 0 } };
  }
  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE) || "null");
      const s = migrateState(Object.assign(defaultState(), raw || {}));
      if (s.exam) s.exam = ES.migrate(s.exam, Date.now());
      return s;
    } catch (e) {
      return defaultState();
    }
  }
  function saveState() {
    localStorage.setItem(STORAGE, JSON.stringify(state));
  }
  let state = loadState();
  try { localStorage.setItem(STORAGE, JSON.stringify(state)); } catch (e) { /* ignore */ }
  let view = { name: "home" };
  let desmos = null;
  let timerId = null;
  let qmenuOpen = false;
  let applyingHash = false;
  let topicFilter = "all";

  function topicStats(id) {
    return state.topics[id] || { attempted: 0, correct: 0, byDiff: {} };
  }
  function accuracy(id) {
    const t = topicStats(id);
    return t.attempted ? t.correct / t.attempted : null;
  }
  function record(topic, difficulty, correct, fromQueue) {
    const t = state.topics[topic] || (state.topics[topic] = { attempted: 0, correct: 0, byDiff: {} });
    t.attempted = (t.attempted || 0) + 1;
    if (correct) t.correct = (t.correct || 0) + 1;
    if (!t.byDiff) t.byDiff = {};
    const d = t.byDiff[difficulty] || (t.byDiff[difficulty] = { attempted: 0, correct: 0 });
    d.attempted++;
    if (correct) d.correct++;
    if (!correct) {
      state.queue.push({ topic: topic, difficulty: difficulty, at: Date.now() });
      if (state.queue.length > 24) state.queue.shift();
    } else if (fromQueue) {
      const i = state.queue.findIndex((q) => q.topic === topic);
      if (i >= 0) state.queue.splice(i, 1);
    }
    saveState();
  }
  function weakTopics() {
    return M.TOPICS
      .map((t) => ({ t: t, acc: accuracy(t.id), att: topicStats(t.id).attempted }))
      .filter((x) => x.att >= 3 && x.acc < 0.7)
      .sort((a, b) => a.acc - b.acc);
  }
  function overall() {
    let a = 0, c = 0;
    Object.keys(state.topics).forEach((id) => {
      a += state.topics[id].attempted;
      c += state.topics[id].correct;
    });
    return { attempted: a, correct: c, acc: a ? c / a : null };
  }
  function typeset(el) {
    if (!el || !window.renderMathInElement) return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true }
        ],
        throwOnError: false
      });
    } catch (e) { /* ignore */ }
  }
  function pct(n) { return Math.round(n * 100) + "%"; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }
  function levelById(id) {
    return LEVELS.find((l) => l.id === id) || null;
  }
  function recommendedDiffs() {
    const lv = levelById(state.selectedLevel);
    return lv ? lv.diffs : null;
  }
  function isSolved(topicId, diff) {
    const t = state.topics[topicId];
    return !!(t && t.byDiff && t.byDiff[diff] && t.byDiff[diff].correct > 0);
  }

  function setExamMode(on) {
    document.body.classList.toggle("exam-mode", !!on);
    const header = $("#site-header");
    if (header) header.classList.toggle("hidden", !!on);
    const chrome = $("#exam-chrome");
    if (chrome && !on) { chrome.hidden = true; chrome.innerHTML = ""; }
  }

  function setCalc(open) {
    const panel = $("#desmos-panel");
    const shell = $("#shell");
    if (open) {
      panel.hidden = false;
      shell.classList.add("with-calc");
      document.body.classList.add("with-calc");
      ensureDesmos();
      setTimeout(() => { ensureDesmos(); }, 400);
    } else {
      panel.hidden = true;
      shell.classList.remove("with-calc");
      document.body.classList.remove("with-calc");
    }
  }

  function ensureDesmos() {
    if (desmos) {
      try { desmos.resize(); } catch (e) {}
      return true;
    }
    if (!window.Desmos) return false;
    const panel = $("#desmos-panel");
    const el = $("#desmos-calc");
    if (!el || !panel || panel.hidden) return true; // API ready; init when the panel opens
    desmos = window.Desmos.GraphingCalculator(el, {
      keypad: true,
      expressions: true,
      settingsMenu: true,
      zoomButtons: true,
      expressionsTopbar: true
    });
    return true;
  }

  (function pollDesmos() {
    if (window.Desmos) {
      const panel = $("#desmos-panel");
      if (panel && !panel.hidden) ensureDesmos();
      return;
    }
    setTimeout(pollDesmos, 300);
  })();

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }
  function tickClock() {
    const el = $("#clock");
    if (!state.exam || !el) return;
    const left = ES.remainingMs(state.exam, Date.now());
    el.textContent = ES.formatTime(left);
    el.classList.toggle("warn", left < 5 * 60 * 1000 && left >= 60 * 1000);
    el.classList.toggle("urgent", left < 60 * 1000);
    if (left <= 0 && !state.exam.paused) {
      if (state.exam.testId) submitPracticeModule(true);
      else submitExam(true);
    }
  }
  function startTimer() {
    stopTimer();
    if (state.exam && !state.exam.paused && !state.exam.lastTick) state.exam.lastTick = Date.now();
    tickClock();
    timerId = setInterval(tickClock, 250);
  }

  function hashFor(v) {
    if (!v || v.name === "home") return "#/";
    if (v.name === "lessons") return "#/lessons";
    if (v.name === "bank") return "#/bank";
    if (v.name === "exams") return "#/exams";
    if (v.name === "results") return "#/exams/" + (v.testId || 1) + "/results";
    if (v.name === "review") return "#/exams/" + (v.testId || 1) + "/review/" + (v.qIndex || 1);
    if (v.name === "module-break") return "#/exam";
    if (v.name === "similar") return "#/similar";
    if (v.name === "course") return "#/course";
    if (v.name === "topic") return "#/lesson/" + encodeURIComponent(v.topic);
    if (v.name === "drill") return "#/practice";
    if (v.name === "exam") return "#/exam";
    if (v.name === "exam-review") return "#/exam-review";
    return "#/";
  }
  function setHash(h) {
    if ((location.hash || "#") === h || location.hash === h.replace(/^#/, "#")) {
      if (location.hash === "" && h === "#/") return;
    }
    if ((location.hash || "#/") === h) return;
    applyingHash = true;
    location.hash = h;
    setTimeout(() => { applyingHash = false; }, 0);
  }
  function parseHash() {
    const h = (location.hash || "#/").replace(/^#/, "");
    const parts = h.split("/").filter(Boolean);
    if (!parts.length) return { name: "home" };
    const p = parts[0];
    if (p === "lessons") return { name: "lessons" };
    if (p === "bank") return { name: "bank" };
    if (p === "exams") {
      if (parts[2] === "results") return { name: "results", testId: Number(parts[1]) || 1, showAll: view.showAll, recoProblems: view.recoProblems, recoTopics: view.recoTopics };
      if (parts[2] === "review") return { name: "review", testId: Number(parts[1]) || 1, qIndex: Number(parts[3]) || 1, showSolution: view.name === "review" && view.showSolution };
      return { name: "exams" };
    }
    if (p === "similar") {
      if (view.name === "similar") return view;
      return { name: "exams" };
    }
    if (p === "course") return { name: "course" };
    if (p === "lesson" && parts[1] && M.TOPICS.some((t) => t.id === parts[1])) {
      return { name: "topic", topic: parts[1] };
    }
    if (p === "practice") {
      if (view.name === "drill") return view;
      return { name: "bank" };
    }
    if (p === "exam") {
      if (state.exam) return { name: "exam" };
      if (view.name === "module-break") return view;
      const mid = Object.keys(state.practiceTests || {}).find((id) => {
        const pt = state.practiceTests[id];
        return pt && pt.session && pt.session.module1Done && !pt.session.module2Started;
      });
      if (mid) return { name: "module-break", testId: Number(mid) };
      return { name: "exams" };
    }
    if (p === "exam-review") {
      if (view.name === "exam-review") return view;
      return { name: "exams" };
    }
    return { name: "home" };
  }
  function go(next, opts) {
    const options = opts || {};
    if (view.name === "exam" && next.name !== "exam" && next.name !== "exam-review" && state.exam) {
      saveAndExit();
    }
    if (next.name !== "drill") {
      /* leave in-progress drill question behind when navigating away */
    }
    view = next;
    if (!options.skipHash) setHash(hashFor(view));
    render();
  }

  function updateNav() {
    const name = view.name;
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const n = a.getAttribute("data-nav");
      const on =
        (n === "lessons" && (name === "lessons" || name === "topic")) ||
        (n === "bank" && (name === "bank" || name === "drill")) ||
        (n === "exams" && (name === "exams" || name === "exam" || name === "exam-review" || name === "results" || name === "review" || name === "module-break" || name === "similar")) ||
        (n === "course" && name === "course");
      a.classList.toggle("active", on);
    });
    const cta = $("#nav-cta");
    if (cta) {
      if (state.exam) {
        cta.textContent = "Resume exam";
        cta.classList.add("resume");
      } else {
        cta.textContent = "Practice exam";
        cta.classList.remove("resume");
      }
    }
  }

  function render() {
    try { renderInner(); } catch (e) {
      if (window.console) console.error(e);
      if (view.name !== "exams") { view = { name: "exams" }; try { setHash("#/exams"); renderInner(); } catch (e2) { /* ignore */ } }
    }
  }
  function renderInner() {
    const app = $("#app");
    const examing = view.name === "exam";
    setExamMode(examing);
    if (!examing) qmenuOpen = false;
    if (view.name === "home") { setCalc(false); stopTimer(); app.innerHTML = homeHTML(); }
    else if (view.name === "lessons") { setCalc(false); stopTimer(); app.innerHTML = lessonsHTML(); }
    else if (view.name === "bank") { setCalc(false); stopTimer(); app.innerHTML = bankHTML(); }
    else if (view.name === "exams") { setCalc(false); stopTimer(); app.innerHTML = examsHTML(); }
    else if (view.name === "results") { setCalc(false); stopTimer(); app.innerHTML = resultsHTML(); }
    else if (view.name === "review") { setCalc(false); stopTimer(); app.innerHTML = examReviewItemHTML(); }
    else if (view.name === "module-break") { setCalc(false); stopTimer(); app.innerHTML = moduleBreakHTML(); }
    else if (view.name === "similar") { setCalc(false); stopTimer(); app.innerHTML = similarHTML(); }
    else if (view.name === "course") { setCalc(false); stopTimer(); app.innerHTML = courseHTML(); }
    else if (view.name === "topic") { setCalc(false); stopTimer(); app.innerHTML = topicHTML(); }
    else if (view.name === "drill") { setCalc(true); stopTimer(); app.innerHTML = drillHTML(); }
    else if (view.name === "exam") { setCalc(true); app.innerHTML = examHTML(); }
    else if (view.name === "exam-review") { setCalc(false); stopTimer(); app.innerHTML = examReviewHTML(); }
    else { setCalc(false); app.innerHTML = homeHTML(); }
    typeset(app);
    const chrome = $("#exam-chrome");
    if (examing && chrome) typeset(chrome);
    updateNav();
    bind();
    if (view.name === "exam" && state.exam && !state.exam.paused) startTimer();
  }

  function barsHTML() {
    return '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
  }

  function levelIcon(id) {
    const s = 'stroke="#1A1A1A" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
    const icons = {
      1: '<ellipse cx="12" cy="14" rx="6.2" ry="6.6" fill="#C48A4A" ' + s + '/><path d="M12 5.2v3.2M9.6 5.8c1.4 1.2 3.4 1.2 4.8 0" fill="none" ' + s + '/>',
      2: '<path d="M7 19.2h10M8.6 19.2c.4-5 1.6-9 3.4-11.4 1.8 2.4 3 6.4 3.4 11.4" fill="#E07A3D" ' + s + '/><path d="M12 8.4c.8-2.4 2.6-3.6 4-3.6" fill="none" ' + s + '/>',
      3: '<path d="M12 20.5V9.5M12 11.5c-3.2 0-5.4 2.2-5.4 4.4M12 11.5c3.2 0 5.4 2.2 5.4 4.4" fill="none" ' + s + '/><circle cx="12" cy="7.2" r="2.4" fill="#C44B24" ' + s + '/>',
      4: '<path d="M12 4.2c4.2 3.2 6.5 6.2 6.5 9.4a6.5 6.5 0 1 1-13 0C5.5 10.4 7.8 7.4 12 4.2z" fill="#E8B84A" ' + s + '/>',
      5: '<path d="M12 20.6s-6.4-4.4-6.4-9.4a6.4 6.4 0 1 1 12.8 0c0 5-6.4 9.4-6.4 9.4z" fill="#C44B24" ' + s + '/><path d="M12 8.2v5.2" fill="none" ' + s + '/>',
      6: '<path d="M12 3.8c.25 1.4 1.05 2.5 2.25 3.35.75-1.4 2.05-2.25 3.55-2.45-.2 1.6-1 2.9-2.15 3.75 1.5.35 2.7 1.1 3.55 2.25-1.5.4-2.9.2-4.05-.65.55 1.5.45 2.8-.1 4.15-1-.95-1.6-2.15-1.95-3.4-.15 1.4.15 2.7.85 4L12 21.2l-2-3.6c.7-1.3 1-2.6.85-4-.35 1.25-.95 2.45-1.95 3.4-.55-1.35-.65-2.65-.1-4.15-1.15.85-2.55 1.05-4.05.65.85-1.15 2.05-1.9 3.55-2.25-1.15-.85-1.95-2.15-2.15-3.75 1.5.2 2.8 1.05 3.55 2.45 1.2-.85 2-1.95 2.25-3.35z" fill="#C44B24" ' + s + '/>',
      7: '<path d="M12 21V12.5" fill="none" ' + s + '/><path d="M12 7.2L5.2 16.2h13.6z" fill="#6B8F4E" ' + s + '/><path d="M12 4.2L6.6 12h10.8z" fill="#8FAE68" ' + s + '/>',
      8: '<path d="M7.4 19.2c1.2-5.4 3.2-8.8 4.6-11.2 1.4 2.4 3.4 5.8 4.6 11.2H7.4z" fill="#C44B24" ' + s + '/><path d="M12 8.2c1.1-2.4 2.8-3.5 4.2-3.5" fill="none" ' + s + '/>'
    };
    return '<span class="level-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26">' + (icons[id] || "") + "</svg></span>";
  }

  function levelCardHTML() {
    let html = '<div class="level-card"><div class="level-head"><span>Choose your level</span><span>Score</span></div>';
    LEVELS.slice().reverse().forEach((lv) => {
      const sel = state.selectedLevel === lv.id ? " selected" : "";
      html += '<button type="button" class="level-row' + sel + '" data-level="' + lv.id + '">';
      html += levelIcon(lv.id);
      html += '<span class="level-meta"><small>Level ' + lv.id + "</small><strong>" + esc(lv.name) + "</strong></span>";
      html += '<span class="level-score">' + lv.lo + "–" + lv.hi + "</span></button>";
    });
    html += "</div>";
    return html;
  }

  function curriculumHTML() {
    let html = '<section class="curriculum">';
    html += '<div class="curr-left"><div class="curr-head">' + barsHTML() + '<div><span class="kicker-text">The Maple Path</span><h2>Curriculum</h2></div></div>';
    html += '<p class="curr-counts"><span class="n">8</span> levels, <span class="n">16</span> topics</p>';
    html += '<p class="curr-blurb">Every student can start in one of 8 score ranges. Each level walks you through the <strong>lessons, drills, and problems</strong> that fit, taking you up to the next level.</p>';
    html += '<a class="curr-link" href="#/course">Explore the Course →</a></div>';
    html += '<div class="curr-right">' + levelCardHTML() + "</div></section>";
    return html;
  }

  function homeHTML() {
    let html = '<div class="page">';
    html += '<section class="hero"><div class="hero-brand">';
    html += '<img src="favicon.svg" alt="" width="86" height="86">';
    html += '<div class="hero-word"><h1>Maple Math</h1><p class="byline">personal SAT Math practice</p></div></div>';
    html += '<p class="hero-tag">Original SAT Math problems, practiced at your pace.</p>';
    html += '<div class="hero-actions">';
    html += '<a class="btn" href="#/bank">Get started →</a>';
    html += '<a class="btn btn-accent" href="#/exams">Practice exam →</a>';
    html += "</div></section>";
    html += curriculumHTML();
    html += "</div>";
    return html;
  }

  function donutSVG(easyN, medN, hardN) {
    const total = easyN + medN + hardN || 1;
    const cx = 61, cy = 52, r = 38, sw = 11;
    const start = 135;
    const sweep = 270;
    const gap = 4;
    const segs = [
      { n: easyN, color: "#9ad4ae" },
      { n: medN, color: "#e8c56a" },
      { n: hardN, color: "#e8a0a0" }
    ];
    function polar(deg) {
      const a = (deg * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    function arc(a0, a1, color) {
      const [x0, y0] = polar(a0);
      const [x1, y1] = polar(a1);
      let d = a1 - a0;
      if (d < 0) d += 360;
      const large = d > 180 ? 1 : 0;
      return '<path d="M ' + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + r + " " + r + " 0 " + large + " 1 " + x1.toFixed(2) + " " + y1.toFixed(2) + '" fill="none" stroke="' + color + '" stroke-width="' + sw + '" stroke-linecap="butt"/>';
    }
    let html = '<svg viewBox="0 0 122 110" width="122" height="110" aria-hidden="true">';
    let a = start;
    segs.forEach((s) => {
      const span = (s.n / total) * sweep;
      const a0 = a + gap / 2;
      const a1 = a + span - gap / 2;
      if (a1 > a0) html += arc(a0, a1, s.color);
      a += span;
    });
    html += "</svg>";
    return html;
  }

  function bankCounts() {
    const types = problemTypes();
    const by = { easy: { n: 0, sol: 0 }, medium: { n: 0, sol: 0 }, hard: { n: 0, sol: 0 } };
    types.forEach((p) => {
      by[p.difficulty].n++;
      if (isSolved(p.topic.id, p.difficulty)) by[p.difficulty].sol++;
    });
    const solved = by.easy.sol + by.medium.sol + by.hard.sol;
    return { types: types, by: by, solved: solved, total: types.length };
  }

  function bankHTML() {
    const c = bankCounts();
    const rec = recommendedDiffs();
    let types = c.types;
    if (topicFilter && topicFilter !== "all") types = types.filter((p) => p.topic.id === topicFilter);
    let html = '<div class="page">';
    html += '<div class="bank-hero"><div class="bank-title">' + barsHTML();
    html += '<div class="bank-heading"><div class="eyebrow">The Maple</div><div class="huge">' + c.total + "</div></div></div>";
    html += '<p class="bank-sub">Every SAT Math problem here falls into one of these ' + c.total + " problem types. Good luck!</p></div>";
    html += '<div class="bank-layout"><aside class="bank-side">';
    html += '<div class="donut-wrap">' + donutSVG(c.by.easy.n, c.by.medium.n, c.by.hard.n);
    html += '<div class="donut-label"><div class="num">' + c.solved + "/" + c.total + '</div><span class="sol">SOLVED</span></div></div>';
    html += '<div class="diff-rows">';
    html += '<div class="diff-row easy"><span>Easy</span><span>' + c.by.easy.sol + "/" + c.by.easy.n + "</span></div>";
    html += '<div class="diff-row med"><span>Med</span><span>' + c.by.medium.sol + "/" + c.by.medium.n + "</span></div>";
    html += '<div class="diff-row hard"><span>Hard</span><span>' + c.by.hard.sol + "/" + c.by.hard.n + "</span></div>";
    html += "</div>";
    html += '<p class="side-hint">Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> to jump to a problem by number.</p>';
    html += '</aside><div class="bank-main">';
    html += '<div class="bank-toolbar"><h2>Problems</h2>';
    html += '<label class="sr-only" for="topic-select" style="position:absolute;left:-9999px">Topic</label>';
    html += '<select id="topic-select" class="topic-select">';
    html += '<option value="all"' + (topicFilter === "all" ? " selected" : "") + ">Topic</option>";
    M.TOPICS.forEach((t) => {
      html += '<option value="' + t.id + '"' + (topicFilter === t.id ? " selected" : "") + ">" + esc(t.name) + "</option>";
    });
    html += "</select></div>";
    const groups = [];
    if (topicFilter !== "all") {
      const t = M.TOPICS.find((x) => x.id === topicFilter);
      if (t) groups.push({ label: t.name, items: types });
    } else {
      M.DOMAINS.forEach((dom) => {
        const items = types.filter((p) => p.topic.domain === dom);
        if (items.length) groups.push({ label: dom, items: items });
      });
    }
    groups.forEach((g) => {
      html += '<div class="section-label">' + esc(g.label) + '</div><div class="tiles">';
      g.items.forEach((p) => {
        const dim = rec && rec.indexOf(p.difficulty) < 0 ? " dim" : "";
        const sol = isSolved(p.topic.id, p.difficulty);
        html += '<button type="button" class="tile ' + p.difficulty + dim + '" data-type-topic="' + p.topic.id + '" data-type-diff="' + p.difficulty + '" title="' + esc(p.topic.name) + " · " + p.difficulty + '">' + p.n;
        if (sol) html += '<span class="badge" title="Solved"></span>';
        html += "</button>";
      });
      html += "</div>";
    });
    html += "</div></div></div>";
    return html;
  }

  function lessonsHTML() {
    let html = '<div class="page page-narrow">';
    html += '<div class="curr-kicker" style="margin-bottom:8px">' + barsHTML() + '<span class="kicker-text">Lessons</span></div>';
    html += '<h1 class="page-title">Lessons</h1>';
    html += '<p class="page-lead">Short notes for each of the 16 topics, then drills at easy, medium, or hard.</p>';
    html += '<div class="lesson-list">';
    M.TOPICS.forEach((t) => {
      const st = topicStats(t.id);
      const acc = accuracy(t.id);
      html += '<a class="lesson-row" href="#/lesson/' + encodeURIComponent(t.id) + '">';
      html += "<div><strong>" + esc(t.name) + '</strong><div class="meta">' + esc(t.domain) + "</div></div>";
      html += '<span class="meta">' + (st.attempted ? pct(acc) + " · " + st.attempted + " tried" : "Not started") + "</span></a>";
    });
    html += "</div></div>";
    return html;
  }

  function courseHTML() {
    const weak = weakTopics();
    const o = overall();
    let html = '<div class="page">';
    html += curriculumHTML();
    html += '<div style="margin-top:40px;max-width:640px">';
    html += '<h2 style="font-size:22px;margin-bottom:8px">Your path</h2>';
    html += '<p class="page-lead" style="margin-bottom:12px">Pick a level that matches a score you are aiming for. Then use the Question Bank — easy tiles are mint, medium are gold, and hard are rose.</p>';
    if (o.attempted) {
      html += '<p class="small">So far you have tried <strong>' + o.attempted + "</strong> question" + (o.attempted === 1 ? "" : "s") + (o.acc != null ? " at " + pct(o.acc) + " accuracy" : "") + ".</p>";
    }
    if (weak.length) {
      html += '<div class="card" style="margin-top:16px"><h2 style="font-size:16px;margin-bottom:6px">Weak spots</h2><p class="muted small">Under 70% after at least 3 tries.</p><ul class="weak-list">';
      weak.forEach((w) => {
        html += "<li>" + esc(w.t.name) + " — " + pct(w.acc) + " (" + w.att + " questions)</li>";
      });
      html += "</ul></div>";
    }
    html += "</div></div>";
    return html;
  }


  function emptyPracticeTests() {
    const o = {};
    for (let i = 1; i <= 4; i++) o[String(i)] = { timeMult: 1, session: null, result: null };
    return o;
  }
  function validQuestion(q) {
    return !!(q && typeof q === "object" && q.stem && q.difficulty && (q.type === "mc" || q.type === "grid"));
  }
  function validResult(r) {
    if (!r || r.migrated) return false;
    const ok = (m) => m && Array.isArray(m.questions) && m.questions.length > 0 && m.questions.every(validQuestion) && Array.isArray(m.results) && m.results.length === m.questions.length;
    if (!ok(r.module1) || !ok(r.module2)) return false;
    if (typeof r.estimate !== "number" || !isFinite(r.estimate)) return false;
    // A result with no answered question anywhere is an empty attempt, not a real score.
    const answered = [r.module1, r.module2].some((m) => m.results.some((x) => x && x.user != null && String(x.user).trim() !== ""));
    return answered;
  }
  function migrateState(s) {
    if (!s.practiceTests || typeof s.practiceTests !== "object") s.practiceTests = emptyPracticeTests();
    for (let i = 1; i <= 4; i++) {
      const k = String(i);
      if (!s.practiceTests[k] || typeof s.practiceTests[k] !== "object") s.practiceTests[k] = { timeMult: 1, session: null, result: null };
      const pt = s.practiceTests[k];
      // Only a real, fully completed two-module attempt may show a score.
      if (pt.result && !validResult(pt.result)) pt.result = null;
      if (pt.session && (!pt.session.module1Done || !Array.isArray(pt.session.module1Done.questions))) {
        if (!s.exam || Number(s.exam.testId) !== i) pt.session = null;
      }
    }
    if (!s.similarStats) s.similarStats = { attempted: 0, correct: 0 };
    if (!Array.isArray(s.exams)) s.exams = [];
    delete s._migratedLegacyExams;
    if (s.exam) {
      const ex = s.exam;
      const okQs = ex.questions && ex.questions.length > 0 && ex.questions.every(validQuestion);
      const hasAnswers = ex.answers && Object.keys(ex.answers).some((k) => ex.answers[k] != null && String(ex.answers[k]).trim() !== "");
      if (!okQs) {
        s.exam = null;
      } else if (!ex.testId) {
        if (!hasAnswers) {
          s.exam = null; // an untouched old exam is not progress worth resuming as Practice Test 1
        } else {
          ex.testId = 1; ex.module = ex.module || 1; ex.timeMult = ex.timeMult || 1;
        }
      }
      if (s.exam) {
        const id = Number(s.exam.testId);
        const pt = s.practiceTests[String(id)];
        if (pt && !pt.session) pt.session = { testId: id, timeMult: s.exam.timeMult || 1, module: s.exam.module || 1, module2Kind: s.exam.module2Kind || null, module1Done: null };
      }
    }
    // Old 22-question exam scores stay in s.exams (progress kept) but never appear as a Practice Test score.
    return s;
  }

  function completedScores() {
    const out = [];
    for (let i = 1; i <= 4; i++) {
      const r = state.practiceTests[String(i)] && state.practiceTests[String(i)].result;
      if (r && r.estimate != null) out.push(r.estimate);
    }
    return out;
  }
  function testStatus(id) {
    const pt = state.practiceTests[String(id)] || {};
    const live = state.exam && Number(state.exam.testId) === Number(id);
    if (live || pt.session) return "in-progress";
    if (pt.result) return "completed";
    return "not-started";
  }
  function adviceFromScores(scores) {
    if (!scores.length) return "";
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (mean < 550) {
      return 'Based on your scores, you should complete <span class="med">easy</span> and <span class="med">medium</span> problems in the <a href="#/bank">question bank</a>.';
    }
    if (mean >= 700) {
      return 'Based on your scores, you should complete <span class="hard">hard</span> problems in the <a href="#/bank">question bank</a>.';
    }
    return 'Based on your scores, you should complete <span class="med">medium</span> and <span class="hard">hard</span> problems in the <a href="#/bank">question bank</a>.';
  }

  function notebookIcon() {
    return '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="3" y="2" width="12" height="14" rx="1.5" fill="none" stroke="#1a1a1a" stroke-width="1.4"/><path d="M6 5h6M6 8h6M6 11h4" stroke="#1a1a1a" stroke-width="1.3" stroke-linecap="round"/></svg>';
  }
  function barsMini() {
    return '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="1" y="8" width="3" height="5" fill="#c6e8d1" stroke="#1a1a1a" stroke-width="1"/><rect x="5.5" y="5" width="3" height="8" fill="#f0dcae" stroke="#1a1a1a" stroke-width="1"/><rect x="10" y="2" width="3" height="11" fill="#c44b24" stroke="#1a1a1a" stroke-width="1"/></svg>';
  }
  function playIcon() {
    return '<svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true"><path d="M2 1.2l8 4.3-8 4.3z" fill="#fff"/></svg>';
  }

  function examsHTML() {
    const scores = completedScores();
    const range = ES.predictedRange(scores);
    let html = '<div class="exams-page">';
    html += '<div class="pred-block"><div class="pred-label">Predicted score range</div>';
    html += '<div class="pred-range-row">';
    html += '<img class="maple-mini" src="favicon.svg" alt="">';
    if (range) html += '<div class="pred-range">' + range.lo + "–" + range.hi + "</div>";
    else html += '<div class="pred-range">—</div>';
    html += '<button type="button" class="pred-info" title="Estimated from your Maple practice test scores. This is an unofficial estimate, not a College Board score." aria-label="About the predicted score">i</button>';
    html += "</div>";
    if (range) html += '<p class="pred-advice">' + adviceFromScores(scores) + "</p>";
    else html += '<p class="pred-advice">Take a practice test to get a predicted score.</p>';
    html += "</div>";
    html += '<h2 class="pt-heading">Maple practice tests</h2>';
    html += '<div class="pt-grid">';
    for (let i = 1; i <= 4; i++) {
      const st = testStatus(i);
      const pt = state.practiceTests[String(i)];
      html += '<article class="pt-card" data-ptid="' + i + '">';
      html += '<div class="pt-card-top">' + notebookIcon() + "<h3>Practice Test " + i + "</h3></div>";
      if (st === "completed" && pt.result) {
        html += '<div class="pt-score">' + pt.result.estimate + "</div>";
        html += '<div class="pt-actions">';
        html += '<a class="btn btn-mint" href="#/exams/' + i + '/results">' + barsMini() + " View results</a>";
        html += '<button type="button" class="btn-more" data-pt-menu="' + i + '" aria-label="More options">…</button>';
        html += "</div>";
      } else if (st === "in-progress") {
        const ex = (state.exam && Number(state.exam.testId) === i) ? state.exam : null;
        const left = ex ? ES.remainingMs(ex, Date.now()) : null;
        html += '<div class="pt-actions">';
        html += '<button type="button" class="btn btn-ink" data-resume-test="' + i + '">Resume test</button>';
        if (left != null) html += '<span class="pt-remain">' + ES.formatTime(left) + " left</span>";
        html += '<button type="button" class="btn-more" data-pt-menu="' + i + '" aria-label="More options">…</button>';
        html += "</div>";
      } else {
        html += '<div class="pt-actions">';
        html += '<button type="button" class="btn btn-ink" data-start-test="' + i + '">' + playIcon() + " Start test</button>";
        html += "</div>";
      }
      html += "</article>";
    }
    html += "</div></div>";
    return html;
  }

  function openStartModal(testId) {
    showModal({
      title: "Practice Test " + testId,
      body: "Each module is 22 questions. Choose your timing, then begin Module 1.",
      actions: [
        { label: "Standard time  ·  35 min per module", cls: "btn btn-ink", onClick: () => { closeModal(); beginPracticeTest(testId, 1); } },
        { label: "1.5× time  ·  52:30 per module", cls: "btn", onClick: () => { closeModal(); beginPracticeTest(testId, 1.5); } }
      ]
    });
  }

  function beginPracticeTest(testId, timeMult, replace) {
    const pt = state.practiceTests[String(testId)];
    if (pt.session && !replace) { resumePracticeTest(testId); return; }
    const generated = M.generatePracticeModule(testId, 1, "standard");
    generated.durationSec = (generated.durationSec || 35 * 60) * timeMult;
    state.exam = ES.createSession(generated, Date.now());
    state.exam.testId = testId;
    state.exam.module = 1;
    state.exam.timeMult = timeMult;
    state.exam.timeSpent = {};
    state.exam.lastTick = Date.now();
    pt.timeMult = timeMult;
    pt.session = { testId: testId, timeMult: timeMult, module: 1, module2Kind: null, module1Done: null };
    saveState();
    view = { name: "exam" };
    setHash("#/exam");
    render();
  }

  function resumePracticeTest(testId) {
    const pt = state.practiceTests[String(testId)];
    if (pt && pt.session && pt.session.module1Done && !state.exam) {
      view = { name: "module-break", testId: testId };
      setHash("#/exam");
      render();
      return;
    }
    if (!state.exam || Number(state.exam.testId) !== Number(testId)) {
      if (pt && pt.session && !state.exam) {
        view = { name: "module-break", testId: testId };
        render();
        return;
      }
    }
    resumeSavedExam();
    setHash("#/exam");
    render();
  }

  function discardPracticeTest(testId) {
    showModal({
      title: "Discard this test?",
      body: "Your answers from this attempt will be lost. Other practice progress is kept.",
      actions: [
        { label: "Discard test", cls: "btn btn-danger", onClick: () => {
          const pt = state.practiceTests[String(testId)];
          pt.session = null;
          if (state.exam && Number(state.exam.testId) === Number(testId)) state.exam = null;
          saveState();
          closeModal();
          render();
        } },
        { label: "Keep test", cls: "btn", onClick: closeModal }
      ]
    });
  }
  function confirmRetake(testId) {
    showModal({
      title: "Retake Practice Test " + testId + "?",
      body: "A new attempt will replace this result after you finish. Your question-bank progress is kept.",
      actions: [
        { label: "Retake test", cls: "btn btn-accent", onClick: () => { closeModal(); openStartModal(testId); } },
        { label: "Cancel", cls: "btn", onClick: closeModal }
      ]
    });
  }
  function confirmDeleteResult(testId) {
    showModal({
      title: "Delete this result?",
      body: "The saved score and review for Practice Test " + testId + " will be removed. Other progress is kept.",
      actions: [
        { label: "Delete result", cls: "btn btn-danger", onClick: () => {
          state.practiceTests[String(testId)].result = null;
          saveState();
          closeModal();
          go({ name: "exams" });
        } },
        { label: "Cancel", cls: "btn", onClick: closeModal }
      ]
    });
  }

  function accumulateTime() {
    const ex = state.exam;
    if (!ex || ex.paused) return;
    const now = Date.now();
    const last = ex.lastTick || now;
    const i = ex.index;
    ex.timeSpent = ex.timeSpent || {};
    ex.timeSpent[i] = (ex.timeSpent[i] || 0) + Math.max(0, now - last);
    ex.lastTick = now;
  }

  function snapshotModule(ex, auto) {
    const now = Date.now();
    accumulateTime();
    storeExamInput();
    const results = ex.questions.map((q, i) => {
      const user = ex.answers[i];
      const ok = gradeExamQuestion(q, user);
      return { i: i, ok: ok, user: user, timeSpent: (ex.timeSpent && ex.timeSpent[i]) || 0 };
    });
    const correct = results.filter((r) => r.ok).length;
    return {
      correct: correct,
      total: ex.questions.length,
      kind: ex.module === 2 ? (ex.module2Kind || "standard") : "standard",
      timeUsedMs: ES.timeUsedMs(ex, now),
      questions: ex.questions,
      answers: ex.answers,
      flags: ex.flags,
      results: results,
      auto: !!auto,
      timeSpent: ex.timeSpent || {}
    };
  }

  function startModule2(testId) {
    const pt = state.practiceTests[String(testId)];
    const done = pt.session && pt.session.module1Done;
    if (!done) return;
    const kind = done.correct >= (M.HARD_THRESHOLD || 15) ? "hard" : "standard";
    const generated = M.generatePracticeModule(testId, 2, kind);
    const timeMult = pt.timeMult || 1;
    generated.durationSec = (generated.durationSec || 35 * 60) * timeMult;
    state.exam = ES.createSession(generated, Date.now());
    state.exam.testId = testId;
    state.exam.module = 2;
    state.exam.module2Kind = kind;
    state.exam.timeMult = timeMult;
    state.exam.timeSpent = {};
    state.exam.lastTick = Date.now();
    pt.session.module = 2;
    pt.session.module2Kind = kind;
    pt.session.module2Started = true;
    saveState();
    view = { name: "exam" };
    setHash("#/exam");
    render();
  }

  function finishPracticeTest(testId, auto) {
    const pt = state.practiceTests[String(testId)];
    const m1 = pt.session && pt.session.module1Done;
    const m2 = snapshotModule(state.exam, auto);
    const allQs = (m1.questions || []).concat(m2.questions || []);
    const allRes = (m1.results || []).concat((m2.results || []).map((r) => Object.assign({}, r, { i: r.i + 22 })));
    allQs.forEach((q, i) => {
      const r = allRes[i];
      if (q && r) record(q.topic, q.difficulty, !!r.ok, false);
    });
    const rec = {
      testId: testId,
      date: new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" }),
      timeMult: pt.timeMult || 1,
      auto: !!auto,
      migrated: false,
      estimate: ES.estimateScore(m1.correct, m2.correct, m2.kind),
      module1: m1,
      module2: m2
    };
    const anyAnswer = [m1, m2].some((m) => (m.results || []).some((r) => r.user != null && String(r.user).trim() !== ""));
    pt.session = null;
    state.exam = null;
    if (!anyAnswer) {
      // An attempt with nothing answered is not a score; return to the exams page without saving one.
      saveState();
      go({ name: "exams" });
      return;
    }
    pt.result = rec;
    saveState();
    view = { name: "results", testId: testId };
    setHash("#/exams/" + testId + "/results");
    render();
  }

  function moduleBreakHTML() {
    const testId = view.testId || (state.exam && state.exam.testId) || 1;
    const pt = state.practiceTests[String(testId)];
    const m1 = pt.session && pt.session.module1Done;
    if (!m1) return examsHTML();
    const kind = m1.correct >= (M.HARD_THRESHOLD || 15) ? "Hard" : "Standard";
    let html = '<div class="results-page" style="padding-top:64px;text-align:center">';
    html += '<p class="results-kicker">Practice Test ' + testId + "</p>";
    html += '<h1 class="page-title">Module 1 complete</h1>';
    html += "<p>You answered <strong>" + m1.correct + " / " + m1.total + "</strong> correctly.</p>";
    html += "<p>Module 2 will be <strong>" + kind + "</strong>.</p>";
    html += '<div class="q-actions" style="justify-content:center;margin-top:22px">';
    html += '<button type="button" class="btn btn-accent" id="continue-m2">Start Module 2</button>';
    html += '<button type="button" class="btn" id="break-save">Save &amp; Exit</button>';
    html += "</div></div>";
    return html;
  }

  function moduleArcSVG(mod) {
    if (!mod || !mod.results || !mod.questions) {
      const c = (mod && mod.correct) || 0, t = (mod && mod.total) || 22;
      return donutSVG(t, 0, 0).replace(String(t + "/" + (t + 0)), ""); // fallback unused
    }
    const cx = 80, cy = 72, r = 48, sw = 12;
    const start = 135, sweep = 270, gap = 2;
    const n = mod.questions.length;
    function polar(deg) {
      const a = (deg * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    const colors = { easy: ["#2f8a4e", "#c6e8d1"], medium: ["#c45a12", "#f0dcae"], hard: ["#c01f1f", "#f0c4c4"] };
    let html = '<svg viewBox="0 0 160 130" width="160" height="130" aria-hidden="true">';
    let ang = start;
    for (let i = 0; i < n; i++) {
      const span = sweep / n;
      const q = mod.questions[i];
      const ok = mod.results[i] && mod.results[i].ok;
      const pair = colors[q.difficulty] || colors.medium;
      const color = ok ? pair[0] : pair[1];
      const a0 = ang + gap / 2, a1 = ang + span - gap / 2;
      const [x0, y0] = polar(a0), [x1, y1] = polar(a1);
      let dlt = a1 - a0; if (dlt < 0) dlt += 360;
      html += '<path d="M ' + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + r + " " + r + " 0 " + (dlt > 180 ? 1 : 0) + " 1 " + x1.toFixed(2) + " " + y1.toFixed(2) + '" fill="none" stroke="' + color + '" stroke-width="' + sw + '" stroke-linecap="butt"/>';
      ang += span;
    }
    html += "</svg>";
    return html;
  }

  function allResultQuestions(rec) {
    const out = [];
    if (rec.module1 && rec.module1.questions) {
      rec.module1.questions.forEach((q, i) => {
        const r = rec.module1.results ? rec.module1.results[i] : null;
        out.push({ q: q, r: r, n: i + 1, module: 1 });
      });
    }
    if (rec.module2 && rec.module2.questions) {
      rec.module2.questions.forEach((q, i) => {
        const r = rec.module2.results ? rec.module2.results[i] : null;
        out.push({ q: q, r: r, n: i + 23, module: 2 });
      });
    }
    return out;
  }

  function resultsHTML() {
    const testId = view.testId || 1;
    const rec = state.practiceTests[String(testId)] && state.practiceTests[String(testId)].result;
    if (!rec) return examsHTML();
    const items = allResultQuestions(rec);
    const missed = items.filter((it) => it.r && !it.r.ok);
    const weakMap = {};
    missed.forEach((it) => {
      const key = it.q.skillId || it.q.topic;
      if (!weakMap[key]) weakMap[key] = { skillId: it.q.skillId, skillName: it.q.skillName || it.q.topicName, topic: it.q.topic, flagWeak: !!it.q.flagWeak, n: 0 };
      weakMap[key].n++;
    });
    const topics = Object.keys(weakMap).map((k) => weakMap[k]).sort((a, b) => (b.flagWeak - a.flagWeak) || b.n - a.n);
    let html = '<div class="results-page">';
    html += '<div class="results-hero"><div class="results-kicker">Practice Test ' + testId + "</div>";
    html += '<div class="results-score">' + rec.estimate + "</div>";
    html += '<div class="results-badge">' + (rec.timeMult && rec.timeMult > 1 ? "Taken with 1.5× time" : "Standard time") + "</div>";
    html += '<p class="est-note">Unofficial estimated SAT Math score (200–800)</p></div>';
    if (rec.migrated) {
      html += '<p class="migrated-note">This score was moved from an earlier 22-question exam. Retake for a full two-module review.</p>';
    }
    html += '<div class="mod-gauges">';
    [rec.module1, rec.module2].forEach((mod, idx) => {
      if (!mod) {
        html += '<div class="mod-block"><h3>Module ' + (idx + 1) + '</h3><p class="muted">—</p></div>';
        return;
      }
      const title = "Module " + (idx + 1) + (idx === 1 && mod.kind === "hard" ? " — Hard" : (idx === 1 ? " — Standard" : ""));
      html += '<div class="mod-block"><h3>' + title + "</h3>";
      html += '<div class="mod-arc">' + (mod.questions ? moduleArcSVG(mod) : donutSVG(mod.correct || 0, 0, (mod.total || 22) - (mod.correct || 0)));
      html += '<div class="mod-arc-label"><div class="num">' + (mod.correct || 0) + "/" + (mod.total || 22) + '</div><span class="lbl">CORRECT</span></div></div>';
      const allAnswered = mod.results ? mod.results.every((r) => r.user != null && String(r.user).trim() !== "") : false;
      html += '<div class="mod-time">All ' + (mod.total || 22) + " answered in<b>" + (mod.timeUsedMs != null && allAnswered ? ES.formatTime(mod.timeUsedMs) : "—") + "</b></div>";
      html += "</div>";
    });
    html += "</div>";
    html += '<div class="results-toolbar">';
    if (missed.length) html += '<button type="button" class="btn btn-accent" id="similar-all-missed">Similar problems</button>';
    html += '<a class="btn" href="#/exams">Back to exams</a>';
    html += "</div>";
    if (items.length) {
      html += '<button type="button" class="see-all-toggle" id="toggle-see-all">' + (view.showAll ? "See all questions ⌃" : "See all questions ⌄") + "</button>";
      if (view.showAll) {
        html += '<div class="review-list">';
        items.forEach((it) => {
          html += '<a class="review-row ' + (it.r && it.r.ok ? "ok" : "no") + '" href="#/exams/' + testId + "/review/" + it.n + '">';
          html += "<strong>" + it.n + "</strong><div><strong>" + esc(it.q.skillName || it.q.topicName) + "</strong>";
          html += '<div class="muted small">' + (it.r && it.r.ok ? "Correct" : "Incorrect") + " · " + esc(it.q.difficulty) + "</div></div></a>";
        });
        html += "</div>";
      }
    }
    html += '<div class="reco-card"><button type="button" class="reco-head" data-reco="problems">Recommended problems <span class="reco-count">' + missed.length + '</span><span class="reco-chevron">' + (view.recoProblems ? "⌃" : "⌄") + "</span></button>";
    if (view.recoProblems) {
      html += '<div class="reco-body">';
      if (!missed.length) html += '<p class="muted small">No missed questions on this test.</p>';
      missed.forEach((it) => {
        html += '<a class="reco-item" href="#/exams/' + testId + "/review/" + it.n + '"><span>' + it.n + " · " + esc(it.q.skillName || it.q.topicName) + '</span><span class="muted">Review + similar</span></a>';
      });
      html += "</div>";
    }
    html += "</div>";
    html += '<div class="reco-card"><button type="button" class="reco-head" data-reco="topics">Recommended topics <span class="reco-count">' + topics.length + '</span><span class="reco-chevron">' + (view.recoTopics ? "⌃" : "⌄") + "</span></button>";
    if (view.recoTopics) {
      html += '<div class="reco-body">';
      if (!topics.length) html += '<p class="muted small">No weak topics from this test.</p>';
      topics.forEach((t) => {
        html += '<a class="reco-item" href="#/lesson/' + encodeURIComponent(t.topic) + '"><span>' + esc(t.skillName) + (t.flagWeak ? " · focus" : "") + '</span><span class="muted">Lesson</span></a>';
      });
      html += "</div>";
    }
    html += "</div></div>";
    return html;
  }

  function iconListBtn() { return '<button type="button" class="icon-btn list" id="review-list" aria-label="Question list">' + barsMini() + "</button>"; }
  function iconCalcBtn() { return '<button type="button" class="icon-btn calc" id="review-calc" aria-label="Calculator"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="1.5" width="12" height="13" rx="2" fill="none" stroke="#1a1a1a" stroke-width="1.4"/><rect x="4" y="3.2" width="8" height="2.2" rx="0.5" fill="#1a1a1a"/><circle cx="5.2" cy="8" r="0.8" fill="#1a1a1a"/><circle cx="8" cy="8" r="0.8" fill="#1a1a1a"/><circle cx="10.8" cy="8" r="0.8" fill="#1a1a1a"/><circle cx="5.2" cy="10.4" r="0.8" fill="#1a1a1a"/><circle cx="8" cy="10.4" r="0.8" fill="#1a1a1a"/><circle cx="10.8" cy="10.4" r="0.8" fill="#1a1a1a"/><circle cx="5.2" cy="12.6" r="0.8" fill="#1a1a1a"/><rect x="7.2" y="11.8" width="4.2" height="1.6" rx="0.6" fill="#1a1a1a"/></svg></button>'; }
  function iconSheetBtn() { return '<button type="button" class="icon-btn sheet" id="review-sheet" aria-label="Formula sheet"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="10" height="12" rx="1.2" fill="none" stroke="#1a1a1a" stroke-width="1.4"/><path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3.5" stroke="#1a1a1a" stroke-width="1.2" stroke-linecap="round"/></svg></button>'; }

  function answerPreviewHTML(v) {
    const s = String(v || "").trim();
    if (!s) return '<span class="ans-preview-label">Answer preview:</span> <span class="muted">—</span>';
    const m = s.match(/^(-?)(\d+)\/(\d+)$/);
    const body = m ? (m[1] ? "−" : "") + '<span class="pv-frac"><span>' + m[2] + "</span><span>" + m[3] + "</span></span>" : esc(s.replace(/^-/, "−"));
    return '<span class="ans-preview-label">Answer preview:</span> <span class="ans-preview-val">' + body + "</span>";
  }
  function wireGridInput(input) {
    if (!input || input.dataset.wired) return;
    input.dataset.wired = "1";
    input.addEventListener("input", () => {
      let v = input.value.replace(/[^0-9./-]/g, "").replace(/(?!^)-/g, "");
      const max = v.charAt(0) === "-" ? 6 : 5;
      if (v.length > max) v = v.slice(0, max);
      if (v !== input.value) input.value = v;
      const pv = $("#ans-preview");
      if (pv) pv.innerHTML = answerPreviewHTML(v);
    });
  }

  function reviewQuestionHTML(item, opts) {
    opts = opts || {};
    const q = item.q, r = item.r || {}, n = item.n;
    const answered = !!(opts.forceReview || (r && (r.user != null && String(r.user).trim() !== "" || r.ok === true || r.ok === false)));
    const ok = r && r.ok;
    let html = '<div class="review-page">';
    html += '<div class="review-top">';
    html += opts.backHtml || ('<a class="crumb" href="#/exams/' + (opts.testId || 1) + '/results">← Results</a>');
    html += '<div class="icon-btns">' + iconListBtn() + iconCalcBtn() + iconSheetBtn() + "</div></div>";
    html += '<hr class="review-divider">';
    html += '<div class="tag-row"><span class="domain-pill">' + esc(q.domain || "") + "</span>";
    html += '<span class="diff-pill ' + q.difficulty + '">' + q.difficulty + "</span>";
    if (r && r.timeSpent) html += '<span class="time-pill">⏱ ' + ES.formatTime(r.timeSpent) + "</span>";
    html += "</div>";
    html += '<div class="skill-head"><span class="q-num-badge">' + n + "</span><h2>" + esc(q.skillName || q.topicName) + "</h2></div>";
    html += '<div class="q-stem">' + q.stem + "</div>";
    if (q.type === "mc") {
      html += '<div class="choices">';
      (q.choices || []).forEach((c) => {
        let cls = "choice";
        let letter = c.key;
        if (answered) {
          if (c.key === q.answerKey) { cls += " correct"; letter = "✓"; }
          else if (c.key === r.user) { cls += " wrong"; letter = "✕"; }
        } else if (c.key === r.user) cls += " selected";
        html += '<button type="button" class="' + cls + '" data-choice="' + c.key + '"' + (answered && !opts.allowRetry ? " disabled" : "") + ">";
        html += '<span class="letter' + (answered && c.key === q.answerKey ? " ok-swap" : "") + '">' + letter + "</span><span>" + c.text + "</span></button>";
      });
      html += "</div>";
    } else {
      const val = r.user == null || String(r.user).trim() === "" ? (opts.live ? "" : "(blank)") : esc(r.user);
      if (answered && !opts.live) {
        html += '<div class="grid-box ' + (ok ? "ok" : "no") + '">' + val + '<span class="mark ' + (ok ? "ok" : "no") + '">' + (ok ? "✓" : "✕") + "</span></div>";
      } else {
        html += '<div class="grid-box"><input type="text" id="grid" inputmode="decimal" autocomplete="off" maxlength="6" aria-label="Your answer" value="' + esc(r.user || "") + '"' + (answered && !opts.allowRetry ? " disabled" : "") + "></div>";
        if (!answered) html += '<p class="grid-hint">Type a whole number, decimal or fraction (like 3/4). Equivalent forms are accepted.</p><div class="ans-preview" id="ans-preview">' + answerPreviewHTML(r.user || "") + "</div>";
        if (!answered) html += ' <button type="button" class="btn" id="check-grid">Check</button>';
      }
    }
    if (opts.showSolution && q.explanation) {
      html += '<div class="explain solution-box"><h3>Solution</h3>' + q.explanation + "</div>";
    }
    html += '<div class="review-foot">';
    if (opts.retryId) html += '<button type="button" class="btn btn-accent" id="' + opts.retryId + '">↻  Retry problem</button>';
    if (opts.prevNext) {
      html += '<div class="review-nav">';
      html += opts.prevNext.prev ? '<a href="' + opts.prevNext.prev + '">← Prev</a>' : '<span class="muted">← Prev</span>';
      html += opts.prevNext.next ? '<a href="' + opts.prevNext.next + '">Next →</a>' : '<span class="muted">Next →</span>';
      html += "</div>";
    }
    html += '<button type="button" class="link-strong" id="see-solution">See solution</button>';
    html += '<button type="button" class="link-strong push" id="solve-similar">Solve a similar problem ↗</button>';
    html += "</div></div>";
    return html;
  }

  function examReviewItemHTML() {
    const testId = view.testId || 1;
    const rec = state.practiceTests[String(testId)] && state.practiceTests[String(testId)].result;
    if (!rec) return examsHTML();
    const items = allResultQuestions(rec);
    const n = view.qIndex || 1;
    const item = items.find((it) => it.n === n) || items[0];
    if (!item) return resultsHTML();
    const prev = n > 1 ? "#/exams/" + testId + "/review/" + (n - 1) : null;
    const next = n < items.length ? "#/exams/" + testId + "/review/" + (n + 1) : null;
    return reviewQuestionHTML(item, {
      testId: testId,
      forceReview: true,
      showSolution: !!view.showSolution,
      retryId: "retry-problem",
      prevNext: { prev: prev, next: next }
    });
  }

  function launchSimilar(spec) {
    const items = [];
    (spec.skills || []).forEach((skillId) => {
      const set = M.generateSimilarSet(skillId, spec.perSkill || 4, ((Math.random() * 1e9) | 0) + 1);
      set.forEach((q) => items.push(q));
    });
    if (!items.length) return;
    view = { name: "similar", items: items, index: 0, answered: false, picked: null, gridVal: "", wasCorrect: null, back: spec.back || { name: "exams" }, correctCount: 0 };
    setHash("#/similar");
    render();
  }

  function similarHTML() {
    const items = view.items || [];
    const i = view.index || 0;
    const q = items[i];
    if (!q) return examsHTML();
    const r = view.answered ? { user: q.type === "mc" ? view.picked : view.gridVal, ok: view.wasCorrect } : { user: view.gridVal };
    const backHref = view.back && view.back.hash ? view.back.hash : "#/exams";
    let html = reviewQuestionHTML({ q: q, r: r, n: i + 1 }, {
      backHtml: '<a class="crumb" href="' + backHref + '" id="leave-similar">← Back</a>',
      forceReview: view.answered,
      showSolution: view.answered && view.showSolution,
      allowRetry: false,
      live: !view.answered,
      prevNext: {
        prev: i > 0 ? "#/similar" : null,
        next: i < items.length - 1 ? "#/similar" : null
      }
    });
    html = html.replace("See solution", view.answered ? "See solution" : "See solution");
    const prog = '<p class="muted small" style="text-align:center;margin-top:-8px">Similar practice · ' + (i + 1) + " of " + items.length + " · " + (view.correctCount || 0) + " correct</p>";
    return html.replace('<hr class="review-divider">', '<hr class="review-divider">' + prog);
  }

  /* Formula sheet */
  function formulaSheetBody() {
    const ink = "#1a1a1a";
    function item(svg, f) { return '<div class="fs-item">' + svg + '<div class="f">' + f + "</div></div>"; }
    const circle = '<svg width="70" height="54" viewBox="0 0 70 54"><circle cx="28" cy="27" r="16" fill="none" stroke="' + ink + '" stroke-width="1.6"/><line x1="28" y1="27" x2="44" y2="27" stroke="' + ink + '" stroke-width="1.2"/><text x="33" y="24" font-size="8" font-family="DM Sans,sans-serif">r</text></svg>';
    const rect = '<svg width="70" height="54" viewBox="0 0 70 54"><rect x="12" y="14" width="40" height="26" fill="none" stroke="' + ink + '" stroke-width="1.6"/><text x="28" y="12" font-size="8" font-family="DM Sans,sans-serif">ℓ</text><text x="54" y="30" font-size="8" font-family="DM Sans,sans-serif">w</text></svg>';
    const tri = '<svg width="70" height="54" viewBox="0 0 70 54"><path d="M12 42 L58 42 L28 12 Z" fill="none" stroke="' + ink + '" stroke-width="1.6"/><line x1="28" y1="12" x2="28" y2="42" stroke="' + ink + '" stroke-width="1" stroke-dasharray="2 2"/><text x="30" y="30" font-size="8" font-family="DM Sans,sans-serif">h</text><text x="30" y="51" font-size="8" font-family="DM Sans,sans-serif">b</text></svg>';
    const pyth = '<svg width="70" height="54" viewBox="0 0 70 54"><path d="M12 42 L12 16 L52 42 Z" fill="none" stroke="' + ink + '" stroke-width="1.6"/><rect x="12" y="34" width="8" height="8" fill="none" stroke="' + ink + '" stroke-width="1"/><text x="6" y="30" font-size="8" font-family="DM Sans,sans-serif">a</text><text x="30" y="51" font-size="8" font-family="DM Sans,sans-serif">b</text><text x="34" y="26" font-size="8" font-family="DM Sans,sans-serif">c</text></svg>';
    const t3060 = '<svg width="96" height="72" viewBox="0 0 96 72"><path d="M14 60 L70 60 L14 28 Z" fill="none" stroke="' + ink + '" stroke-width="1.6"/><rect x="14" y="52" width="8" height="8" fill="none" stroke="' + ink + '" stroke-width="1"/><text x="18" y="24" font-size="8" font-family="DM Sans,sans-serif">60°</text><text x="62" y="54" font-size="8" font-family="DM Sans,sans-serif">30°</text><text x="40" y="40" font-size="8" font-family="DM Sans,sans-serif">2x</text><text x="1" y="48" font-size="8" font-family="DM Sans,sans-serif">x</text><text x="34" y="70" font-size="8" font-family="DM Sans,sans-serif">x√3</text></svg>';
    const t4545 = '<svg width="96" height="72" viewBox="0 0 96 72"><path d="M16 60 L16 20 L56 60 Z" fill="none" stroke="' + ink + '" stroke-width="1.6"/><rect x="16" y="52" width="8" height="8" fill="none" stroke="' + ink + '" stroke-width="1"/><text x="20" y="16" font-size="8" font-family="DM Sans,sans-serif">45°</text><text x="50" y="56" font-size="8" font-family="DM Sans,sans-serif">45°</text><text x="32" y="70" font-size="8" font-family="DM Sans,sans-serif">s</text><text x="2" y="42" font-size="8" font-family="DM Sans,sans-serif">s</text><text x="38" y="36" font-size="8" font-family="DM Sans,sans-serif">s√2</text></svg>';
    const prism = '<svg width="70" height="54" viewBox="0 0 70 54"><path d="M14 20 L40 20 L52 12 L26 12 Z M14 20 L14 40 L40 40 L40 20 M40 40 L52 32 L52 12" fill="none" stroke="' + ink + '" stroke-width="1.4"/></svg>';
    const cyl = '<svg width="70" height="54" viewBox="0 0 70 54"><ellipse cx="32" cy="14" rx="16" ry="6" fill="none" stroke="' + ink + '" stroke-width="1.4"/><line x1="16" y1="14" x2="16" y2="38" stroke="' + ink + '" stroke-width="1.4"/><line x1="48" y1="14" x2="48" y2="38" stroke="' + ink + '" stroke-width="1.4"/><ellipse cx="32" cy="38" rx="16" ry="6" fill="none" stroke="' + ink + '" stroke-width="1.4"/></svg>';
    const sphere = '<svg width="70" height="54" viewBox="0 0 70 54"><circle cx="32" cy="27" r="16" fill="none" stroke="' + ink + '" stroke-width="1.5"/><ellipse cx="32" cy="27" rx="16" ry="6" fill="none" stroke="' + ink + '" stroke-width="1.1"/></svg>';
    const cone = '<svg width="70" height="54" viewBox="0 0 70 54"><ellipse cx="32" cy="40" rx="16" ry="6" fill="none" stroke="' + ink + '" stroke-width="1.4"/><line x1="16" y1="40" x2="32" y2="10" stroke="' + ink + '" stroke-width="1.4"/><line x1="48" y1="40" x2="32" y2="10" stroke="' + ink + '" stroke-width="1.4"/></svg>';
    const pyr = '<svg width="70" height="54" viewBox="0 0 70 54"><path d="M32 8 L12 40 L32 48 L52 40 Z M32 8 L32 48 M12 40 L52 40" fill="none" stroke="' + ink + '" stroke-width="1.4"/></svg>';
    let html = '<div class="fs-grid">';
    html += item(circle, "A = πr² · C = 2πr");
    html += item(rect, "A = ℓw");
    html += item(tri, "A = ½bh");
    html += item(pyth, "c² = a² + b²");
    html += item(t3060, "30-60-90");
    html += item(t4545, "45-45-90");
    html += item(prism, "V = ℓwh");
    html += item(cyl, "V = πr²h");
    html += item(sphere, "V = ⁴⁄₃πr³");
    html += item(cone, "V = ⅓πr²h");
    html += item(pyr, "V = ⅓ℓwh");
    html += "</div>";
    html += '<ul class="fs-notes">';
    html += "<li>There are 360 degrees of arc in a circle.</li>";
    html += "<li>There are 2π radians of arc in a circle.</li>";
    html += "<li>The sum of the measures of the angles of a triangle is 180 degrees.</li>";
    html += "</ul>";
    return html;
  }
  function openFormulaSheet() {
    const el = $("#formula-sheet");
    const body = $("#fs-body");
    if (!el) return;
    if (body && !body.dataset.ready) { body.innerHTML = formulaSheetBody(); body.dataset.ready = "1"; }
    el.hidden = false;
  }
  function closeFormulaSheet() {
    const el = $("#formula-sheet");
    if (el) el.hidden = true;
  }
  function initFormulaSheet() {
    const el = $("#formula-sheet");
    if (!el || el.dataset.ready) return;
    el.dataset.ready = "1";
    const body = $("#fs-body");
    if (body) body.innerHTML = formulaSheetBody();
    const close = $("#fs-close");
    if (close) close.onclick = closeFormulaSheet;
    const bar = $("#fs-drag");
    let drag = null;
    if (bar) bar.addEventListener("mousedown", (e) => {
      if (e.target.closest && e.target.closest("#fs-close")) return;
      drag = { x: e.clientX, y: e.clientY, l: el.offsetLeft, t: el.offsetTop };
      e.preventDefault();
    });
    document.addEventListener("mousemove", (e) => {
      if (!drag) return;
      el.style.left = Math.max(0, drag.l + (e.clientX - drag.x)) + "px";
      el.style.top = Math.max(0, drag.t + (e.clientY - drag.y)) + "px";
    });
    document.addEventListener("mouseup", () => { drag = null; });
  }


  function topicHTML() {
    const t = M.TOPICS.find((x) => x.id === view.topic);
    if (!t) return lessonsHTML();
    const lesson = M.LESSONS[t.id];
    const st = topicStats(t.id);
    const acc = accuracy(t.id);
    let html = '<div class="page page-narrow">';
    html += '<p><a class="crumb" href="#/lessons">← Lessons</a></p>';
    html += '<h1 class="page-title" style="font-size:32px">' + esc(t.name) + "</h1>";
    html += '<p class="muted" style="margin-bottom:16px">' + esc(t.domain) + (st.attempted ? " · " + pct(acc) + " on " + st.attempted + " questions" : " · not started yet") + "</p>";
    html += '<div class="card"><div class="lesson">' + (lesson ? lesson.body : "") + "</div>";
    html += '<div class="q-actions" style="margin-top:16px">';
    html += '<button type="button" class="btn btn-accent" data-drill="mixed">Practice mixed</button>';
    html += '<button type="button" class="btn" data-drill="easy">Easy</button>';
    html += '<button type="button" class="btn" data-drill="medium">Medium</button>';
    html += '<button type="button" class="btn" data-drill="hard">Hard</button>';
    html += "</div></div></div>";
    return html;
  }

  function ensureQuestion() {
    if (view.question) return;
    const seed = ((Math.random() * 0x7fffffff) | 0) + 1;
    let topic = view.topic, diff = view.difficulty || "mixed";
    if (view.mode === "queue") {
      const item = state.queue[0];
      if (!item) { view = { name: "bank" }; return; }
      topic = item.topic;
      diff = item.difficulty;
    } else if (view.mode === "level") {
      const lv = levelById(view.levelId);
      const ids = M.TOPICS.map((t) => t.id);
      topic = ids[Math.floor(Math.random() * ids.length)];
      diff = lv.diffs[Math.floor(Math.random() * lv.diffs.length)];
    }
    view.question = M.generate(topic, diff, seed);
    view.answered = false;
    view.picked = null;
    view.gridVal = "";
    view.wasCorrect = null;
  }

  function drillHTML() {
    ensureQuestion();
    if (view.name !== "drill") return bankHTML();
    const q = view.question;
    const n = (view.count || 0) + 1;
    const r = view.answered
      ? { user: q.type === "mc" ? view.picked : view.gridVal, ok: view.wasCorrect }
      : { user: view.gridVal };
    return reviewQuestionHTML({ q: q, r: r, n: n }, {
      backHtml: '<a class="crumb" href="#/bank" id="leave-drill">← Question Bank</a>',
      forceReview: !!view.answered,
      showSolution: !!(view.answered && view.showSolution),
      live: !view.answered,
      retryId: view.answered ? "next-q" : null
    }).replace(">↻  Retry problem<", view.answered ? ">" + (view.wasCorrect ? "Next question" : "Try another like this") + "<" : ">↻  Retry problem<");
  }

  function gradeCurrent(user) {
    const q = view.question;
    let correct;
    if (q.type === "mc") correct = user === q.answerKey;
    else correct = M.sameAnswer(user, q.answer);
    view.answered = true;
    view.wasCorrect = correct;
    view.picked = q.type === "mc" ? user : null;
    view.gridVal = q.type === "grid" ? user : view.gridVal;
    record(q.topic, q.difficulty, correct, view.mode === "queue");
  }
  function nextDrill() {
    view.count = (view.count || 0) + 1;
    view.question = null;
    view.answered = false;
    if (view.mode === "queue" && !state.queue.length) {
      view = { name: "bank" };
      return;
    }
    ensureQuestion();
  }

  function startExam(replace) {
    if (state.exam && !replace) {
      resumeSavedExam();
      return;
    }
    openStartModal(1);
  }
  function resumeSavedExam() {
    if (!state.exam) return;
    state.exam = ES.migrate(state.exam, Date.now());
    if (ES.isExpired(state.exam, Date.now())) {
      view = { name: "exam" };
      render();
      submitExam(true);
      return;
    }
    ES.resume(state.exam, Date.now());
    saveState();
    view = { name: "exam" };
  }
  function saveAndExit() {
    if (!state.exam) return;
    accumulateTime();
    storeExamInput();
    ES.pause(state.exam, Date.now());
    if (state.exam.testId) {
      const pt = state.practiceTests[String(state.exam.testId)];
      if (pt && pt.session) pt.session.module = state.exam.module || 1;
    }
    saveState();
    stopTimer();
    view = { name: "exams" };
  }
  function discardExam() {
    showModal({
      title: "Discard this exam?",
      body: "Your answers from this exam will be lost. Other practice progress is kept.",
      actions: [
        { label: "Discard exam", cls: "btn btn-danger", onClick: () => { state.exam = null; saveState(); closeModal(); render(); } },
        { label: "Keep exam", cls: "btn", onClick: closeModal }
      ]
    });
  }

  function examChromeHTML(ex, i, left) {
    let html = '<div class="exam-chrome"><div class="exam-chrome-inner">';
    html += '<a href="#/exams" class="brand" id="exam-home"><img src="favicon.svg" alt="" width="20" height="20"><span>Maple Math</span></a>';
    if (ex.testId) {
      const kind = ex.module === 2 ? (ex.module2Kind === "hard" ? " — Hard" : " — Standard") : "";
      html += '<span class="exam-mod-label">Practice Test ' + ex.testId + " · Module " + (ex.module || 1) + kind + "</span>";
    }
    html += '<button type="button" class="q-index" id="exam-qmenu">Question ' + (i + 1) + " of " + ex.questions.length + "</button>";
    html += '<button type="button" class="btn btn-sm" id="exam-flag">' + (ex.flags[i] ? "Flagged" : "Flag") + "</button>";
    html += '<div class="exam-spacer"></div>';
    html += '<div class="timer-box' + (left < 60 * 1000 ? " urgent" : left < 5 * 60 * 1000 ? " warn" : "") + '" id="clock">' + ES.formatTime(left) + "</div>";
    html += iconCalcBtn() + iconSheetBtn();
    html += '<button type="button" class="btn btn-sm" id="exam-save-exit">Save &amp; Exit</button>';
    html += "</div>";
    if (qmenuOpen) {
      html += '<div class="qmenu-pop" id="qmenu"><h3>Question navigator</h3><div class="exam-nav-dots" style="max-width:none;justify-content:flex-start">';
      ex.questions.forEach((_, k) => {
        let cls = "nav-dot";
        if (k === i) cls += " current";
        if (ex.answers[k] != null && String(ex.answers[k]).trim() !== "") cls += " answered";
        if (ex.flags[k]) cls += " flagged";
        html += '<button type="button" data-jump="' + k + '" class="' + cls + '">' + (k + 1) + "</button>";
      });
      html += "</div></div>";
    }
    html += "</div>";
    return html;
  }

  function examHTML() {
    const ex = state.exam;
    if (!ex) return examsHTML();
    const i = ex.index;
    const q = ex.questions[i];
    const left = ES.remainingMs(ex, Date.now());
    const current = ex.answers[i];
    const chrome = $("#exam-chrome");
    if (chrome) {
      chrome.hidden = false;
      chrome.innerHTML = examChromeHTML(ex, i, left);
    }
    let html = '<div class="q-wrap">';
    html += '<p class="muted small" style="margin-bottom:8px"><span class="diff-pill ' + q.difficulty + '">' + q.difficulty + "</span> &nbsp;" + esc(q.topicName) + "</p>";
    html += '<div class="q-stem">' + q.stem + "</div>";
    if (q.type === "mc") {
      html += '<div class="choices">';
      q.choices.forEach((c) => {
        html += '<button type="button" data-exam-choice="' + c.key + '" class="choice' + (current === c.key ? " selected" : "") + '">';
        html += '<span class="letter">' + c.key + "</span><span>" + c.text + "</span></button>";
      });
      html += "</div>";
    } else {
      html += '<p class="grid-hint"><strong>Student-produced response.</strong> Type a whole number, decimal or fraction (like 3/4). Equivalent forms are accepted. Up to 5 characters, or 6 if negative.</p>';
      html += '<div class="grid-in"><input type="text" id="grid" inputmode="decimal" autocomplete="off" maxlength="6" aria-label="Your answer" value="' + esc(current || "") + '"></div>';
      html += '<div class="ans-preview" id="ans-preview">' + answerPreviewHTML(current || "") + "</div>";
    }
    html += '<div class="q-actions">';
    html += '<button type="button" class="btn" id="exam-prev"' + (i === 0 ? " disabled" : "") + ">Back</button>";
    if (i < ex.questions.length - 1) html += '<button type="button" class="btn btn-accent" id="exam-next">Next</button>';
    html += '<button type="button" class="btn" id="exam-submit">' + (ex.testId ? "Submit module" : "Submit exam") + '</button>';
    html += "</div></div>";
    return html;
  }

  function storeExamInput() {
    const ex = state.exam;
    if (!ex) return;
    const q = ex.questions[ex.index];
    if (q && q.type === "grid") {
      const inp = $("#grid");
      if (inp) ex.answers[ex.index] = inp.value;
    }
    saveState();
  }

  function gradeExamQuestion(q, user) {
    if (user == null || String(user).trim() === "") return false;
    if (q.type === "mc") return user === q.answerKey;
    return M.sameAnswer(user, q.answer);
  }


  function submitPracticeModule(auto) {
    stopTimer();
    accumulateTime();
    storeExamInput();
    const ex = state.exam;
    if (!ex || !ex.testId) { submitExam(auto); return; }
    const testId = ex.testId;
    const pt = state.practiceTests[String(testId)];
    if (ex.module === 2) {
      finishPracticeTest(testId, auto);
      return;
    }
    const snap = snapshotModule(ex, auto);
    pt.session = pt.session || { testId: testId, timeMult: ex.timeMult || 1, module: 1, module2Kind: null, module1Done: null };
    pt.session.module1Done = snap;
    pt.session.module = 1;
    state.exam = null;
    saveState();
    view = { name: "module-break", testId: testId };
    setHash("#/exam");
    render();
  }

  function submitExam(auto) {
    stopTimer();
    storeExamInput();
    const ex = state.exam;
    if (!ex) return;
    const finish = () => {
      let correct = 0;
      const results = ex.questions.map((q, i) => {
        const ok = gradeExamQuestion(q, ex.answers[i]);
        if (ok) correct++;
        record(q.topic, q.difficulty, ok, false);
        return { i: i, ok: ok, user: ex.answers[i] };
      });
      const rec = {
        date: new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" }),
        correct: correct,
        total: ex.questions.length,
        auto: !!auto
      };
      state.exams.push(rec);
      view = { name: "exam-review", exam: ex, results: results, rec: rec };
      state.exam = null;
      saveState();
      setHash("#/exam-review");
      render();
    };
    if (!auto) {
      const unanswered = ex.questions.filter((_, i) => ex.answers[i] == null || String(ex.answers[i]).trim() === "").length;
      if (unanswered) {
        showModal({
          title: "Submit the exam?",
          body: unanswered + " question" + (unanswered === 1 ? " is" : "s are") + " unanswered.",
          actions: [
            { label: "Submit anyway", cls: "btn btn-accent", onClick: () => { closeModal(); finish(); } },
            { label: "Keep working", cls: "btn", onClick: () => { closeModal(); if (!ex.paused) startTimer(); } }
          ]
        });
        return;
      }
    }
    finish();
  }

  function examReviewHTML() {
    const ex = view.exam;
    const rec = view.rec;
    const chrome = $("#exam-chrome");
    if (chrome) { chrome.hidden = true; chrome.innerHTML = ""; }
    let html = '<div class="page page-narrow">';
    html += '<div class="score-hero"><div class="big-score">' + rec.correct + "/" + rec.total + "</div>";
    html += "<p>" + (rec.auto ? "Time ran out. " : "") + esc(rec.date) + " Pacific</p>";
    html += '<div class="q-actions" style="justify-content:center;margin-top:16px"><a class="btn btn-accent" href="#/bank">Back to practice</a>';
    html += '<a class="btn" href="#/exams">Exams</a></div></div>';
    html += '<div class="review-list">';
    ex.questions.forEach((q, i) => {
      const r = view.results[i];
      html += '<section class="review-row ' + (r.ok ? "ok" : "no") + '">';
      html += "<strong>" + (i + 1) + "</strong><div>";
      html += "<h3 style=\"font-size:15px;margin-bottom:8px\">" + esc(q.topicName) + " · " + q.difficulty + " · " + (r.ok ? "Correct" : "Incorrect") + "</h3>";
      html += '<div class="q-stem">' + q.stem + "</div>";
      if (q.type === "mc") {
        html += '<div class="choices">';
        q.choices.forEach((c) => {
          let cls = "choice";
          if (c.key === q.answerKey) cls += " correct";
          else if (c.key === r.user) cls += " wrong";
          html += '<button type="button" disabled class="' + cls + '"><span class="letter">' + c.key + "</span><span>" + c.text + "</span></button>";
        });
        html += "</div>";
      } else {
        html += "<p>Your answer: <strong>" + (r.user == null || String(r.user).trim() === "" ? "(blank)" : esc(r.user)) + "</strong> · Correct answer: " + q.answerDisplay + "</p>";
      }
      html += '<div class="explain" style="margin-top:10px"><div class="fb ' + (r.ok ? "ok" : "no") + "\">Here's the work</div>" + q.explanation + "</div>";
      html += "</div><span></span></section>";
    });
    html += "</div></div>";
    return html;
  }

  function closeModal() {
    const root = $("#modal-root");
    if (root) { root.hidden = true; root.innerHTML = ""; }
  }
  function showModal(opts) {
    const root = $("#modal-root");
    let html = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">';
    html += '<button type="button" class="modal-x" id="modal-x" aria-label="Close">×</button>';
    html += '<h2 id="modal-title">' + esc(opts.title || "") + "</h2>";
    if (opts.body) html += "<p>" + opts.body + "</p>";
    if (opts.input) {
      html += '<input type="' + (opts.input.type || "text") + '" id="modal-input" ' + (opts.input.attrs || "") + ' value="' + esc(opts.input.value || "") + '">';
    }
    html += '<div class="modal-actions">';
    (opts.actions || []).forEach((a, i) => {
      html += '<button type="button" class="' + (a.cls || "btn") + '" data-modal-act="' + i + '">' + esc(a.label) + "</button>";
    });
    html += "</div></div>";
    root.innerHTML = html;
    root.hidden = false;
    $("#modal-x").onclick = closeModal;
    root.onclick = (e) => { if (e.target === root) closeModal(); };
    root.querySelectorAll("[data-modal-act]").forEach((btn) => {
      btn.onclick = () => {
        const i = Number(btn.getAttribute("data-modal-act"));
        const act = opts.actions[i];
        if (act && act.onClick) act.onClick();
      };
    });
    const inp = $("#modal-input");
    if (inp) {
      setTimeout(() => inp.focus(), 0);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && opts.onEnter) opts.onEnter(inp.value);
      });
    }
  }

  function jumpModal() {
    const total = problemTypes().length;
    showModal({
      title: "Jump to a problem",
      body: "Enter a number from 1 to " + total + ".",
      input: { type: "number", attrs: 'min="1" max="' + total + '"', value: "" },
      actions: [
        { label: "Go", cls: "btn btn-accent", onClick: () => {
          const v = Number(($("#modal-input") || {}).value);
          closeModal();
          jumpToNumber(v);
        } }
      ],
      onEnter: (val) => { closeModal(); jumpToNumber(Number(val)); }
    });
  }
  function jumpToNumber(n) {
    const p = problemTypes().find((x) => x.n === n);
    if (!p) return;
    go({ name: "drill", topic: p.topic.id, difficulty: p.difficulty, mode: "topic", question: null, count: 0 });
  }

  function confirmNewExam() {
    if (!state.exam) {
      startExam(false);
      setHash("#/exam");
      render();
      return;
    }
    showModal({
      title: "Start a new exam?",
      body: "Your saved exam in progress will be replaced. Other practice progress is kept.",
      actions: [
        { label: "Start new exam", cls: "btn btn-accent", onClick: () => { closeModal(); startExam(true); setHash("#/exam"); render(); } },
        { label: "Cancel", cls: "btn", onClick: closeModal }
      ]
    });
  }

  function bind() {
    const home = $("#home");
    if (home) home.onclick = (e) => {
      if (view.name === "exam") { e.preventDefault(); saveAndExit(); setHash("#/exams"); render(); }
    };
    const examHome = $("#exam-home");
    if (examHome) examHome.onclick = (e) => { e.preventDefault(); saveAndExit(); setHash("#/exams"); render(); };

    const back = $("#back-home");
    if (back) back.onclick = (e) => { e.preventDefault(); go({ name: "home" }); };

    document.querySelectorAll("[data-level]").forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.getAttribute("data-level"));
        state.selectedLevel = state.selectedLevel === id ? null : id;
        saveState();
        render();
      };
    });
    const sel = $("#topic-select");
    if (sel) sel.onchange = () => { topicFilter = sel.value || "all"; render(); };

    document.querySelectorAll("[data-type-topic]").forEach((btn) => {
      btn.onclick = () => {
        go({
          name: "drill",
          topic: btn.getAttribute("data-type-topic"),
          difficulty: btn.getAttribute("data-type-diff"),
          mode: "topic",
          question: null,
          count: 0
        });
      };
    });
    document.querySelectorAll("[data-drill]").forEach((btn) => {
      btn.onclick = () => {
        go({ name: "drill", topic: view.topic, difficulty: btn.getAttribute("data-drill"), mode: "topic", question: null, count: 0 });
      };
    });
    const leave = $("#leave-drill");
    if (leave) leave.onclick = (e) => {
      e.preventDefault();
      go(view.topic && view.mode !== "queue" && view.fromLesson ? { name: "topic", topic: view.topic } : { name: "bank" });
    };
    document.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.onclick = () => {
        if (view.answered) return;
        gradeCurrent(btn.getAttribute("data-choice"));
        render();
      };
    });
    const check = $("#check-grid");
    if (check) check.onclick = () => {
      const v = ($("#grid") || {}).value || "";
      if (!String(v).trim()) return;
      gradeCurrent(v);
      render();
    };
    const grid = $("#grid");
    wireGridInput(grid);
    if (grid && view.name === "drill" && !view.answered) {
      grid.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); const v = grid.value; if (String(v).trim()) { gradeCurrent(v); render(); } }
      });
      setTimeout(() => grid.focus(), 0);
    }
    if (grid && view.name === "exam") {
      grid.addEventListener("input", () => { state.exam.answers[state.exam.index] = grid.value; saveState(); });
      setTimeout(() => grid.focus(), 0);
    }
    const next = $("#next-q");
    if (next) next.onclick = () => { nextDrill(); setHash(hashFor(view)); render(); };
    const doQ = $("#do-queue");
    if (doQ) doQ.onclick = () => { go({ name: "drill", mode: "queue", question: null, count: 0 }); };
    const startEx = $("#start-exam");
    if (startEx) startEx.onclick = confirmNewExam;
    const resumeBtn = $("#resume-exam");
    if (resumeBtn) resumeBtn.onclick = () => { resumeSavedExam(); setHash("#/exam"); render(); };
    const discardBtn = $("#discard-exam");
    if (discardBtn) discardBtn.onclick = discardExam;
    document.querySelectorAll("[data-exam-choice]").forEach((btn) => {
      btn.onclick = () => {
        state.exam.answers[state.exam.index] = btn.getAttribute("data-exam-choice");
        saveState();
        render();
      };
    });
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.onclick = () => { accumulateTime(); storeExamInput(); state.exam.index = Number(btn.getAttribute("data-jump")); state.exam.lastTick = Date.now(); qmenuOpen = false; saveState(); render(); };
    });
    const prev = $("#exam-prev");
    if (prev) prev.onclick = () => { accumulateTime(); storeExamInput(); if (state.exam.index > 0) state.exam.index--; state.exam.lastTick = Date.now(); saveState(); render(); };
    const nxt = $("#exam-next");
    if (nxt) nxt.onclick = () => { accumulateTime(); storeExamInput(); if (state.exam.index < state.exam.questions.length - 1) state.exam.index++; state.exam.lastTick = Date.now(); saveState(); render(); };
    const flag = $("#exam-flag");
    if (flag) flag.onclick = () => { storeExamInput(); const i = state.exam.index; state.exam.flags[i] = !state.exam.flags[i]; saveState(); render(); };
    const sub = $("#exam-submit");
    if (sub) sub.onclick = () => { if (state.exam && state.exam.testId) submitPracticeModule(false); else submitExam(false); };
    const saveExit = $("#exam-save-exit");
    if (saveExit) saveExit.onclick = () => { saveAndExit(); setHash("#/exams"); render(); };
    const qmenuBtn = $("#exam-qmenu");
    if (qmenuBtn) qmenuBtn.onclick = () => { qmenuOpen = !qmenuOpen; render(); };
    const showCalc = $("#show-calc");
    if (showCalc) showCalc.onclick = () => setCalc(true);

    document.querySelectorAll("[data-start-test]").forEach((btn) => {
      btn.onclick = () => openStartModal(Number(btn.getAttribute("data-start-test")));
    });
    document.querySelectorAll("[data-resume-test]").forEach((btn) => {
      btn.onclick = () => resumePracticeTest(Number(btn.getAttribute("data-resume-test")));
    });
    document.querySelectorAll("[data-pt-menu]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute("data-pt-menu"));
        const st = testStatus(id);
        const existing = document.querySelector(".menu-pop");
        if (existing) existing.remove();
        const menu = document.createElement("div");
        menu.className = "menu-pop";
        menu.style.right = "16px";
        menu.style.bottom = "52px";
        if (st === "in-progress") {
          menu.innerHTML = '<button type="button" data-act="discard">Discard</button>';
        } else {
          menu.innerHTML = '<button type="button" data-act="retake">Retake</button><button type="button" data-act="delete">Delete result</button>';
        }
        btn.parentElement.style.position = "relative";
        btn.parentElement.appendChild(menu);
        menu.querySelectorAll("button").forEach((b) => {
          b.onclick = (ev) => {
            ev.stopPropagation();
            const act = b.getAttribute("data-act");
            menu.remove();
            if (act === "discard") discardPracticeTest(id);
            if (act === "retake") confirmRetake(id);
            if (act === "delete") confirmDeleteResult(id);
          };
        });
        setTimeout(() => {
          const close = () => { menu.remove(); document.removeEventListener("click", close); };
          document.addEventListener("click", close);
        }, 0);
      };
    });
    const toggleAll = $("#toggle-see-all");
    if (toggleAll) toggleAll.onclick = () => { view.showAll = !view.showAll; render(); };
    document.querySelectorAll("[data-reco]").forEach((btn) => {
      btn.onclick = () => {
        const k = btn.getAttribute("data-reco");
        if (k === "problems") view.recoProblems = !view.recoProblems;
        if (k === "topics") view.recoTopics = !view.recoTopics;
        render();
      };
    });
    const similarAll = $("#similar-all-missed");
    if (similarAll) similarAll.onclick = () => {
      const rec = state.practiceTests[String(view.testId || 1)].result;
      const items = allResultQuestions(rec).filter((it) => it.r && !it.r.ok);
      const skills = [];
      items.forEach((it) => { if (it.q.skillId && skills.indexOf(it.q.skillId) < 0) skills.push(it.q.skillId); });
      launchSimilar({ skills: skills, perSkill: 3, back: { name: "results", testId: view.testId, hash: "#/exams/" + (view.testId || 1) + "/results" } });
    };
    const seeSol = $("#see-solution");
    if (seeSol) seeSol.onclick = () => { view.showSolution = !view.showSolution; render(); };
    const solveSim = $("#solve-similar");
    if (solveSim) solveSim.onclick = () => {
      let skillId = null, back = { name: "exams", hash: "#/exams" };
      if (view.name === "review") {
        const rec = state.practiceTests[String(view.testId)].result;
        const item = allResultQuestions(rec).find((it) => it.n === view.qIndex);
        skillId = item && item.q.skillId;
        back = { name: "review", testId: view.testId, hash: "#/exams/" + view.testId + "/review/" + view.qIndex };
      } else if (view.name === "drill" && view.question) {
        skillId = view.question.skillId || null;
        if (!skillId) {
          go({ name: "drill", topic: view.question.topic, difficulty: view.question.difficulty, mode: "topic", question: null, count: view.count || 0 });
          return;
        }
        back = { name: "bank", hash: "#/bank" };
      } else if (view.name === "similar") {
        const q = view.items[view.index];
        skillId = q && q.skillId;
        back = view.back || back;
      }
      if (skillId) launchSimilar({ skills: [skillId], perSkill: 6, back: back });
    };
    const retry = $("#retry-problem");
    if (retry && view.name === "review") retry.onclick = () => {
      const rec = state.practiceTests[String(view.testId)].result;
      const item = allResultQuestions(rec).find((it) => it.n === view.qIndex);
      if (item && item.q.skillId) launchSimilar({ skills: [item.q.skillId], perSkill: 4, back: { name: "review", testId: view.testId, hash: "#/exams/" + view.testId + "/review/" + view.qIndex } });
    };
    const reviewList = $("#review-list");
    if (reviewList) reviewList.onclick = () => {
      if (view.name === "review") go({ name: "results", testId: view.testId, showAll: true });
      else if (view.name === "exam") { qmenuOpen = !qmenuOpen; render(); }
      else if (view.name === "drill") go({ name: "bank" });
    };
    const reviewCalc = $("#review-calc");
    if (reviewCalc) reviewCalc.onclick = () => setCalc($("#desmos-panel").hidden);
    const reviewSheet = $("#review-sheet");
    if (reviewSheet) reviewSheet.onclick = openFormulaSheet;
    const continueM2 = $("#continue-m2");
    if (continueM2) continueM2.onclick = () => startModule2(view.testId);
    const breakSave = $("#break-save");
    if (breakSave) breakSave.onclick = () => { go({ name: "exams" }); };
    const leaveSim = $("#leave-similar");
    if (leaveSim) leaveSim.onclick = (e) => {
      e.preventDefault();
      if (view.back && view.back.name) {
        if (view.back.name === "review") go({ name: "review", testId: view.back.testId || view.testId, qIndex: view.qIndex || 1 });
        else if (view.back.name === "results") go({ name: "results", testId: view.back.testId || view.testId });
        else go({ name: view.back.name });
      } else go({ name: "exams" });
    };
    if (view.name === "similar") {
      document.querySelectorAll(".review-nav a").forEach((a) => {
        a.onclick = (e) => {
          e.preventDefault();
          const prev = a.textContent.indexOf("Prev") >= 0;
          if (prev && view.index > 0) { view.index--; view.answered = false; view.showSolution = false; view.picked = null; view.gridVal = ""; render(); }
          else if (!prev && view.index < view.items.length - 1) { view.index++; view.answered = false; view.showSolution = false; view.picked = null; view.gridVal = ""; render(); }
        };
      });
      document.querySelectorAll("[data-choice]").forEach((btn) => {
        btn.onclick = () => {
          if (view.answered) return;
          gradeSimilar(btn.getAttribute("data-choice"));
          render();
        };
      });
      const checkS = $("#check-grid");
      if (checkS) checkS.onclick = () => {
        const v = ($("#grid") || {}).value || "";
        if (!String(v).trim()) return;
        gradeSimilar(v);
        render();
      };
    }
  }

  function gradeSimilar(user) {
    const q = view.items[view.index];
    if (!q) return;
    let correct;
    if (q.type === "mc") correct = user === q.answerKey;
    else correct = M.sameAnswer(user, q.answer);
    view.answered = true;
    view.wasCorrect = correct;
    view.picked = q.type === "mc" ? user : null;
    view.gridVal = q.type === "grid" ? user : (view.gridVal || "");
    state.similarStats = state.similarStats || { attempted: 0, correct: 0 };
    state.similarStats.attempted++;
    if (correct) {
      state.similarStats.correct++;
      view.correctCount = (view.correctCount || 0) + 1;
    }
    record(q.topic, q.difficulty, correct, false);
    saveState();
  }


  const desmosClose = $("#desmos-close");
  if (desmosClose) desmosClose.onclick = () => setCalc(false);
  initFormulaSheet();

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModal(); closeFormulaSheet(); }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "F" || e.key === "f")) {
      e.preventDefault();
      jumpModal();
    }
  });

  window.addEventListener("hashchange", () => {
    if (applyingHash) return;
    if (view.name === "exam" && state.exam) {
      const next = parseHash();
      if (next.name !== "exam") {
        saveAndExit();
      }
    }
    view = parseHash();
    render();
  });

  window.addEventListener("load", () => {
    if (desmos && $("#desmos-panel") && !$("#desmos-panel").hidden) desmos.resize();
  });

  // On load: keep a paused exam on the dashboard. Only auto-open if it was still running (e.g. a refresh mid-exam).
  if (state.exam) {
    state.exam = ES.migrate(state.exam, Date.now());
    if (!state.exam.paused && ES.isExpired(state.exam, Date.now())) {
      view = { name: "exam" };
      setHash("#/exam");
      render();
      if (state.exam.testId) submitPracticeModule(true);
      else submitExam(true);
    } else if (!state.exam.paused && !ES.isExpired(state.exam, Date.now())) {
      view = { name: "exam" };
      setHash("#/exam");
      render();
    } else {
      const parsed = parseHash();
      view = parsed;
      render();
    }
  } else {
    view = parseHash();
    render();
  }
})();
