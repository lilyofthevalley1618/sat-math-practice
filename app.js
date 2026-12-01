/* SAT Math Practice UI. Progress stays in localStorage. */
(function () {
  "use strict";
  const $ = (sel, el) => (el || document).querySelector(sel);
  const STORAGE = "sat-math-practice-v1";
  const M = window.SATMath;

  function defaultState() {
    return { topics: {}, queue: [], exams: [], exam: null };
  }
  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE) || "null");
      return Object.assign(defaultState(), raw || {});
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

  function render() {
    const app = $("#app");
    if (view.name === "home") app.innerHTML = homeHTML();
    else if (view.name === "topic") app.innerHTML = topicHTML();
    else if (view.name === "drill") app.innerHTML = drillHTML();
    else if (view.name === "exam") app.innerHTML = examHTML();
    else if (view.name === "exam-review") app.innerHTML = examReviewHTML();
    else app.innerHTML = homeHTML();
    typeset(app);
    bind();
  }

  function homeHTML() {
    const o = overall();
    const weak = weakTopics();
    const qn = state.queue.length;
    let html = '<section class="card"><h2>Your practice</h2><div class="stats">';
    html += '<div class="stat"><b>' + (o.acc == null ? "—" : pct(o.acc)) + "</b>accuracy</div>";
    html += "<div class=\"stat\"><b>" + o.attempted + "</b>questions tried</div>";
    html += "<div class=\"stat\"><b>" + weak.length + "</b>weak topics</div>";
    html += "</div>";
    if (qn) {
      html += '<p style="margin:.9rem 0 .4rem">You have <strong>' + qn + "</strong> queued “more like this” question" + (qn === 1 ? "" : "s") + " from topics you missed.</p>";
      html += '<div class="row"><button type="button" id="do-queue">Practice missed topics</button></div>';
    }
    if (weak.length) {
      html += '<p class="muted" style="margin:.9rem 0 .2rem">Weak spots (under 70% after at least 3 tries):</p><ul class="weak-list">';
      weak.forEach((w) => {
        html += "<li>" + esc(w.t.name) + " — " + pct(w.acc) + " (" + w.att + " questions)</li>";
      });
      html += "</ul>";
    }
    html += '<div class="row" style="margin-top:1rem"><button type="button" id="start-exam">Timed practice exam</button><span class="muted">22 questions, 35 minutes</span></div>';
    if (state.exams && state.exams.length) {
      const last = state.exams[state.exams.length - 1];
      html += '<p class="muted" style="margin:.8rem 0 0">Last exam: ' + last.correct + " / " + last.total + " (" + last.date + ")</p>";
    }
    html += "</section>";
    html += '<p class="muted">Batch 1 covers 16 high-yield topics with new problems each time. Open a topic to read a short lesson, then drill. The calculator button works on every question.</p>';
    M.DOMAINS.forEach((dom) => {
      html += '<h2 class="domain">' + esc(dom) + "</h2><div class=\"topics\">";
      M.TOPICS.filter((t) => t.domain === dom).forEach((t) => {
        const acc = accuracy(t.id);
        const att = topicStats(t.id).attempted;
        const weakCls = att >= 3 && acc < 0.7 ? " weak" : "";
        html += '<button type="button" class="topic' + weakCls + '" data-topic="' + t.id + '">';
        html += "<h3>" + esc(t.name) + "</h3><small>" + esc(t.blurb) + "</small>";
        html += '<div class="bar"><i style="width:' + (acc == null ? 0 : Math.round(acc * 100)) + '%"></i></div>';
        html += "<small>" + (att ? pct(acc) + " · " + att + " tried" : "Not started") + "</small></button>";
      });
      html += "</div>";
    });
    return html;
  }

  function topicHTML() {
    const t = M.TOPICS.find((x) => x.id === view.topic);
    const lesson = M.LESSONS[t.id];
    const st = topicStats(t.id);
    const acc = accuracy(t.id);
    let html = '<p><button type="button" class="ghost" id="back-home">All topics</button></p>';
    html += '<section class="card"><h2>' + esc(t.name) + "</h2>";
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
    let html = '<p><button type="button" class="ghost" id="leave-drill">Done for now</button></p>';
    html += '<section class="card">';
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
      html += '<p>Enter your answer (an integer, a decimal, or a fraction like 3/4).</p>';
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

  function startExam() {
    const exam = M.generateExam();
    state.exam = {
      seed: exam.seed,
      questions: exam.questions,
      answers: {},
      flags: {},
      index: 0,
      endsAt: Date.now() + exam.durationSec * 1000,
      durationSec: exam.durationSec
    };
    saveState();
    view = { name: "exam" };
    startTimer();
  }

  let timerId = null;
  function startTimer() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      if (!state.exam || view.name !== "exam") { clearInterval(timerId); timerId = null; return; }
      const left = state.exam.endsAt - Date.now();
      const el = $("#clock");
      if (el) {
        el.textContent = formatTime(Math.max(0, left));
        el.classList.toggle("warn", left < 5 * 60 * 1000);
      }
      if (left <= 0) submitExam(true);
    }, 250);
  }
  function formatTime(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + String(r).padStart(2, "0");
  }

  function examHTML() {
    const ex = state.exam;
    if (!ex) return homeHTML();
    const i = ex.index;
    const q = ex.questions[i];
    const left = ex.endsAt - Date.now();
    let html = '<section class="card">';
    html += '<div class="qmeta"><div>Question ' + (i + 1) + " of " + ex.questions.length + " " + diffTag(q.difficulty) + '</div>';
    html += '<div class="timer' + (left < 5 * 60 * 1000 ? " warn" : "") + '" id="clock">' + formatTime(Math.max(0, left)) + "</div></div>";
    html += '<div class="stem">' + q.stem + "</div>";
    const current = ex.answers[i];
    if (q.type === "mc") {
      html += '<div class="opts">';
      q.choices.forEach((c) => {
        html += '<button type="button" data-exam-choice="' + c.key + '" class="' + (current === c.key ? "picked" : "") + '">' + c.key + ". " + c.text + "</button>";
      });
      html += "</div>";
    } else {
      html += '<p>Enter your answer (an integer, a decimal, or a fraction like 3/4).</p>';
      html += '<input type="text" id="grid" inputmode="decimal" autocomplete="off" value="' + esc(current || "") + '">';
    }
    html += '<div class="row" style="margin-top:1rem">';
    html += '<button type="button" class="ghost" id="exam-prev"' + (i === 0 ? " disabled" : "") + ">Previous</button>";
    html += '<button type="button" class="ghost" id="exam-flag">' + (ex.flags[i] ? "Unflag" : "Flag") + "</button>";
    if (i < ex.questions.length - 1) html += '<button type="button" id="exam-next">Next</button>';
    html += '<button type="button" class="alt" id="exam-submit">Submit exam</button>';
    html += "</div>";
    html += '<div class="navdots">';
    ex.questions.forEach((_, k) => {
      let cls = k === i ? " current" : "";
      if (ex.answers[k] != null && String(ex.answers[k]).trim() !== "") cls += " answered";
      if (ex.flags[k]) cls += " flagged";
      html += '<button type="button" data-jump="' + k + '" class="' + cls.trim() + '">' + (k + 1) + "</button>";
    });
    html += "</div></section>";
    return html;
  }

  function storeExamInput() {
    const ex = state.exam;
    if (!ex) return;
    const q = ex.questions[ex.index];
    if (q.type === "grid") {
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
    if (timerId) { clearInterval(timerId); timerId = null; }
    storeExamInput();
    const ex = state.exam;
    if (!ex) return;
    if (!auto) {
      const unanswered = ex.questions.filter((_, i) => ex.answers[i] == null || String(ex.answers[i]).trim() === "").length;
      if (unanswered && !confirm("Submit the exam? " + unanswered + " question" + (unanswered === 1 ? " is" : "s are") + " unanswered.")) {
        startTimer();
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
    let html = '<section class="card"><h2>Exam review</h2>';
    html += '<p class="exam-score">' + rec.correct + " / " + rec.total + "</p>";
    html += '<p class="muted">' + (rec.auto ? "Time ran out. " : "") + rec.date + " Pacific.</p>";
    html += '<div class="row"><button type="button" id="back-home">Back to topics</button></div></section>';
    ex.questions.forEach((q, i) => {
      const r = view.results[i];
      html += '<section class="card review-item">';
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
        html += '<p>Your answer: <strong>' + (r.user == null || String(r.user).trim() === "" ? "(blank)" : esc(r.user)) + "</strong> · Correct answer: " + q.answerDisplay + "</p>";
      }
      html += '<div class="fb ' + (r.ok ? "ok" : "no") + '"><p>Here\'s the work:</p>' + q.explanation + "</div>";
      html += "</section>";
    });
    return html;
  }

  function bind() {
    const home = $("#home");
    if (home) home.onclick = (e) => { e.preventDefault(); if (view.name === "exam") storeExamInput(); if (view.name === "exam" && !confirm("Leave the exam? Your answers are saved and you can come back until time runs out.")) return; view = { name: "home" }; render(); };
    const back = $("#back-home");
    if (back) back.onclick = () => { view = { name: "home" }; render(); };
    document.querySelectorAll("[data-topic]").forEach((btn) => {
      btn.onclick = () => { view = { name: "topic", topic: btn.getAttribute("data-topic") }; render(); };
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
      if (state.exam && Date.now() < state.exam.endsAt) {
        if (confirm("You have an exam in progress. Resume it?")) { view = { name: "exam" }; startTimer(); render(); return; }
      }
      startExam();
      render();
    };
    document.querySelectorAll("[data-exam-choice]").forEach((btn) => {
      btn.onclick = () => {
        state.exam.answers[state.exam.index] = btn.getAttribute("data-exam-choice");
        saveState();
        render();
      };
    });
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.onclick = () => { storeExamInput(); state.exam.index = Number(btn.getAttribute("data-jump")); saveState(); render(); };
    });
    const prev = $("#exam-prev");
    if (prev) prev.onclick = () => { storeExamInput(); if (state.exam.index > 0) state.exam.index--; saveState(); render(); };
    const nxt = $("#exam-next");
    if (nxt) nxt.onclick = () => { storeExamInput(); if (state.exam.index < state.exam.questions.length - 1) state.exam.index++; saveState(); render(); };
    const flag = $("#exam-flag");
    if (flag) flag.onclick = () => { storeExamInput(); const i = state.exam.index; state.exam.flags[i] = !state.exam.flags[i]; saveState(); render(); };
    const sub = $("#exam-submit");
    if (sub) sub.onclick = () => submitExam(false);
    if (view.name === "exam") startTimer();
  }

  function setCalc(open) {
    const panel = $("#desmos-panel");
    const btn = $("#calc-toggle");
    if (open) {
      panel.hidden = false;
      document.body.classList.add("calc-open");
      btn.setAttribute("aria-expanded", "true");
      if (!desmos && window.Desmos) {
        desmos = window.Desmos.GraphingCalculator($("#desmos-calc"), {
          keypad: true,
          expressions: true,
          settingsMenu: true,
          zoomButtons: true,
          expressionsTopbar: true
        });
      }
    } else {
      panel.hidden = true;
      document.body.classList.remove("calc-open");
      btn.setAttribute("aria-expanded", "false");
    }
  }

  $("#calc-toggle").onclick = () => setCalc($("#desmos-panel").hidden);
  $("#desmos-close").onclick = () => setCalc(false);

  if (state.exam && Date.now() < state.exam.endsAt) {
    view = { name: "exam" };
  } else if (state.exam && Date.now() >= state.exam.endsAt) {
    view = { name: "exam" };
    render();
    submitExam(true);
    return;
  }
  render();
})();
