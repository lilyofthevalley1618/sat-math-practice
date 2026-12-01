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

  var ExamState = {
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
