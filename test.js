/* Node checks for SAT Math Practice generators. */
const assert = require("assert");
const SATMath = require("./generators.js");

const DIFFS = ["easy", "medium", "hard"];
const PER = 40;
let failed = 0;
let generated = 0;
const errors = [];

function fail(msg) {
  failed++;
  errors.push(msg);
}

for (const topic of SATMath.TOPICS) {
  for (const diff of DIFFS) {
    for (let i = 0; i < PER; i++) {
      const seed = (i + 1) * 9973 + topic.id.length * 17 + DIFFS.indexOf(diff) * 101;
      let q;
      try {
        q = SATMath.generate(topic.id, diff, seed);
        generated++;
      } catch (e) {
        fail(topic.id + "/" + diff + " seed " + seed + ": threw " + e.message);
        continue;
      }
      const bad = SATMath.looksBad(q);
      if (bad) fail(topic.id + "/" + diff + " seed " + seed + ": " + bad + " id=" + q.id);
      const blob = JSON.stringify(q);
      if (/NaN|undefined|Infinity/.test(blob)) {
        fail(topic.id + "/" + diff + " seed " + seed + ": NaN/undefined/Infinity in output");
      }
      if (q.type === "mc") {
        const hit = q.choices.find((c) => c.key === q.answerKey);
        if (!hit) fail(topic.id + "/" + diff + " seed " + seed + ": answer not among choices");
        else if (q.answerValue != null && String(hit.value) !== String(q.answerValue) && !SATMath.sameAnswer(hit.value, q.answerValue)) {
          fail(topic.id + "/" + diff + " seed " + seed + ": choice value " + hit.value + " != " + q.answerValue);
        }
        const texts = q.choices.map((c) => String(c.text));
        if (new Set(texts).size !== 4) fail(topic.id + "/" + diff + " seed " + seed + ": duplicate choice text");
      } else if (q.type === "grid") {
        const n = SATMath.parseNum(q.answer);
        if (n == null || !Number.isFinite(n)) fail(topic.id + "/" + diff + " seed " + seed + ": bad grid answer " + q.answer);
        if (Math.abs(n) > 1e6) fail(topic.id + "/" + diff + " seed " + seed + ": huge grid answer " + q.answer);
      }
      assert.strictEqual(q.topic, topic.id);
      assert.strictEqual(q.difficulty, diff);
    }
  }
}

// Exams
for (let i = 0; i < 8; i++) {
  const exam = SATMath.generateExam(1000 + i * 13);
  assert.strictEqual(exam.questions.length, 22);
  assert.strictEqual(exam.durationSec, 35 * 60);
  const topics = new Set(exam.questions.map((q) => q.topic));
  if (topics.size < 12) fail("exam " + i + " covered only " + topics.size + " topics");
  for (const q of exam.questions) {
    const bad = SATMath.looksBad(q);
    if (bad) fail("exam " + i + " " + q.id + ": " + bad);
    generated++;
  }
}

// sameAnswer checks
assert.strictEqual(SATMath.sameAnswer("3/4", "0.75"), true);
assert.strictEqual(SATMath.sameAnswer("2", "2.0"), true);
assert.strictEqual(SATMath.sameAnswer("-3", "-3"), true);
assert.strictEqual(SATMath.sameAnswer("1/2", "2/4"), true);
assert.strictEqual(SATMath.sameAnswer("5", "6"), false);
assert.strictEqual(SATMath.sameAnswer("", "1"), false);

if (SATMath.TOPICS.length !== 16) fail("expected 16 topics, got " + SATMath.TOPICS.length);
if (SATMath.DOMAINS.length !== 4) fail("expected 4 domains");
for (const t of SATMath.TOPICS) {
  if (!SATMath.LESSONS[t.id]) fail("missing lesson for " + t.id);
}


const ExamState = require("./exam-state.js");

function examSaveResumeTests() {
  const generated = SATMath.generateExam(42);
  const t0 = 1_000_000;
  const session = ExamState.createSession(generated, t0);
  assert.strictEqual(session.questions.length, 22);
  assert.strictEqual(session.paused, false);
  assert.strictEqual(ExamState.remainingMs(session, t0), 35 * 60 * 1000);
  assert.strictEqual(ExamState.formatTime(35 * 60 * 1000), "35:00");

  session.answers[0] = "A";
  session.flags[3] = true;
  session.index = 4;
  const after10s = ExamState.remainingMs(session, t0 + 10_000);
  assert.strictEqual(after10s, 35 * 60 * 1000 - 10_000);

  ExamState.pause(session, t0 + 10_000);
  assert.strictEqual(session.paused, true);
  assert.strictEqual(session.endsAt, null);
  assert.strictEqual(session.answers[0], "A");
  assert.strictEqual(session.flags[3], true);
  assert.strictEqual(session.index, 4);
  // Timer must not tick while exited.
  const stillPaused = ExamState.remainingMs(session, t0 + 10_000 + 5 * 60 * 1000);
  assert.strictEqual(stillPaused, after10s);

  const snap = JSON.parse(JSON.stringify(ExamState.snapshot(session, t0 + 10_000 + 5 * 60 * 1000)));
  assert.strictEqual(snap.paused, true);
  assert.strictEqual(snap.remainingMs, after10s);
  assert.strictEqual(snap.answers["0"] || snap.answers[0], "A");

  const restored = ExamState.migrate(snap, t0 + 20 * 60 * 1000);
  assert.strictEqual(ExamState.remainingMs(restored, t0 + 20 * 60 * 1000), after10s);
  ExamState.resume(restored, t0 + 20 * 60 * 1000);
  assert.strictEqual(restored.paused, false);
  assert.strictEqual(restored.endsAt, t0 + 20 * 60 * 1000 + after10s);
  assert.strictEqual(ExamState.remainingMs(restored, t0 + 20 * 60 * 1000 + 2_000), after10s - 2_000);

  // Old running exam (endsAt only) still has time left.
  const oldLive = ExamState.migrate({ questions: generated.questions, answers: { 1: "B" }, flags: {}, index: 2, endsAt: t0 + 12 * 60 * 1000 }, t0);
  assert.strictEqual(oldLive.paused, false);
  assert.strictEqual(ExamState.remainingMs(oldLive, t0), 12 * 60 * 1000);
  assert.strictEqual(oldLive.answers[1], "B");

  // Old running exam whose time already ran out.
  const oldDead = ExamState.migrate({ questions: generated.questions, answers: {}, flags: {}, index: 0, endsAt: t0 - 1000 }, t0);
  assert.strictEqual(ExamState.isExpired(oldDead, t0), true);
  assert.strictEqual(ExamState.remainingMs(oldDead, t0), 0);
}

try {
  examSaveResumeTests();
} catch (e) {
  fail("exam save/resume: " + (e && e.message ? e.message : e));
}

if (failed) {
  console.error("FAILED " + failed + " checks after " + generated + " questions");
  const shown = errors.slice(0, 25);
  shown.forEach((e) => console.error(" - " + e));
  if (errors.length > 25) console.error(" ... and " + (errors.length - 25) + " more");
  process.exit(1);
}
console.log("OK: " + generated + " questions across " + SATMath.TOPICS.length + " topics, 8 exams, no NaN, answers valid. Exam save/resume/pause checks passed.");
