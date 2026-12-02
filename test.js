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


function practiceTestSuite() {
  const m1 = SATMath.generatePracticeModule(1, 1, "standard");
  const m2h = SATMath.generatePracticeModule(1, 2, "hard");
  const m2s = SATMath.generatePracticeModule(1, 2, "standard");
  [m1, m2h, m2s].forEach((mod, i) => {
    const name = ["PT1 M1", "PT1 M2 hard", "PT1 M2 standard"][i];
    if (!mod || !mod.questions || mod.questions.length !== 22) {
      fail(name + " did not generate 22 questions");
      return;
    }
    generated += mod.questions.length;
    mod.questions.forEach((q, idx) => {
      const bad = SATMath.looksBad(q);
      if (bad) fail(name + " Q" + (idx + 1) + ": " + bad);
    });
  });

  function expectAns(mod, n, expected, label) {
    const q = mod.questions[n - 1];
    if (!q) { fail(label + " missing"); return; }
    const val = q.answerValue != null ? q.answerValue : q.answer;
    if (!SATMath.sameAnswer(val, expected) && String(val) !== String(expected) && String(q.answerDisplay || "").indexOf(String(expected)) < 0) {
      fail(label + " expected " + expected + " got " + val + " (" + q.answer + ")");
    }
  }

  expectAns(m1, 1, 16, "PT1 M1 Q1 ratio");
  expectAns(m1, 2, 19, "PT1 M1 Q2 remaining");
  expectAns(m1, 11, 28, "PT1 M1 Q11 kx");
  expectAns(m1, 13, 91, "PT1 M1 Q13 area");
  expectAns(m1, 14, "1/5", "PT1 M1 Q14 perp slope");
  expectAns(m1, 20, 24, "PT1 M1 Q20 similar");
  expectAns(m1, 22, 9, "PT1 M1 Q22 linear");
  expectAns(m2h, 1, 120, "PT1 M2 Q1 cubic sum");
  expectAns(m2h, 2, 450, "PT1 M2 Q2 sampling");
  expectAns(m2h, 5, 114, "PT1 M2 Q5 before-time");
  expectAns(m2h, 12, 14, "PT1 M2 Q12 shift");
  expectAns(m2h, 17, 20, "PT1 M2 Q17 slope");
  expectAns(m2h, 18, 5, "PT1 M2 Q18 triangle-in-triangle");
  expectAns(m2h, 19, 16, "PT1 M2 Q19 regression");
  expectAns(m2h, 20, 5, "PT1 M2 Q20 factor j+k");
  expectAns(m2h, 22, 144, "PT1 M2 Q22 volume");

  const weak = m2h.questions.map((q, i) => q.flagWeak ? i + 1 : null).filter(Boolean);
  const wantWeak = [5, 10, 11, 13, 17, 18, 19, 22];
  if (JSON.stringify(weak) !== JSON.stringify(wantWeak)) fail("flagWeak questions were " + weak + " expected " + wantWeak);

  if (SATMath.HARD_THRESHOLD !== 15) fail("HARD_THRESHOLD should be 15");
  if (SATMath.PRACTICE_TEST_COUNT !== 4) fail("PRACTICE_TEST_COUNT should be 4");

  const pt2m1 = SATMath.generatePracticeModule(2, 1, "standard");
  const pt3m2 = SATMath.generatePracticeModule(3, 2, "hard");
  if (!pt2m1.questions || pt2m1.questions.length !== 22) fail("PT2 M1 should have 22 questions");
  else generated += pt2m1.questions.length;
  if (!pt3m2.questions || pt3m2.questions.length !== 22) fail("PT3 M2 hard should have 22 questions");
  else generated += pt3m2.questions.length;
  if (pt2m1.questions[0] && m1.questions[0] && pt2m1.questions[0].stem === m1.questions[0].stem) {
    fail("PT2 Module 1 should not reuse PT1 wording");
  }

  const sim = SATMath.generateSimilarSet("slope-raw-scaled", 6, 4242);
  if (!sim || sim.length !== 6) fail("similar set should have 6 items");
  else {
    generated += sim.length;
    const official = String(m2h.questions[16].answer);
    const varied = sim.some((q) => String(q.answer) !== official);
    if (!varied) fail("similar slope-raw-scaled answers should vary from the official item");
  }
  const simTri = SATMath.generateSimilarSet("triangle-in-triangle", 4, 77);
  if (simTri.length) generated += simTri.length;
  if (!simTri.some((q) => String(q.answer) !== String(m2h.questions[17].answer))) {
    fail("similar triangle-in-triangle answers should vary");
  }

  assert.strictEqual(ExamState.estimateScore(22, 22, "hard"), 800);
  assert.strictEqual(ExamState.estimateScore(15, 10, "hard"), 590);
  assert.strictEqual(ExamState.estimateScore(14, 16, "standard"), 590);
  const range = ExamState.predictedRange([660, 640]);
  assert.strictEqual(range.lo, 620);
  assert.strictEqual(range.hi, 680);
  assert.strictEqual(range.mean, 650);
  if (ExamState.estimateScore(0, 0, "hard") < 200 || ExamState.estimateScore(0, 0, "hard") > 800) {
    fail("estimate should stay in 200–800");
  }

  const kindHard = 16 >= SATMath.HARD_THRESHOLD ? "hard" : "standard";
  const kindStd = 14 >= SATMath.HARD_THRESHOLD ? "hard" : "standard";
  if (kindHard !== "hard" || kindStd !== "standard") fail("adaptive threshold kind");
}

try {
  practiceTestSuite();
} catch (e) {
  fail("practice tests: " + (e && e.message ? e.message : e));
}


function studentResponseSuite() {
  const mods = [
    ["PT1 M1", SATMath.generatePracticeModule(1, 1, "standard")],
    ["PT1 M2 hard", SATMath.generatePracticeModule(1, 2, "hard")],
    ["PT1 M2 standard", SATMath.generatePracticeModule(1, 2, "standard")],
    ["PT2 M1", SATMath.generatePracticeModule(2, 1, "standard")],
    ["PT2 M2 hard", SATMath.generatePracticeModule(2, 2, "hard")],
    ["PT2 M2 standard", SATMath.generatePracticeModule(2, 2, "standard")]
  ];
  const pt1Stems = new Set();
  ["PT1 M1", "PT1 M2 hard", "PT1 M2 standard"].forEach((n) => mods.find((m) => m[0] === n)[1].questions.forEach((q) => pt1Stems.add(q.stem + "|" + (q.choices || []).map((c) => c.text).sort().join(";"))));
  mods.forEach(([name, mod]) => {
    if (mod.questions.length !== 22) fail(name + " must have 22 questions");
    const grid = mod.questions.filter((q) => q.type === "grid").length;
    if (grid < 5 || grid > 6) {
      if (!(name === "PT2 M2 hard" || name.startsWith("PT1")) || grid < 5 || grid > 7) fail(name + " has " + grid + " student-produced responses (want 5-6)");
    }
    generated += mod.questions.length;
    mod.questions.forEach((q, i) => {
      const bad = SATMath.looksBad(q);
      if (bad) fail(name + " Q" + (i + 1) + ": " + bad);
      if (!q.explanation || q.explanation.length < 20) fail(name + " Q" + (i + 1) + " missing explanation");
      if (q.type === "grid") {
        if (!SATMath.sameAnswer(q.answer, q.answer)) fail(name + " Q" + (i + 1) + " grid answer does not grade itself");
        const v = SATMath.parseNum(q.answer);
        if (v == null) fail(name + " Q" + (i + 1) + " grid answer not numeric: " + q.answer);
        else {
          // Equivalent decimal form must grade correct when the value is a terminating decimal.
          const dec = String(Math.round(v * 1e6) / 1e6);
          if (Math.abs(Number(dec) - v) < 1e-9 && !SATMath.sameAnswer(dec, q.answer)) fail(name + " Q" + (i + 1) + " decimal form rejected");
          if (SATMath.sameAnswer(String(v + 1), q.answer)) fail(name + " Q" + (i + 1) + " accepts a wrong value");
        }
      } else {
        if (!q.choices || q.choices.length !== 4) fail(name + " Q" + (i + 1) + " needs 4 choices");
        const hit = (q.choices || []).filter((c) => c.key === q.answerKey).length;
        if (hit !== 1) fail(name + " Q" + (i + 1) + " answer key problem");
      }
    });
  });
  const pt2 = mods.filter((m) => m[0].startsWith("PT2"));
  pt2.forEach(([name, mod]) => mod.questions.forEach((q, i) => {
    if (pt1Stems.has(q.stem + "|" + (q.choices || []).map((c) => c.text).sort().join(";"))) fail(name + " Q" + (i + 1) + " repeats a PT1 stem");
  }));
  // Equivalent-form grading
  const eq = [["1/4", "0.25"], ["1/4", ".25"], ["1/2", "2/4"], ["-1/2", "-0.5"], ["3", "3.0"], ["28/3", "9.333"], ["28/3", "9.3333"], ["2/3", ".6667"], ["2/3", "0.666"]];
  eq.forEach(([c, u]) => { if (!SATMath.sameAnswer(u, c)) fail("sameAnswer should accept " + u + " for " + c); });
  const ne = [["1/4", "0.3"], ["28/3", "9.3"], ["28/3", "9.34"], ["5", ""], ["5", "abc"], ["1/4", "1/0"], ["2/3", "0.67"]];
  ne.forEach(([c, u]) => { if (SATMath.sameAnswer(u, c)) fail("sameAnswer should reject " + u + " for " + c); });
  // Each PT2 module has both formats and the four domains.
  pt2.forEach(([name, mod]) => {
    const doms = new Set(mod.questions.map((q) => q.domain));
    ["Algebra", "Advanced Math", "Problem-Solving & Data Analysis", "Geometry & Trigonometry"].forEach((d) => { if (!doms.has(d)) fail(name + " missing domain " + d); });
  });
}
try { studentResponseSuite(); } catch (e) { fail("student responses: " + (e && e.message ? e.message : e)); }

if (failed) {
  console.error("FAILED " + failed + " checks after " + generated + " questions");
  const shown = errors.slice(0, 25);
  shown.forEach((e) => console.error(" - " + e));
  if (errors.length > 25) console.error(" ... and " + (errors.length - 25) + " more");
  process.exit(1);
}
console.log("OK: " + generated + " questions across " + SATMath.TOPICS.length + " topics, 8 exams, practice tests, no NaN, answers valid. Exam save/resume/pause and scoring checks passed.");
