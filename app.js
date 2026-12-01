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

  function topicStats(id) {
    return state.topics[id] || { attempted: 0, correct: 0 };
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
  function diffTag(d) {
    const cls = d === "hard" ? "hard" : d === "easy" ? "easy" : "med";
    return '<span class="tag ' + cls + '">' + d + "</span>";
  }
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

  function setExamMode(on) {
    document.body.classList.toggle("exam-mode", !!on);
  }
  function setCalc(open) {
    const panel = $("#desmos-panel");
    const btn = $("#calc-toggle");
    if (open) {
      panel.hidden = false;
      document.body.classList.add("with-calc");
      if (btn) btn.setAttribute("aria-expanded", "true");
      if (!desmos && window.Desmos) {
        desmos = window.Desmos.GraphingCalculator($("#desmos-calc"), {
          keypad: true,
          expressions: true,
          settingsMenu: true,
          zoomButtons: true,
          expressionsTopbar: true
        });
      } else if (desmos) {
        desmos.resize();
      }
    } else {
      panel.hidden = true;
      document.body.classList.remove("with-calc");
      if (btn) btn.setAttribute("aria-expanded", "false");
    }
  }

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }
  function tickClock() {
    const el = $("#clock");
    if (!state.exam || !el) return;
    const left = ES.remainingMs(state.exam, Date.now());
    el.textContent = ES.formatTime(left);
    el.classList.toggle("warn", left < 5 * 60 * 1000);
    if (left <= 0 && !state.exam.paused) submitExam(true);
  }
  function startTimer() {
    stopTimer();
    tickClock();
    timerId = setInterval(tickClock, 250);
  }

  function render() {
    const app = $("#app");
    const examing = view.name === "exam";
    setExamMode(examing);
    if (!examing) qmenuOpen = false;
    if (view.name === "home") { setCalc(false); stopTimer(); app.innerHTML = homeHTML(); }
    else if (view.name === "topic") { setCalc(false); stopTimer(); app.innerHTML = topicHTML(); }
    else if (view.name === "drill") { setCalc(true); stopTimer(); app.innerHTML = drillHTML(); }
    else if (view.name === "exam") { setCalc(true); app.innerHTML = examHTML(); }
    else if (view.name === "exam-review") { setCalc(false); stopTimer(); app.innerHTML = examReviewHTML(); }
    else { setCalc(false); app.innerHTML = homeHTML(); }
    typeset(app);
    bind();
    if (view.name === "exam" && state.exam && !state.exam.paused) startTimer();
  }

  function savedExamCard() {
    if (!state.exam) return "";
    const answered = Object.keys(state.exam.answers).filter((k) => {
      const v = state.exam.answers[k];
      return v != null && String(v).trim() !== "";
    }).length;
    const left = ES.remainingMs(state.exam, Date.now());
    const paused = !!state.exam.paused;
    let html = '<section class="panel saved-exam" id="saved-exam">';
    html += "<h2>Exam saved</h2>";
    html += "<p>Question " + ((state.exam.index || 0) + 1) + " of " + state.exam.questions.length +
      " · " + answered + " answered · " + ES.formatTime(left) + " remaining" + (paused ? " (timer paused)" : "") + ".</p>";
    html += '<div class="row">';
    html += '<button type="button" id="resume-exam">Resume exam</button>';
    html += '<button type="button" class="ghost" id="discard-exam">Discard</button>';
    html += "</div></section>";
    return html;
  }

  function homeHTML() {
    const o = overall();
    const weak = weakTopics();
    const qn = state.queue.length;
    const rec = recommendedDiffs();
    let html = '<section class="hero"><h1>Practice SAT Math at your pace</h1>';
    html += "<p>Pick a score range, then drill numbered problem types. Missed questions come back as new variants. A graphing calculator sits beside every problem.</p>";
    html += '<div class="stats">';
    html += '<div class="stat"><b>' + (o.acc == null ? "—" : pct(o.acc)) + "</b>accuracy</div>";
    html += "<div class=\"stat\"><b>" + o.attempted + "</b>questions tried</div>";
    html += "<div class=\"stat\"><b>" + weak.length + "</b>weak topics</div>";
    html += "</div></section>";
    html += savedExamCard();
    if (qn) {
      html += '<section class="panel"><p style="margin:0 0 .6rem">You have <strong>' + qn + "</strong> queued “more like this” question" + (qn === 1 ? "" : "s") + " from topics you missed.</p>";
      html += '<button type="button" id="do-queue">Practice missed topics</button></section>';
    }
    if (weak.length) {
      html += '<section class="panel"><h2>Weak spots</h2><p class="muted">Under 70% after at least 3 tries.</p><ul class="weak-list">';
      weak.forEach((w) => {
        html += "<li>" + esc(w.t.name) + " — " + pct(w.acc) + " (" + w.att + " questions)</li>";
      });
      html += "</ul></section>";
    }
    html += '<div class="section-head" id="levels"><h2>Levels by score range</h2>';
    if (state.selectedLevel) html += '<button type="button" class="ghost" id="clear-level">Show all types</button>';
    html += "</div><div class=\"levels\">";
    LEVELS.forEach((lv) => {
      html += '<button type="button" class="level' + (state.selectedLevel === lv.id ? " selected" : "") + '" data-level="' + lv.id + '">';
      html += '<span class="lnum">Level ' + lv.id + "</span><h3>" + esc(lv.name) + "</h3>";
      html += '<span class="range">' + lv.lo + "–" + lv.hi + "</span></button>";
    });
    html += "</div>";
    html += '<div class="section-head" id="types"><h2>Problem types</h2>';
    html += '<div class="legend"><span><i class="swatch easy"></i>Easy</span><span><i class="swatch medium"></i>Medium</span><span><i class="swatch hard"></i>Hard</span></div></div>';
    if (rec) {
      const lv = levelById(state.selectedLevel);
      html += "<p class=\"muted\">Showing types that fit " + esc(lv.name) + " (" + lv.lo + "–" + lv.hi + "). Other types are faded but still open.</p>";
    }
    M.DOMAINS.forEach((dom) => {
      html += '<h3 class="domain">' + esc(dom) + "</h3><div class=\"type-grid\">";
      problemTypes().filter((p) => p.topic.domain === dom).forEach((p) => {
        const dim = rec && rec.indexOf(p.difficulty) < 0 ? " dim" : "";
        html += '<button type="button" class="type-card ' + p.difficulty + dim + '" data-type-topic="' + p.topic.id + '" data-type-diff="' + p.difficulty + '">';
        html += '<span class="num">' + p.n + "</span><span><h3>" + esc(p.topic.name) + "</h3><small>" + p.difficulty + "</small></span></button>";
      });
      html += "</div>";
    });
    html += '<section class="panel" style="margin-top:1.4rem" id="exam-cta"><h2>Practice exam</h2>';
    html += "<p>22 mixed questions, 35 minutes. You can save and exit; the timer pauses until you come back.</p>";
    html += '<div class="row"><button type="button" id="start-exam">' + (state.exam ? "Start a new exam" : "Start practice exam") + "</button></div>";
    if (state.exams && state.exams.length) {
      const last = state.exams[state.exams.length - 1];
      html += '<p class="muted" style="margin:.8rem 0 0">Last finished exam: ' + last.correct + " / " + last.total + " (" + last.date + ")</p>";
    }
    html += "</section>";
    return html;
  }

  function topicHTML() {
    const t = M.TOPICS.find((x) => x.id === view.topic);
    const lesson = M.LESSONS[t.id];
    const st = topicStats(t.id);
    const acc = accuracy(t.id);
    let html = '<p><button type="button" class="ghost" id="back-home">All problem types</button></p>';
    html += '<section class="panel"><h2>' + esc(t.name) + "</h2>";
    html += '<p class="muted">' + esc(t.domain) + (st.attempted ? " · " + pct(acc) + " on " + st.attempted + " questions" : " · not started yet") + "</p>";
    html += '<div class="lesson"><h3>Lesson</h3>' + lesson.body + "</div>";
    html += '<div class="row">';
    html += '<button type="button" data-drill="mixed">Practice mixed</button>';
    html += '<button type="button" class="alt" data-drill="easy">Easy</button>';
    html += '<button type="button" class="alt" data-drill="medium">Medium</button>';
    html += '<button type="button" class="alt" data-drill="hard">Hard</button>';
    html += "</div></section>";
    return html;
  }

  function ensureQuestion() {
    if (view.question) return;
    const seed = ((Math.random() * 0x7fffffff) | 0) + 1;
    let topic = view.topic, diff = view.difficulty || "mixed";
    if (view.mode === "queue") {
      const item = state.queue[0];
      if (!item) { view = { name: "home" }; return; }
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
    if (view.name !== "drill") return homeHTML();
    const q = view.question;
    const n = (view.count || 0) + 1;
    let html = '<p><button type="button" class="ghost" id="leave-drill">Back</button></p>';
    html += '<section class="panel">';
    html += '<div class="qmeta"><div>' + diffTag(q.difficulty) + '<span class="muted">' + esc(q.topicName) + (view.mode === "queue" ? " · more like this" : "") + "</span></div>";
    html += '<div class="muted">Question ' + n + "</div></div>";
    html += '<div class="stem">' + q.stem + "</div>";
    if (q.type === "mc") {
      html += '<div class="opts">';
      q.choices.forEach((c) => {
        let cls = "";
        if (view.answered) {
          if (c.key === q.answerKey) cls = "ok";
          else if (c.key === view.picked) cls = "no";
        }
        html += '<button type="button" data-choice="' + c.key + '" class="' + cls + '"' + (view.answered ? " disabled" : "") + ">" + c.key + ". " + c.text + "</button>";
      });
      html += "</div>";
    } else {
      html += "<p>Enter your answer (an integer, a decimal, or a fraction like 3/4).</p>";
      html += '<input type="text" id="grid" inputmode="decimal" autocomplete="off" value="' + esc(view.gridVal || "") + '"' + (view.answered ? " disabled" : "") + ">";
      if (!view.answered) html += '<div class="row" style="margin-top:.7rem"><button type="button" id="check-grid">Check</button></div>';
    }
    if (view.answered) {
      html += '<div class="fb ' + (view.wasCorrect ? "ok" : "no") + '"><strong>' + (view.wasCorrect ? "Correct." : "Not quite.") + "</strong>";
      if (!view.wasCorrect) html += " The answer is " + q.answerDisplay + ".";
      html += "<p>Here's the work:</p>" + q.explanation + "</div>";
      html += '<div class="row" style="margin-top:.8rem"><button type="button" id="next-q">' + (view.wasCorrect ? "Next question" : "Try another like this") + "</button></div>";
    }
    html += "</section>";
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
      view = { name: "home" };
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
    view = { name: "home" };
  }
  function discardExam() {
    if (!confirm("Discard this saved exam? Your answers from this exam will be lost. Other practice progress is kept.")) return;
    state.exam = null;
    saveState();
    render();
  }

  function examHTML() {
    const ex = state.exam;
    if (!ex) return homeHTML();
    const i = ex.index;
    const q = ex.questions[i];
    const left = ES.remainingMs(ex, Date.now());
    const current = ex.answers[i];
    let html = '<div class="exam-bar">';
    html += '<div class="exam-bar-left"><button type="button" id="exam-qmenu">Question ' + (i + 1) + " of " + ex.questions.length + "</button></div>";
    html += '<div class="exam-bar-right">';
    html += '<button type="button" id="exam-flag" class="' + (ex.flags[i] ? "on" : "") + '">' + (ex.flags[i] ? "Flagged" : "Flag for review") + "</button>";
    html += '<div class="timer' + (left < 5 * 60 * 1000 ? " warn" : "") + '" id="clock">' + ES.formatTime(left) + "</div>";
    html += '<button type="button" id="exam-save-exit">Save &amp; Exit</button>';
    html += "</div></div>";
    html += '<div class="qmenu' + (qmenuOpen ? " open" : "") + '" id="qmenu"><h3>Question navigator</h3><div class="navdots">';
    ex.questions.forEach((_, k) => {
      let cls = k === i ? " current" : "";
      if (ex.answers[k] != null && String(ex.answers[k]).trim() !== "") cls += " answered";
      if (ex.flags[k]) cls += " flagged";
      html += '<button type="button" data-jump="' + k + '" class="' + cls.trim() + '">' + (k + 1) + "</button>";
    });
    html += "</div></div>";
    html += '<section class="panel" style="margin:1rem;">';
    html += '<div class="qmeta"><div>' + diffTag(q.difficulty) + '<span class="muted">' + esc(q.topicName) + "</span></div></div>";
    html += '<div class="stem">' + q.stem + "</div>";
    if (q.type === "mc") {
      html += '<div class="opts">';
      q.choices.forEach((c) => {
        html += '<button type="button" data-exam-choice="' + c.key + '" class="' + (current === c.key ? "picked" : "") + '">' + c.key + ". " + c.text + "</button>";
      });
      html += "</div>";
    } else {
      html += "<p>Enter your answer (an integer, a decimal, or a fraction like 3/4).</p>";
      html += '<input type="text" id="grid" inputmode="decimal" autocomplete="off" value="' + esc(current || "") + '">';
    }
    html += "</section>";
    html += '<div class="exam-foot">';
    html += '<button type="button" class="ghost" id="exam-prev"' + (i === 0 ? " disabled" : "") + ">Back</button>";
    html += "<div class=\"row\">";
    if (i < ex.questions.length - 1) html += '<button type="button" id="exam-next">Next</button>';
    html += '<button type="button" class="alt" id="exam-submit">Submit exam</button>';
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
    if (!auto) {
      const unanswered = ex.questions.filter((_, i) => ex.answers[i] == null || String(ex.answers[i]).trim() === "").length;
      if (unanswered && !confirm("Submit the exam? " + unanswered + " question" + (unanswered === 1 ? " is" : "s are") + " unanswered.")) {
        if (!ex.paused) startTimer();
        return;
      }
    }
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
    render();
  }

  function examReviewHTML() {
    const ex = view.exam;
    const rec = view.rec;
    let html = '<section class="panel"><h2>Exam review</h2>';
    html += '<p class="exam-score">' + rec.correct + " / " + rec.total + "</p>";
    html += '<p class="muted">' + (rec.auto ? "Time ran out. " : "") + rec.date + " Pacific.</p>";
    html += '<div class="row"><button type="button" id="back-home">Back to practice</button></div></section>';
    ex.questions.forEach((q, i) => {
      const r = view.results[i];
      html += '<section class="panel review-item">';
      html += "<h3>Question " + (i + 1) + " · " + esc(q.topicName) + " " + diffTag(q.difficulty) + " · " + (r.ok ? "Correct" : "Incorrect") + "</h3>";
      html += '<div class="stem">' + q.stem + "</div>";
      if (q.type === "mc") {
        html += '<div class="opts">';
        q.choices.forEach((c) => {
          let cls = "";
          if (c.key === q.answerKey) cls = "ok";
          else if (c.key === r.user) cls = "no";
          html += '<button type="button" disabled class="' + cls + '">' + c.key + ". " + c.text + "</button>";
        });
        html += "</div>";
      } else {
        html += "<p>Your answer: <strong>" + (r.user == null || String(r.user).trim() === "" ? "(blank)" : esc(r.user)) + "</strong> · Correct answer: " + q.answerDisplay + "</p>";
      }
      html += '<div class="fb ' + (r.ok ? "ok" : "no") + '"><p>Here\'s the work:</p>' + q.explanation + "</div>";
      html += "</section>";
    });
    return html;
  }

  function goHome(e) {
    if (e) e.preventDefault();
    if (view.name === "exam") {
      saveAndExit();
      render();
      return;
    }
    view = { name: "home" };
    render();
  }

  function bind() {
    const home = $("#home");
    if (home) home.onclick = goHome;
    const back = $("#back-home");
    if (back) back.onclick = () => { view = { name: "home" }; render(); };
    const navExam = $("#nav-exam");
    if (navExam) navExam.onclick = () => {
      if (view.name === "exam") return;
      const el = $("#exam-cta") || $("#saved-exam");
      if (view.name !== "home") { view = { name: "home" }; render(); }
      const target = $("#saved-exam") || $("#exam-cta");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    document.querySelectorAll("[data-level]").forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.getAttribute("data-level"));
        state.selectedLevel = state.selectedLevel === id ? null : id;
        saveState();
        render();
      };
    });
    const clearLv = $("#clear-level");
    if (clearLv) clearLv.onclick = () => { state.selectedLevel = null; saveState(); render(); };
    document.querySelectorAll("[data-type-topic]").forEach((btn) => {
      btn.onclick = () => {
        view = {
          name: "drill",
          topic: btn.getAttribute("data-type-topic"),
          difficulty: btn.getAttribute("data-type-diff"),
          mode: "topic",
          question: null,
          count: 0
        };
        render();
      };
    });
    document.querySelectorAll("[data-drill]").forEach((btn) => {
      btn.onclick = () => {
        view = { name: "drill", topic: view.topic, difficulty: btn.getAttribute("data-drill"), mode: "topic", question: null, count: 0 };
        render();
      };
    });
    const leave = $("#leave-drill");
    if (leave) leave.onclick = () => { view = view.topic ? { name: "topic", topic: view.topic } : { name: "home" }; render(); };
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
    if (next) next.onclick = () => { nextDrill(); render(); };
    const doQ = $("#do-queue");
    if (doQ) doQ.onclick = () => {
      view = { name: "drill", mode: "queue", question: null, count: 0 };
      render();
    };
    const startEx = $("#start-exam");
    if (startEx) startEx.onclick = () => {
      if (state.exam) {
        if (!confirm("Start a new exam? Your saved exam in progress will be replaced. Other practice progress is kept.")) return;
        startExam(true);
      } else startExam(false);
      render();
    };
    const resumeBtn = $("#resume-exam");
    if (resumeBtn) resumeBtn.onclick = () => { resumeSavedExam(); render(); };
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
    if (saveExit) saveExit.onclick = () => { saveAndExit(); render(); };
    const qmenuBtn = $("#exam-qmenu");
    if (qmenuBtn) qmenuBtn.onclick = () => { qmenuOpen = !qmenuOpen; const m = $("#qmenu"); if (m) m.classList.toggle("open", qmenuOpen); };
  }

  $("#calc-toggle").onclick = () => setCalc($("#desmos-panel").hidden);
  $("#desmos-close").onclick = () => setCalc(false);

  // On load: keep a paused exam on the dashboard. Only auto-open if it was still running (e.g. a refresh mid-exam).
  if (state.exam) {
    state.exam = ES.migrate(state.exam, Date.now());
    if (!state.exam.paused && ES.isExpired(state.exam, Date.now())) {
      view = { name: "exam" };
      render();
      submitExam(true);
    } else if (!state.exam.paused && !ES.isExpired(state.exam, Date.now())) {
      view = { name: "exam" };
      render();
    } else {
      render();
    }
  } else {
    render();
  }
})();
