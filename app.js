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
    return { topics: {}, queue: [], exams: [], exam: null, selectedLevel: null };
  }
  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE) || "null");
      const s = Object.assign(defaultState(), raw || {});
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
    t.attempted++;
    if (correct) t.correct++;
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
    if (left <= 0 && !state.exam.paused) submitExam(true);
  }
  function startTimer() {
    stopTimer();
    tickClock();
    timerId = setInterval(tickClock, 250);
  }

  function hashFor(v) {
    if (!v || v.name === "home") return "#/";
    if (v.name === "lessons") return "#/lessons";
    if (v.name === "bank") return "#/bank";
    if (v.name === "exams") return "#/exams";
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
    if (p === "exams") return { name: "exams" };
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
        (n === "exams" && (name === "exams" || name === "exam" || name === "exam-review")) ||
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
    const app = $("#app");
    const examing = view.name === "exam";
    setExamMode(examing);
    if (!examing) qmenuOpen = false;
    if (view.name === "home") { setCalc(false); stopTimer(); app.innerHTML = homeHTML(); }
    else if (view.name === "lessons") { setCalc(false); stopTimer(); app.innerHTML = lessonsHTML(); }
    else if (view.name === "bank") { setCalc(false); stopTimer(); app.innerHTML = bankHTML(); }
    else if (view.name === "exams") { setCalc(false); stopTimer(); app.innerHTML = examsHTML(); }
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

  function savedExamCard() {
    if (!state.exam) return "";
    const answered = Object.keys(state.exam.answers).filter((k) => {
      const v = state.exam.answers[k];
      return v != null && String(v).trim() !== "";
    }).length;
    const left = ES.remainingMs(state.exam, Date.now());
    const paused = !!state.exam.paused;
    let html = '<div class="card" id="saved-exam" style="margin-bottom:16px">';
    html += "<h2>Exam saved</h2>";
    html += "<p>Question " + ((state.exam.index || 0) + 1) + " of " + state.exam.questions.length +
      " · " + answered + " answered · " + ES.formatTime(left) + " remaining" + (paused ? " (timer paused)" : "") + ".</p>";
    html += '<div class="q-actions">';
    html += '<button type="button" class="btn btn-accent" id="resume-exam">Resume exam</button>';
    html += '<button type="button" class="btn" id="discard-exam">Discard</button>';
    html += "</div></div>";
    return html;
  }

  function examsHTML() {
    const qn = state.queue.length;
    let html = '<div class="page page-narrow exam-hub">';
    html += '<h1 class="page-title">Exams</h1>';
    html += '<p class="page-lead">A 22-question, 35-minute practice exam. You can save and exit; the timer pauses until you come back.</p>';
    html += savedExamCard();
    html += '<div class="card" id="exam-cta"><h2>Practice exam</h2>';
    html += "<p>22 mixed questions across the 16 topics. Flag items to revisit, and keep the graphing calculator open on the right.</p>";
    html += '<div class="q-actions"><button type="button" class="btn btn-accent" id="start-exam">' + (state.exam ? "Start a new exam" : "Start practice exam") + "</button></div>";
    html += "</div>";
    if (qn) {
      html += '<div class="card"><p>You have <strong>' + qn + "</strong> queued “more like this” question" + (qn === 1 ? "" : "s") + " from topics you missed.</p>";
      html += '<div class="q-actions"><button type="button" class="btn" id="do-queue">Practice missed topics</button></div></div>';
    }
    if (state.exams && state.exams.length) {
      html += '<div class="card"><h2>Past exams</h2><table class="score-table"><thead><tr><th>Date</th><th>Score</th><th></th></tr></thead><tbody>';
      state.exams.slice().reverse().forEach((ex) => {
        html += "<tr><td>" + esc(ex.date) + " Pacific</td><td>" + ex.correct + " / " + ex.total + "</td><td>" + (ex.auto ? "Time ran out" : "") + "</td></tr>";
      });
      html += "</tbody></table></div>";
    }
    html += "</div>";
    return html;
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
    let html = '<div class="q-wrap">';
    html += '<div class="drill-top">';
    html += '<a class="crumb" href="#/bank" id="leave-drill">← Question Bank</a></div>';
    html += '<p class="muted small" style="margin-bottom:8px"><span class="diff-pill ' + q.difficulty + '">' + q.difficulty + "</span> " + esc(q.topicName) + (view.mode === "queue" ? " · more like this" : "") + " · Question " + n + "</p>";
    html += '<div class="q-stem">' + q.stem + "</div>";
    if (q.type === "mc") {
      html += '<div class="choices">';
      q.choices.forEach((c) => {
        let cls = "choice";
        if (view.answered) {
          if (c.key === q.answerKey) cls += " correct";
          else if (c.key === view.picked) cls += " wrong";
        } else if (c.key === view.picked) cls += " selected";
        html += '<button type="button" data-choice="' + c.key + '" class="' + cls + '"' + (view.answered ? " disabled" : "") + ">";
        html += '<span class="letter">' + c.key + "</span><span>" + c.text + "</span></button>";
      });
      html += "</div>";
    } else {
      html += "<p class=\"small muted\">Enter your answer (an integer, a decimal, or a fraction like 3/4).</p>";
      html += '<div class="grid-in"><input type="text" id="grid" inputmode="decimal" autocomplete="off" value="' + esc(view.gridVal || "") + '"' + (view.answered ? " disabled" : "") + ">";
      if (!view.answered) html += '<button type="button" class="btn" id="check-grid">Check</button>';
      html += "</div>";
    }
    if (view.answered) {
      html += '<div class="explain"><div class="fb ' + (view.wasCorrect ? "ok" : "no") + '">' + (view.wasCorrect ? "Correct." : "Not quite.") ;
      if (!view.wasCorrect) html += " The answer is " + q.answerDisplay + ".";
      html += "</div><h3>Here's the work</h3>" + q.explanation + "</div>";
      html += '<div class="q-actions"><button type="button" class="btn btn-accent" id="next-q">' + (view.wasCorrect ? "Next question" : "Try another like this") + "</button></div>";
    } else {
      html += "";
    }
    html += "</div>";
    return html;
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
    const generated = M.generateExam();
    state.exam = ES.createSession(generated, Date.now());
    saveState();
    view = { name: "exam" };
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
    storeExamInput();
    ES.pause(state.exam, Date.now());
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
    html += '<button type="button" class="q-index" id="exam-qmenu">Question ' + (i + 1) + " of " + ex.questions.length + "</button>";
    html += '<button type="button" class="btn btn-sm" id="exam-flag">' + (ex.flags[i] ? "Flagged" : "Flag") + "</button>";
    html += '<div class="exam-spacer"></div>';
    html += '<div class="timer-box' + (left < 60 * 1000 ? " urgent" : left < 5 * 60 * 1000 ? " warn" : "") + '" id="clock">' + ES.formatTime(left) + "</div>";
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
      html += "<p class=\"small muted\">Enter your answer (an integer, a decimal, or a fraction like 3/4).</p>";
      html += '<div class="grid-in"><input type="text" id="grid" inputmode="decimal" autocomplete="off" value="' + esc(current || "") + '"></div>';
    }
    html += '<div class="q-actions">';
    html += '<button type="button" class="btn" id="exam-prev"' + (i === 0 ? " disabled" : "") + ">Back</button>";
    if (i < ex.questions.length - 1) html += '<button type="button" class="btn btn-accent" id="exam-next">Next</button>';
    html += '<button type="button" class="btn" id="exam-submit">Submit exam</button>';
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
      btn.onclick = () => { storeExamInput(); state.exam.index = Number(btn.getAttribute("data-jump")); qmenuOpen = false; saveState(); render(); };
    });
    const prev = $("#exam-prev");
    if (prev) prev.onclick = () => { storeExamInput(); if (state.exam.index > 0) state.exam.index--; saveState(); render(); };
    const nxt = $("#exam-next");
    if (nxt) nxt.onclick = () => { storeExamInput(); if (state.exam.index < state.exam.questions.length - 1) state.exam.index++; saveState(); render(); };
    const flag = $("#exam-flag");
    if (flag) flag.onclick = () => { storeExamInput(); const i = state.exam.index; state.exam.flags[i] = !state.exam.flags[i]; saveState(); render(); };
    const sub = $("#exam-submit");
    if (sub) sub.onclick = () => submitExam(false);
    const saveExit = $("#exam-save-exit");
    if (saveExit) saveExit.onclick = () => { saveAndExit(); setHash("#/exams"); render(); };
    const qmenuBtn = $("#exam-qmenu");
    if (qmenuBtn) qmenuBtn.onclick = () => { qmenuOpen = !qmenuOpen; render(); };
    const showCalc = $("#show-calc");
    if (showCalc) showCalc.onclick = () => setCalc(true);
  }

  const desmosClose = $("#desmos-close");
  if (desmosClose) desmosClose.onclick = () => setCalc(false);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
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
      submitExam(true);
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
