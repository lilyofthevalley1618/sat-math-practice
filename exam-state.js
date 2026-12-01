/* Exam save / pause / resume helpers. Compatible with older in-progress exams. */
(function (root) {
  "use strict";

  var DURATION_MS = 35 * 60 * 1000;

  function createSession(generated, now) {
    now = now == null ? Date.now() : now;
    var durationSec = generated.durationSec || 35 * 60;
    var remainingMs = durationSec * 1000;
    return {
      seed: generated.seed,
      questions: generated.questions,
      answers: {},
      flags: {},
      index: 0,
      durationSec: durationSec,
      remainingMs: remainingMs,
      paused: false,
      endsAt: now + remainingMs
    };
  }

  function remainingMs(exam, now) {
    if (!exam) return 0;
    now = now == null ? Date.now() : now;
    if (exam.paused) return Math.max(0, Number(exam.remainingMs) || 0);
    if (exam.endsAt != null) return Math.max(0, exam.endsAt - now);
    return Math.max(0, Number(exam.remainingMs) || 0);
  }

  function pause(exam, now) {
    if (!exam) return exam;
    now = now == null ? Date.now() : now;
    var left = remainingMs(exam, now);
    exam.paused = true;
    exam.remainingMs = left;
    exam.endsAt = null;
    return exam;
  }

  function resume(exam, now) {
    if (!exam) return exam;
    now = now == null ? Date.now() : now;
    var left = remainingMs(exam, now);
    exam.paused = false;
    exam.remainingMs = left;
    exam.endsAt = now + left;
    return exam;
  }

  function isExpired(exam, now) {
    return remainingMs(exam, now) <= 0;
  }

  // Older sessions only had endsAt and kept ticking after leaving the page.
  function migrate(exam, now) {
    if (!exam) return null;
    now = now == null ? Date.now() : now;
    if (exam.questions == null) exam.questions = [];
    if (exam.answers == null) exam.answers = {};
    if (exam.flags == null) exam.flags = {};
    if (exam.index == null) exam.index = 0;
    if (exam.durationSec == null) exam.durationSec = 35 * 60;
    if (exam.paused == null) {
      if (exam.endsAt != null) {
        var left = exam.endsAt - now;
        exam.remainingMs = Math.max(0, left);
        exam.paused = false;
        if (left <= 0) exam.endsAt = now;
      } else {
        exam.remainingMs = exam.remainingMs != null ? exam.remainingMs : DURATION_MS;
        exam.paused = true;
        exam.endsAt = null;
      }
    } else if (exam.paused) {
      exam.endsAt = null;
      if (exam.remainingMs == null) exam.remainingMs = 0;
    } else if (exam.endsAt == null) {
      exam.endsAt = now + (Number(exam.remainingMs) || 0);
    }
    return exam;
  }

  function snapshot(exam, now) {
    if (!exam) return null;
    now = now == null ? Date.now() : now;
    return {
      seed: exam.seed,
      questions: exam.questions,
      answers: exam.answers,
      flags: exam.flags,
      index: exam.index,
      durationSec: exam.durationSec,
      remainingMs: remainingMs(exam, now),
      paused: !!exam.paused,
      endsAt: exam.paused ? null : exam.endsAt
    };
  }

  function formatTime(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ":" + String(r).padStart(2, "0");
  }


  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }
  function roundTo(n, step) {
    return Math.round(n / step) * step;
  }
  function interpScore(raw, table) {
    if (raw <= table[0][0]) return table[0][1];
    for (var i = 1; i < table.length; i++) {
      if (raw <= table[i][0]) {
        var r0 = table[i - 1][0], s0 = table[i - 1][1];
        var r1 = table[i][0], s1 = table[i][1];
        var t = (raw - r0) / (r1 - r0);
        return s0 + t * (s1 - s0);
      }
    }
    return table[table.length - 1][1];
  }
  var HARD_CURVE = [[0,200],[8,350],[16,470],[22,550],[28,630],[34,710],[40,770],[44,800]];
  var STD_CURVE = [[0,200],[8,330],[16,440],[22,520],[28,580],[34,620],[40,640],[44,650]];

  function estimateScore(m1Correct, m2Correct, kind) {
    var raw = (Number(m1Correct) || 0) + (Number(m2Correct) || 0);
    var table = kind === "hard" ? HARD_CURVE : STD_CURVE;
    return clamp(roundTo(interpScore(raw, table), 10), 200, 800);
  }
  function estimateFromSingle(correct, total) {
    if (!total) return null;
    var scaled = (Number(correct) / Number(total)) * 44;
    return clamp(roundTo(interpScore(scaled, STD_CURVE), 10), 200, 800);
  }
  function predictedRange(scores) {
    var nums = (scores || []).filter(function (s) { return s != null && isFinite(s); });
    if (!nums.length) return null;
    var mean = nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
    var lo = clamp(roundTo(mean - 30, 10), 200, 800);
    var hi = clamp(roundTo(mean + 30, 10), 200, 800);
    if (hi < lo) hi = lo;
    return { lo: lo, hi: hi, mean: roundTo(mean, 10) };
  }
  function gradeQuestion(q, user, sameAnswer) {
    if (user == null || String(user).trim() === "") return false;
    if (q.type === "mc") return user === q.answerKey;
    return sameAnswer(user, q.answer);
  }
  function timeUsedMs(session, now) {
    if (!session) return null;
    var dur = (session.durationSec || 35 * 60) * 1000;
    var left = remainingMs(session, now);
    return Math.max(0, dur - left);
  }

  var ExamState = {
    estimateScore: estimateScore,
    estimateFromSingle: estimateFromSingle,
    predictedRange: predictedRange,
    gradeQuestion: gradeQuestion,
    timeUsedMs: timeUsedMs,

    createSession: createSession,
    remainingMs: remainingMs,
    pause: pause,
    resume: resume,
    isExpired: isExpired,
    migrate: migrate,
    snapshot: snapshot,
    formatTime: formatTime,
    DURATION_MS: DURATION_MS
  };

  if (typeof module !== "undefined" && module.exports) module.exports = ExamState;
  root.ExamState = ExamState;
})(typeof globalThis !== "undefined" ? globalThis : this);
