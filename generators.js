/* SAT Math Practice — original problem generators. Not affiliated with College Board. */
(function (root) {
  "use strict";

  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function irand(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
  function nz(rng, lo, hi) { let n; do { n = irand(rng, lo, hi); } while (n === 0); return n; }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function shuffle(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function gcd(a, b) {
    a = Math.abs(a | 0); b = Math.abs(b | 0);
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }
  function simpl(n, d) {
    if (d < 0) { n = -n; d = -d; }
    if (n === 0) return [0, 1];
    const g = gcd(n, d);
    return [n / g, d / g];
  }
  function fracStr(n, d) {
    const [a, b] = simpl(n, d);
    return b === 1 ? String(a) : a + "/" + b;
  }
  function fracTex(n, d) {
    const [a, b] = simpl(n, d);
    if (b === 1) return String(a);
    if (a < 0) return "-\\frac{" + (-a) + "}{" + b + "}";
    return "\\frac{" + a + "}{" + b + "}";
  }
  function wrap(tex) { return "\\(" + tex + "\\)"; }
  function poly(parts) {
    let out = "";
    for (let i = 0; i < parts.length; i++) {
      const c = parts[i][0], tex = parts[i][1];
      if (c === 0) continue;
      let piece;
      if (!tex) piece = String(Math.abs(c));
      else if (Math.abs(c) === 1) piece = tex;
      else piece = Math.abs(c) + tex;
      if (!out) out = c < 0 ? "-" + piece : piece;
      else out += c < 0 ? " - " + piece : " + " + piece;
    }
    return out || "0";
  }
  function linTex(a, b, v) {
    v = v || "x";
    return poly([[a, v], [b, ""]]);
  }
  function numTex(n) {
    if (!Number.isFinite(n)) return String(n);
    if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
    for (let d = 2; d <= 24; d++) {
      const num = Math.round(n * d);
      if (Math.abs(n * d - num) < 1e-9) return fracTex(num, d);
    }
    return String(Math.round(n * 1e6) / 1e6);
  }
  function numStr(n) {
    if (!Number.isFinite(n)) return String(n);
    if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
    for (let d = 2; d <= 24; d++) {
      const num = Math.round(n * d);
      if (Math.abs(n * d - num) < 1e-9) return fracStr(num, d);
    }
    return String(Math.round(n * 1e6) / 1e6);
  }
  function parseNum(s) {
    if (typeof s === "number") return Number.isFinite(s) ? s : null;
    if (s == null) return null;
    const t = String(s).trim().replace(/\s+/g, "").replace(/,/g, "");
    if (!t) return null;
    if (t.includes("/")) {
      const parts = t.split("/");
      if (parts.length !== 2) return null;
      const n = Number(parts[0]), d = Number(parts[1]);
      if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return null;
      return n / d;
    }
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  function sameAnswer(user, correct) {
    const u = String(user == null ? "" : user).trim();
    const c = String(correct == null ? "" : correct).trim();
    if (!u) return false;
    if (u === c) return true;
    const nu = parseNum(u), nc = parseNum(c);
    if (nu != null && nc != null && Math.abs(nu - nc) < 1e-9) return true;
    return false;
  }
  function choiceFromValue(v) {
    if (typeof v === "number") return { text: wrap(numTex(v)), value: numStr(v) };
    if (v && typeof v === "object" && v.tex) return { text: wrap(v.tex), value: v.value };
    if (v && typeof v === "object" && v.text) return { text: v.text, value: v.value };
    return { text: wrap(String(v)), value: String(v) };
  }
  function makeMC(correct, distractors, rng) {
    const correctC = choiceFromValue(correct);
    const seen = new Set([String(correctC.value)]);
    const seenText = new Set([String(correctC.text)]);
    const pool = [correctC];
    for (const d of distractors) {
      const c = choiceFromValue(d);
      if (c.value == null || c.value === "") continue;
      if (seen.has(String(c.value))) continue;
      if (seenText.has(String(c.text))) continue;
      const pn = parseNum(c.value), cn = parseNum(correctC.value);
      if (pn != null && cn != null && Math.abs(pn - cn) < 1e-9) continue;
      if (/NaN|undefined|Infinity/.test(String(c.text) + String(c.value))) continue;
      seen.add(String(c.value));
      seenText.add(String(c.text));
      pool.push(c);
      if (pool.length === 4) break;
    }
    let k = 1;
    const cn = parseNum(correctC.value);
    while (pool.length < 4 && k < 40) {
      let extra;
      if (cn != null) {
        const off = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2);
        extra = Number.isInteger(cn) ? cn + off : cn + off * 0.5;
        if (Math.abs(extra) < 1e-9 && Math.abs(cn) > 1e-9) extra = cn + (off >= 0 ? 2 : -2);
      } else extra = k;
      k++;
      const c = choiceFromValue(extra);
      if (seen.has(String(c.value)) || seenText.has(String(c.text))) continue;
      seen.add(String(c.value));
      seenText.add(String(c.text));
      pool.push(c);
    }
    const four = shuffle(rng, pool.slice(0, 4));
    const keys = ["A", "B", "C", "D"];
    const choices = four.map((c, i) => ({ key: keys[i], text: c.text, value: c.value }));
    const hit = choices.find((c) => String(c.value) === String(correctC.value));
    return {
      type: "mc",
      choices: choices,
      answerKey: hit.key,
      answer: hit.key,
      answerValue: correctC.value,
      answerDisplay: correctC.text
    };
  }
  function makeGrid(answer, display) {
    const value = typeof answer === "number" ? numStr(answer) : String(answer);
    return {
      type: "grid",
      choices: null,
      answerKey: null,
      answer: value,
      answerValue: value,
      answerDisplay: display || wrap(typeof answer === "number" ? numTex(answer) : String(answer))
    };
  }
  function finish(stem, steps, formatted, extra) {
    return Object.assign({
      stem: stem,
      steps: steps,
      explanation: "<ol>" + steps.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ol>"
    }, formatted, extra || {});
  }
  function wantGrid(rng, opts, numeric) {
    if (!numeric) return false;
    if (opts && opts.preferGrid) return rng() < 0.85;
    if (opts && opts.preferMC) return false;
    return rng() < 0.3;
  }
  function parseFracParts(s) {
    const t = String(s);
    if (t.includes("/")) {
      const parts = t.split("/");
      return { n: Number(parts[0]), d: Number(parts[1]) };
    }
    const n = Number(t);
    if (Number.isFinite(n)) return { n: n, d: 1 };
    return null;
  }
  function numericFracDistractors(ans, rng) {
    const n = parseNum(ans);
    const list = [];
    if (n != null) {
      list.push(n + 1, n - 1, -n, n + 2, n * 2);
      const p = parseFracParts(ans);
      if (p && p.d !== 1) {
        list.push(fracStr(p.n, p.d + 1), fracStr(p.n + 1, p.d), fracStr(-p.n, p.d));
        if (p.n) list.push(fracStr(p.d, p.n));
      }
    }
    list.push(0, 1, -1);
    return list;
  }
  function packTextMC(correct, wrongs, rng) {
    const seenT = new Set([String(correct.text)]);
    const seenV = new Set([String(correct.value)]);
    const uniq = [correct];
    for (const w of wrongs) {
      if (seenV.has(String(w.value)) || seenT.has(String(w.text))) continue;
      seenV.add(String(w.value));
      seenT.add(String(w.text));
      uniq.push(w);
    }
    let pad = 2;
    while (uniq.length < 4 && pad < 20) {
      const text = "None of the other descriptions matches this table (" + pad + ").";
      if (!seenT.has(text)) { seenT.add(text); uniq.push({ text: text, value: "pad" + pad }); }
      pad++;
    }
    const pool = uniq;
    const four = shuffle(rng, pool.slice(0, 4));
    const keys = ["A", "B", "C", "D"];
    const choices = four.map(function (c, i) { return { key: keys[i], text: c.text, value: c.value }; });
    const hit = choices.find(function (c) { return String(c.value) === String(correct.value); });
    return { type: "mc", choices: choices, answerKey: hit.key, answer: hit.key, answerValue: correct.value, answerDisplay: correct.text };
  }

  const TOPICS = [
    { id: "linear-equations", name: "Linear equations", domain: "Algebra",
      blurb: "Solve linear equations in one variable." },
    { id: "systems", name: "Systems of equations", domain: "Algebra",
      blurb: "Solve two linear equations with two unknowns." },
    { id: "slope-lines", name: "Slope and lines", domain: "Algebra",
      blurb: "Find slopes, intercepts, and equations of lines." },
    { id: "linear-word", name: "Linear word problems", domain: "Algebra",
      blurb: "Turn a real-world situation into a linear equation." },
    { id: "inequalities", name: "Inequalities", domain: "Algebra",
      blurb: "Solve linear inequalities, including sign flips." },
    { id: "exponents", name: "Exponent rules", domain: "Advanced Math",
      blurb: "Simplify products, powers, and quotients of exponents." },
    { id: "exp-vs-linear", name: "Exponential vs linear growth", domain: "Advanced Math",
      blurb: "Tell linear and exponential change apart, and evaluate each." },
    { id: "quadratics", name: "Quadratics", domain: "Advanced Math",
      blurb: "Vertex form, solutions, and the discriminant." },
    { id: "functions", name: "Functions and transformations", domain: "Advanced Math",
      blurb: "Function notation, composition, and shifts." },
    { id: "percentages", name: "Percentages", domain: "Problem-Solving & Data Analysis",
      blurb: "Percent of a number, change, and successive percents." },
    { id: "ratios-units", name: "Ratios and units", domain: "Problem-Solving & Data Analysis",
      blurb: "Proportions, part-to-whole, and unit conversions." },
    { id: "statistics", name: "Mean and median", domain: "Problem-Solving & Data Analysis",
      blurb: "Find a mean or median, or a missing data value." },
    { id: "probability", name: "Probability from tables", domain: "Problem-Solving & Data Analysis",
      blurb: "Read two-way tables, including conditional probability." },
    { id: "right-trig", name: "Right-triangle trigonometry", domain: "Geometry & Trigonometry",
      blurb: "Sine, cosine, and tangent in right triangles." },
    { id: "similar-triangles", name: "Similar triangles", domain: "Geometry & Trigonometry",
      blurb: "Use proportional sides of similar triangles." },
    { id: "circles", name: "Circles", domain: "Geometry & Trigonometry",
      blurb: "Circumference, area, arcs, and the circle equation." }
  ];

  const DOMAINS = [
    "Algebra",
    "Advanced Math",
    "Problem-Solving & Data Analysis",
    "Geometry & Trigonometry"
  ];

  const LESSONS = {
    "linear-equations": {
      title: "Linear equations",
      body: "<p>A linear equation in one variable can be rewritten as \\(ax + b = c\\) with \\(a \\neq 0\\). Your job is to isolate the variable by doing the same operation to both sides.</p><ul><li>Clear parentheses and combine like terms first.</li><li>If \\(x\\) appears on both sides, gather the \\(x\\) terms on one side.</li><li>Undo addition or subtraction, then undo multiplication or division.</li><li>Check by substituting your answer back into the original equation.</li></ul><p>Example: \\(3x + 5 = 17\\) becomes \\(3x = 12\\), so \\(x = 4\\).</p>"
    },
    "systems": {
      title: "Systems of equations",
      body: "<p>A system of two linear equations asks for the pair \\((x, y)\\) that makes both equations true at once — the intersection point of two lines.</p><ul><li><strong>Substitution:</strong> solve one equation for a variable, then plug it into the other.</li><li><strong>Elimination:</strong> multiply so one variable has opposite coefficients, then add the equations to cancel it.</li></ul><p>On the SAT, start by looking for an easy cancel (for example, \\(x + y\\) and \\(x - y\\)). After you find one variable, substitute to get the other, and check both equations.</p>"
    },
    "slope-lines": {
      title: "Slope and lines",
      body: "<p>The slope of a line through \\((x_1, y_1)\\) and \\((x_2, y_2)\\) is \\(m = \\dfrac{y_2 - y_1}{x_2 - x_1}\\). In slope-intercept form \\(y = mx + b\\), \\(m\\) is the slope and \\(b\\) is the \\(y\\)-intercept.</p><ul><li>Parallel lines have the same slope.</li><li>Perpendicular lines have slopes that are negative reciprocals: if one slope is \\(m\\), the other is \\(-\\dfrac{1}{m}\\).</li><li>Point-slope form: \\(y - y_1 = m(x - x_1)\\) is handy when you know a point and the slope.</li></ul>"
    },
    "linear-word": {
      title: "Linear word problems",
      body: "<p>Translate the story into an equation before you solve. Look for a starting amount, a constant rate, and a total.</p><ul><li>\"Plus,\" \"more than,\" and \"total\" usually mean addition.</li><li>\"Per,\" \"each,\" and \"every\" usually mean multiplication by the rate.</li><li>Two unknown counts with a total and a combined cost is a system in disguise: \\(a + c = n\\) and \\(pa + qc = R\\).</li></ul><p>Define the variable in words (\"let \\(n\\) be the number of visits\"), write the equation, solve, and check that the units make sense.</p>"
    },
    "inequalities": {
      title: "Inequalities",
      body: "<p>Solve a linear inequality just like an equation, with one extra rule: if you multiply or divide both sides by a negative number, flip the inequality sign.</p><p>Example: \\(-3x + 6 &lt; 15\\) becomes \\(-3x &lt; 9\\), then \\(x &gt; -3\\) (the sign flipped). Open circles / strict signs (\\(&lt;\\), \\(&gt;\\)) mean the boundary is not included; \\(\\leq\\) and \\(\\geq\\) include it.</p><p>When a question asks for the smallest integer that satisfies \\(x &gt; -3\\), the answer is \\(-2\\), not \\(-3\\).</p>"
    },
    "exponents": {
      title: "Exponent rules",
      body: "<p>When the bases match, you can combine exponents:</p><ul><li>\\(x^a \\cdot x^b = x^{a+b}\\)</li><li>\\((x^a)^b = x^{ab}\\)</li><li>\\(\\dfrac{x^a}{x^b} = x^{a-b}\\)</li><li>\\(x^{-a} = \\dfrac{1}{x^a}\\) and \\((xy)^a = x^a y^a\\)</li></ul><p>Simplify one rule at a time, and keep the bases (like \\(x\\) and \\(y\\)) separate. A negative exponent does not make the whole expression negative; it moves that factor to the denominator.</p>"
    },
    "exp-vs-linear": {
      title: "Exponential vs linear growth",
      body: "<p>Linear change adds (or subtracts) the same amount at every step: \\(y = a + bt\\). Exponential change multiplies by the same factor at every step: \\(y = a \\cdot r^t\\).</p><p>In a table, look at first differences. If they are constant, the pattern is linear. If the ratios are constant, it is exponential. \"Grows by 30 each year\" is linear; \"doubles every 3 years\" is exponential. To evaluate exponential growth, count how many full growth periods have passed, then raise the factor to that power.</p>"
    },
    "quadratics": {
      title: "Quadratics",
      body: "<p>A quadratic can be written in standard form \\(y = ax^2 + bx + c\\) or vertex form \\(y = a(x - h)^2 + k\\). In vertex form, the vertex is \\((h, k)\\).</p><ul><li>The axis of symmetry is \\(x = -\\dfrac{b}{2a}\\), which is also the \\(x\\)-coordinate of the vertex.</li><li>The discriminant is \\(D = b^2 - 4ac\\). If \\(D &gt; 0\\) there are two real solutions, if \\(D = 0\\) there is one, and if \\(D &lt; 0\\) there are none.</li><li>If the roots are \\(r\\) and \\(s\\), one factorization is \\(a(x - r)(x - s)\\).</li></ul>"
    },
    "functions": {
      title: "Functions and transformations",
      body: "<p>The notation \\(f(x)\\) means \"the output of \\(f\\) when the input is \\(x\\).\" To find \\(f(4)\\), replace every \\(x\\) with 4.</p><ul><li>Composition: \\(f(g(x))\\) means evaluate \\(g\\) first, then plug that result into \\(f\\).</li><li>\\(f(x - h)\\) shifts the graph of \\(f\\) to the right by \\(h\\) (left if \\(h\\) is negative).</li><li>\\(f(x) + k\\) shifts the graph up by \\(k\\) (down if \\(k\\) is negative).</li></ul><p>So if \\(g(x) = f(x - 3) + 2\\), then \\(g(5) = f(2) + 2\\).</p>"
    },
    "percentages": {
      title: "Percentages",
      body: "<p>\"Percent\" means \"per hundred,\" so \\(p\\% = \\dfrac{p}{100}\\).</p><ul><li>\\(p\\%\\) of \\(n\\) is \\(\\dfrac{p}{100} \\cdot n\\).</li><li>A \\(p\\%\\) increase multiplies by \\(1 + \\dfrac{p}{100}\\). A \\(p\\%\\) decrease multiplies by \\(1 - \\dfrac{p}{100}\\).</li><li>Successive changes stack by multiplication, not by adding the percents. 20% off, then 10% tax, is \\(\\times 0.8 \\times 1.1\\), which is not the same as a 10% discount.</li></ul><p>\"\\(a\\) is what percent of \\(b\\)?\" is \\(\\dfrac{a}{b} \\times 100\\).</p>"
    },
    "ratios-units": {
      title: "Ratios and units",
      body: "<p>A ratio \\(a : b\\) means the quantities are in the fraction \\(\\dfrac{a}{b}\\). If the parts of a whole are in the ratio \\(a : b\\), the first part is \\(\\dfrac{a}{a+b}\\) of the total.</p><p>For unit conversions, multiply by a fraction equal to 1 that cancels the units you don't want (for example, \\(\\dfrac{60\\text{ min}}{1\\text{ hour}}\\)). Keep the units in your work so you can see them cancel. In a proportion, cross-multiply: if \\(\\dfrac{a}{b} = \\dfrac{c}{d}\\), then \\(ad = bc\\).</p>"
    },
    "statistics": {
      title: "Mean and median",
      body: "<p>The mean (average) of a list is the sum of the values divided by how many values there are. If you know the mean of \\(n\\) numbers, their sum is \\(n\\) times the mean — useful for finding a missing value.</p><p>The median is the middle value after the list is put in order. For an odd count, it is the single middle number. For an even count, it is the mean of the two middle numbers. The median cares about order, not about how far outliers are; the mean is pulled toward outliers.</p>"
    },
    "probability": {
      title: "Probability from tables",
      body: "<p>A two-way table counts how many items fall into each combination of two categories. Always start from the right total.</p><ul><li>A plain probability \\(P(A)\\) uses the whole table: count in \\(A\\) divided by the grand total.</li><li>\"And\" means the single cell where both labels meet.</li><li>A conditional probability \\(P(A \\mid B)\\) (\"A given B\") uses only row or column \\(B\\) as the new total: count in both \\(A\\) and \\(B\\), divided by the total in \\(B\\).</li></ul><p>Leave answers as simplified fractions unless the question asks for a decimal.</p>"
    },
    "right-trig": {
      title: "Right-triangle trigonometry",
      body: "<p>In a right triangle, for an acute angle \\(\\theta\\):</p><ul><li>\\(\\sin \\theta = \\dfrac{\\text{opposite}}{\\text{hypotenuse}}\\)</li><li>\\(\\cos \\theta = \\dfrac{\\text{adjacent}}{\\text{hypotenuse}}\\)</li><li>\\(\\tan \\theta = \\dfrac{\\text{opposite}}{\\text{adjacent}}\\)</li></ul><p>SOH-CAH-TOA is a memory hook for those three. The Pythagorean theorem, \\(a^2 + b^2 = c^2\\), finds the third side. Common SAT triangles include 3-4-5, 5-12-13, and the special 45-45-90 (\\(1 : 1 : \\sqrt{2}\\)) and 30-60-90 (\\(1 : \\sqrt{3} : 2\\)) triangles.</p>"
    },
    "similar-triangles": {
      title: "Similar triangles",
      body: "<p>Similar triangles have the same angle measures, so their corresponding sides are proportional. Match sides that sit opposite corresponding angles (or between the same pair of angles).</p><p>If triangle \\(ABC\\) is similar to triangle \\(DEF\\), then \\(\\dfrac{AB}{DE} = \\dfrac{BC}{EF} = \\dfrac{AC}{DF}\\). Set up one proportion with a missing side and cross-multiply. Shadow and height problems use the same idea: a tall object and a short stick form similar right triangles with the sun's rays.</p>"
    },
    "circles": {
      title: "Circles",
      body: "<p>For a circle of radius \\(r\\), the circumference is \\(2\\pi r\\) and the area is \\(\\pi r^2\\). An arc or sector is a fraction of the whole circle: that fraction is \\(\\dfrac{\\theta}{360}\\) when the central angle is \\(\\theta\\) degrees.</p><ul><li>Arc length \\(= \\dfrac{\\theta}{360} \\cdot 2\\pi r\\)</li><li>Sector area \\(= \\dfrac{\\theta}{360} \\cdot \\pi r^2\\)</li></ul><p>The standard equation \\((x - h)^2 + (y - k)^2 = r^2\\) describes a circle with center \\((h, k)\\) and radius \\(r\\). An inscribed angle is half of its intercepted arc.</p>"
    }
  };

  function genLinearEquations(diff, rng, opts) {
    let x, stem, steps, ans;
    if (diff === "easy") {
      const a = nz(rng, 2, 9);
      x = nz(rng, -8, 8);
      const b = irand(rng, -12, 12);
      const c = a * x + b;
      stem = "If \\(" + linTex(a, b) + " = " + c + "\\), what is the value of \\(x\\)?";
      steps = [];
      if (b !== 0) {
        const op = b > 0 ? "Subtract " + b : "Add " + (-b);
        steps.push(op + " from both sides: \\(" + a + "x = " + (c - b) + "\\).");
      }
      steps.push("Divide both sides by \\(" + a + "\\): \\(x = " + x + "\\).");
      steps.push("Check: \\(" + a + "(" + x + ")" + (b >= 0 ? " + " + b : " - " + (-b)) + " = " + c + "\\).");
      ans = x;
    } else if (diff === "medium") {
      const a = nz(rng, 2, 8);
      let c = nz(rng, 1, 8);
      if (c === a) c = a + 1;
      x = nz(rng, -8, 8);
      const b = irand(rng, -10, 10);
      const d = (a - c) * x + b;
      stem = "If \\(" + linTex(a, b) + " = " + linTex(c, d) + "\\), what is the value of \\(x\\)?";
      steps = [
        "Subtract \\(" + linTex(c, 0) + "\\) from both sides: \\(" + linTex(a - c, b) + " = " + d + "\\).",
        (b >= 0 ? "Subtract " + b : "Add " + (-b)) + " from both sides: \\(" + (a - c) + "x = " + (d - b) + "\\).",
        "Divide both sides by \\(" + (a - c) + "\\): \\(x = " + x + "\\)."
      ];
      ans = x;
    } else {
      x = nz(rng, -7, 7);
      const c = pick(rng, [2, 3, 4, 5]);
      const f = pick(rng, [2, 3, 4, 5]);
      const a = nz(rng, 1, 6);
      const b = irand(rng, -8, 8);
      const leftNum = a * x + b;
      const b2 = b - ((leftNum % c + c) % c);
      const left = (a * x + b2) / c;
      const d = nz(rng, 1, 6);
      const e = left * f - d * x;
      stem = "If \\(\\dfrac{" + linTex(a, b2) + "}{" + c + "} = \\dfrac{" + linTex(d, e) + "}{" + f + "}\\), what is the value of \\(x\\)?";
      steps = [
        "Cross-multiply: \\(" + f + "(" + linTex(a, b2) + ") = " + c + "(" + linTex(d, e) + ")\\).",
        "Expand both sides and gather the \\(x\\) terms.",
        "Solve the resulting linear equation to get \\(x = " + x + "\\)."
      ];
      ans = x;
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, -ans, ans + 2, ans * 2, 0], rng);
    return finish(stem, steps, formatted);
  }

  function genSystems(diff, rng, opts) {
    const x = nz(rng, -8, 8);
    const y = nz(rng, -8, 8);
    let stem, steps, ans;
    if (diff === "easy") {
      const s = x + y, d = x - y;
      stem = "The system below has solution \\((x, y)\\). What is the value of \\(x\\)?";
      stem += "<br>\\(x + y = " + s + "\\)<br>\\(x - y = " + d + "\\)";
      steps = [
        "Add the two equations: \\(2x = " + (s + d) + "\\), so \\(x = " + x + "\\).",
        "Substitute into the first equation: \\(" + x + " + y = " + s + "\\), so \\(y = " + y + "\\).",
        "The question asks for \\(x\\), which is \\(" + x + "\\)."
      ];
      ans = x;
    } else if (diff === "medium") {
      const a = nz(rng, 1, 6), b = nz(rng, 1, 6);
      let d = nz(rng, 1, 6), e = nz(rng, 1, 6);
      if (a * e === b * d) e += 1;
      const c = a * x + b * y;
      const f = d * x + e * y;
      const target = pick(rng, ["x", "y", "sum"]);
      stem = "The system below has solution \\((x, y)\\).<br>\\(" +
        poly([[a, "x"], [b, "y"]]) + " = " + c + "\\)<br>\\(" +
        poly([[d, "x"], [e, "y"]]) + " = " + f + "\\)<br>";
      if (target === "x") { stem += "What is the value of \\(x\\)?"; ans = x; }
      else if (target === "y") { stem += "What is the value of \\(y\\)?"; ans = y; }
      else { stem += "What is the value of \\(x + y\\)?"; ans = x + y; }
      steps = [
        "Use elimination or substitution to solve the system.",
        "The unique solution is \\(x = " + x + "\\) and \\(y = " + y + "\\).",
        "The requested value is \\(" + numTex(ans) + "\\)."
      ];
    } else {
      const adult = irand(rng, 6, 14);
      const child = irand(rng, 3, adult - 1);
      const a = irand(rng, 8, 20);
      const c = irand(rng, 8, 25);
      const R = adult * a + child * c;
      const n = a + c;
      stem = "Tickets to a school show cost \\($" + adult + "\\) for an adult and \\($" + child + "\\) for a child. A group bought a total of \\(" + n + "\\) tickets and paid \\($" + R + "\\). How many adult tickets did the group buy?";
      steps = [
        "Let \\(a\\) be the number of adult tickets and \\(c\\) the number of child tickets.",
        "Then \\(a + c = " + n + "\\) and \\(" + adult + "a + " + child + "c = " + R + "\\).",
        "From the first equation, \\(c = " + n + " - a\\). Substitute: \\(" + adult + "a + " + child + "(" + n + " - a) = " + R + "\\).",
        "Simplify: \\(" + (adult - child) + "a + " + (child * n) + " = " + R + "\\), so \\(" + (adult - child) + "a = " + (R - child * n) + "\\) and \\(a = " + a + "\\)."
      ];
      ans = a;
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, x, y, x + y, ans + 2], rng);
    return finish(stem, steps, formatted);
  }

  function genSlopeLines(diff, rng, opts) {
    let stem, steps, ans, ansTex;
    if (diff === "easy") {
      const x1 = irand(rng, -6, 6);
      let x2 = irand(rng, -6, 6);
      if (x2 === x1) x2 = x1 + nz(rng, 1, 4);
      const y1 = irand(rng, -8, 8);
      const y2 = irand(rng, -8, 8);
      const pair = simpl(y2 - y1, x2 - x1);
      const n = pair[0], d = pair[1];
      stem = "What is the slope of the line that passes through the points \\((" + x1 + ", " + y1 + ")\\) and \\((" + x2 + ", " + y2 + ")\\)?";
      steps = [
        "Use \\(m = \\dfrac{y_2 - y_1}{x_2 - x_1} = \\dfrac{" + y2 + " - (" + y1 + ")}{" + x2 + " - (" + x1 + ")} = \\dfrac{" + (y2 - y1) + "}{" + (x2 - x1) + "}\\).",
        "Simplify to get \\(m = " + fracTex(n, d) + "\\)."
      ];
      ans = fracStr(n, d);
      ansTex = fracTex(n, d);
    } else if (diff === "medium") {
      const mN = nz(rng, -5, 5);
      const mD = pick(rng, [1, 1, 1, 2, 3, 4]);
      const mdPair = simpl(mN, mD);
      const mn = mdPair[0], md = mdPair[1];
      const x1 = irand(rng, -5, 5);
      const y1 = irand(rng, -6, 6);
      if (rng() < 0.5) {
        const bN = y1 * md - mn * x1;
        const bD = md;
        stem = "A line has slope \\(" + fracTex(mn, md) + "\\) and passes through the point \\((" + x1 + ", " + y1 + ")\\). What is the \\(y\\)-intercept of the line?";
        steps = [
          "Use \\(b = y_1 - m x_1\\).",
          "\\(b = " + y1 + " - \\left(" + fracTex(mn, md) + "\\right)(" + x1 + ") = " + fracTex(bN, bD) + "\\)."
        ];
        ans = fracStr(bN, bD);
        ansTex = fracTex(bN, bD);
      } else {
        let xq = irand(rng, -5, 6);
        if (xq === x1) xq = x1 + 2;
        const yN = mn * (xq - x1) + y1 * md;
        const yD = md;
        stem = "A line has slope \\(" + fracTex(mn, md) + "\\) and passes through the point \\((" + x1 + ", " + y1 + ")\\). What is the value of \\(y\\) when \\(x = " + xq + "\\)?";
        steps = [
          "Use point-slope form: \\(y - " + y1 + " = " + fracTex(mn, md) + "(x - " + x1 + ")\\).",
          "Substitute \\(x = " + xq + "\\): \\(y - " + y1 + " = " + fracTex(mn, md) + "(" + (xq - x1) + ")\\).",
          "So \\(y = " + fracTex(yN, yD) + "\\)."
        ];
        ans = fracStr(yN, yD);
        ansTex = fracTex(yN, yD);
      }
    } else {
      const mN = nz(rng, -6, 6);
      const mD = pick(rng, [1, 1, 2, 3, 4]);
      const mdPair = simpl(mN, mD);
      const mn = mdPair[0], md = mdPair[1];
      const b0 = irand(rng, -6, 6);
      const perp = rng() < 0.5;
      const x1 = nz(rng, -5, 5);
      const y1 = irand(rng, -6, 6);
      let sn, sd;
      if (perp) {
        const rec = simpl(-md, mn);
        sn = rec[0]; sd = rec[1];
      } else { sn = mn; sd = md; }
      const slopeBit = md === 1 ? (mn === 1 ? "x" : mn === -1 ? "-x" : mn + "x") : fracTex(mn, md) + "x";
      const givenTex = "y = " + slopeBit + (b0 >= 0 ? " + " + b0 : " - " + (-b0));
      if (rng() < 0.45) {
        stem = "Line \\(k\\) is " + (perp ? "perpendicular" : "parallel") + " to the line \\(" + givenTex + "\\) and passes through \\((" + x1 + ", " + y1 + ")\\). What is the slope of line \\(k\\)?";
        steps = perp
          ? [
              "The given line has slope \\(" + fracTex(mn, md) + "\\).",
              "The slope of a perpendicular line is the negative reciprocal, \\(" + fracTex(sn, sd) + "\\)."
            ]
          : [
              "The given line has slope \\(" + fracTex(mn, md) + "\\).",
              "A parallel line has the same slope, \\(" + fracTex(sn, sd) + "\\)."
            ];
        ans = fracStr(sn, sd);
        ansTex = fracTex(sn, sd);
      } else {
        const bN = y1 * sd - sn * x1;
        const bD = sd;
        stem = "Line \\(k\\) is " + (perp ? "perpendicular" : "parallel") + " to the line \\(" + givenTex + "\\) and passes through \\((" + x1 + ", " + y1 + ")\\). What is the \\(y\\)-intercept of line \\(k\\)?";
        steps = [
          (perp
            ? "The slope of line \\(k\\) is the negative reciprocal of \\(" + fracTex(mn, md) + "\\), which is \\(" + fracTex(sn, sd) + "\\)."
            : "Line \\(k\\) has the same slope as the given line, \\(" + fracTex(sn, sd) + "\\)."),
          "Use \\(b = y_1 - m x_1 = " + y1 + " - \\left(" + fracTex(sn, sd) + "\\right)(" + x1 + ") = " + fracTex(bN, bD) + "\\)."
        ];
        ans = fracStr(bN, bD);
        ansTex = fracTex(bN, bD);
      }
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans, wrap(ansTex))
      : makeMC({ tex: ansTex, value: ans }, numericFracDistractors(ans, rng), rng);
    return finish(stem, steps, formatted);
  }

  function genLinearWord(diff, rng, opts) {
    let stem, steps, ans;
    if (diff === "easy") {
      const fee = pick(rng, [8, 10, 12, 15, 20, 25]);
      const rate = pick(rng, [3, 4, 5, 6, 7, 8]);
      const visits = irand(rng, 4, 12);
      if (rng() < 0.5) {
        ans = fee + rate * visits;
        stem = "A studio charges a \\($" + fee + "\\) membership fee plus \\($" + rate + "\\) per class. What is the total cost, in dollars, for a member who attends \\(" + visits + "\\) classes?";
        steps = [
          "The total cost is \\(" + fee + " + " + rate + "n\\), where \\(n\\) is the number of classes.",
          "Substitute \\(n = " + visits + "\\): \\(" + fee + " + " + rate + "(" + visits + ") = " + ans + "\\)."
        ];
      } else {
        const total = fee + rate * visits;
        ans = visits;
        stem = "A studio charges a \\($" + fee + "\\) membership fee plus \\($" + rate + "\\) per class. A member paid a total of \\($" + total + "\\). How many classes did the member attend?";
        steps = [
          "Let \\(n\\) be the number of classes. Then \\(" + fee + " + " + rate + "n = " + total + "\\).",
          "Subtract \\(" + fee + "\\): \\(" + rate + "n = " + (total - fee) + "\\).",
          "Divide by \\(" + rate + "\\): \\(n = " + ans + "\\)."
        ];
      }
    } else if (diff === "medium") {
      const r = pick(rng, [6, 8, 10, 12]);
      const per = r + pick(rng, [4, 5, 6, 8, 10]);
      const days = pick(rng, [3, 4, 5, 6, 8]);
      const fee2 = (per - r) * days;
      stem = "Shop A rents a bike for \\($" + per + "\\) per day. Shop B charges a flat fee of \\($" + fee2 + "\\) plus \\($" + r + "\\) per day. After how many days of a rental is the total cost the same at both shops?";
      steps = [
        "Let \\(d\\) be the number of days. Shop A costs \\(" + per + "d\\) dollars. Shop B costs \\(" + fee2 + " + " + r + "d\\) dollars.",
        "Set them equal: \\(" + per + "d = " + fee2 + " + " + r + "d\\).",
        "Subtract \\(" + r + "d\\): \\(" + (per - r) + "d = " + fee2 + "\\), so \\(d = " + days + "\\)."
      ];
      ans = days;
    } else {
      const p1 = pick(rng, [4, 5, 6, 7, 8]);
      const p2 = pick(rng, [9, 10, 11, 12, 13, 14]);
      const n1 = irand(rng, 5, 16);
      const n2 = irand(rng, 4, 14);
      const totalN = n1 + n2;
      const totalC = p1 * n1 + p2 * n2;
      const item1 = pick(rng, ["small candles", "regular muffins", "notebooks", "child tickets"]);
      const item2 = pick(rng, ["large candles", "jumbo muffins", "binders", "adult tickets"]);
      stem = "A shop sold only " + item1 + " for \\($" + p1 + "\\) each and " + item2 + " for \\($" + p2 + "\\) each. Altogether the shop sold \\(" + totalN + "\\) items and collected \\($" + totalC + "\\). How many " + item1 + " were sold?";
      steps = [
        "Let \\(x\\) be the number of " + item1 + " sold. Then \\(" + totalN + " - x\\) of the " + item2 + " were sold.",
        "Write \\(" + p1 + "x + " + p2 + "(" + totalN + " - x) = " + totalC + "\\).",
        "Expand: \\(" + p1 + "x + " + (p2 * totalN) + " - " + p2 + "x = " + totalC + "\\).",
        "Combine like terms: \\(" + (p1 - p2) + "x = " + (totalC - p2 * totalN) + "\\), so \\(x = " + n1 + "\\)."
      ];
      ans = n1;
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, ans + 2, ans * 2, Math.abs(ans - 3), 0], rng);
    return finish(stem, steps, formatted);
  }

  function genInequalities(diff, rng, opts) {
    const signs = ["<", ">", "\\leq", "\\geq"];
    const flip = { "<": ">", ">": "<", "\\leq": "\\geq", "\\geq": "\\leq" };
    let stem, steps, formatted;
    if (diff === "easy") {
      const a = irand(rng, 2, 8);
      const xBound = irand(rng, -8, 8);
      const b = irand(rng, -10, 10);
      const sign = pick(rng, signs);
      const c = a * xBound + b;
      stem = "What is the solution to the inequality \\(" + linTex(a, b) + " " + sign + " " + c + "\\)?";
      const after = b >= 0
        ? "Subtract " + b + " from both sides: \\(" + a + "x " + sign + " " + (c - b) + "\\)."
        : "Add " + (-b) + " to both sides: \\(" + a + "x " + sign + " " + (c - b) + "\\).";
      steps = [
        after,
        "Divide both sides by \\(" + a + "\\) (positive, so the sign stays): \\(x " + sign + " " + xBound + "\\)."
      ];
      const correctTex = "x " + sign + " " + xBound;
      const distractors = [
        { tex: "x " + flip[sign] + " " + xBound, value: "flip" },
        { tex: "x " + sign + " " + (xBound + 1), value: "off1" },
        { tex: "x " + flip[sign] + " " + (-xBound || 2), value: "neg" },
        { tex: "x " + sign + " " + (c - b), value: "nodiv" }
      ];
      formatted = makeMC({ tex: correctTex, value: "ok:" + correctTex }, distractors, rng);
      return finish(stem, steps, formatted);
    } else if (diff === "medium") {
      const a = -irand(rng, 2, 8);
      const xBound = irand(rng, -8, 8);
      const b = irand(rng, -9, 9);
      const sign = pick(rng, signs);
      const c = a * xBound + b;
      const newSign = flip[sign];
      stem = "What is the solution to the inequality \\(" + linTex(a, b) + " " + sign + " " + c + "\\)?";
      steps = [
        (b >= 0 ? "Subtract " + b + " from both sides" : "Add " + (-b) + " to both sides") + ": \\(" + a + "x " + sign + " " + (c - b) + "\\).",
        "Divide both sides by \\(" + a + "\\). Because this number is negative, flip the inequality sign: \\(x " + newSign + " " + xBound + "\\)."
      ];
      const correctTex = "x " + newSign + " " + xBound;
      const distractors = [
        { tex: "x " + sign + " " + xBound, value: "noflip" },
        { tex: "x " + newSign + " " + (-xBound || 3), value: "neg" },
        { tex: "x " + sign + " " + (-xBound || 2), value: "noflipneg" },
        { tex: "x " + newSign + " " + (xBound + 1), value: "off" }
      ];
      formatted = makeMC({ tex: correctTex, value: "ok:" + correctTex }, distractors, rng);
      return finish(stem, steps, formatted);
    } else {
      const a = pick(rng, [-5, -4, -3, -2, 2, 3, 4, 5]);
      const xBound = irand(rng, -6, 6);
      const b = irand(rng, -8, 8);
      const sign = pick(rng, signs);
      const c = a * xBound + b;
      let solSign = sign;
      if (a < 0) solSign = flip[sign];
      let ansInt, kind;
      if (solSign === ">" || solSign === "\\geq") {
        ansInt = solSign === ">" ? xBound + 1 : xBound;
        kind = "smallest";
        stem = "What is the smallest integer \\(x\\) that satisfies \\(" + linTex(a, b) + " " + sign + " " + c + "\\)?";
      } else {
        ansInt = solSign === "<" ? xBound - 1 : xBound;
        kind = "largest";
        stem = "What is the largest integer \\(x\\) that satisfies \\(" + linTex(a, b) + " " + sign + " " + c + "\\)?";
      }
      steps = [
        "Solve the inequality for \\(x\\)" + (a < 0 ? ", remembering to flip the sign when dividing by a negative number" : "") + ".",
        "The solution is \\(x " + solSign + " " + xBound + "\\).",
        "The " + kind + " integer that works is \\(" + ansInt + "\\)."
      ];
      formatted = wantGrid(rng, opts, true)
        ? makeGrid(ansInt)
        : makeMC(ansInt, [xBound, ansInt + 1, ansInt - 1, -ansInt, xBound + 1], rng);
      return finish(stem, steps, formatted);
    }
  }

  function genExponents(diff, rng, opts) {
    let stem, steps, ansTex, formatted;
    if (diff === "easy") {
      const a = irand(rng, 2, 7);
      const b = irand(rng, 2, 7);
      stem = "If \\(x \\neq 0\\), which expression is equivalent to \\(x^{" + a + "} \\cdot x^{" + b + "}\\)?";
      ansTex = "x^{" + (a + b) + "}";
      steps = [
        "When multiplying powers with the same base, add the exponents: \\(x^a \\cdot x^b = x^{a+b}\\).",
        "So \\(x^{" + a + "} \\cdot x^{" + b + "} = x^{" + (a + b) + "}\\)."
      ];
      formatted = makeMC({ tex: ansTex, value: "xp" + (a + b) }, [
        { tex: "x^{" + (a * b) + "}", value: "mul" },
        { tex: "x^{" + (a - b) + "}", value: "sub" },
        { tex: "x^{" + (10 * a + b) + "}", value: "concat" },
        { tex: (a + b) + "x", value: "coef" }
      ], rng);
      return finish(stem, steps, formatted);
    } else if (diff === "medium") {
      const kind = pick(rng, ["power", "quot", "neg"]);
      if (kind === "power") {
        let a = irand(rng, 2, 5);
        let b = irand(rng, 2, 4);
        if (a + b === a * b) b = (b === 4 ? 3 : b + 1);
        if (a + b === a * b) a += 1;
        stem = "If \\(x \\neq 0\\), which expression is equivalent to \\((x^{" + a + "})^{" + b + "}\\)?";
        ansTex = "x^{" + (a * b) + "}";
        steps = [
          "When raising a power to a power, multiply the exponents: \\((x^a)^b = x^{ab}\\).",
          "So \\((x^{" + a + "})^{" + b + "} = x^{" + (a * b) + "}\\)."
        ];
        formatted = makeMC({ tex: ansTex, value: "xp" + (a * b) }, [
          { tex: "x^{" + (a + b) + "}", value: "add" },
          { tex: "x^{" + (a - b) + "}", value: "sub" },
          { tex: a + "x^{" + b + "}", value: "coef" }
        ], rng);
        return finish(stem, steps, formatted);
      } else if (kind === "quot") {
        const a = irand(rng, 5, 10);
        const b = irand(rng, 1, 4);
        stem = "If \\(x \\neq 0\\), which expression is equivalent to \\(\\dfrac{x^{" + a + "}}{x^{" + b + "}}\\)?";
        ansTex = "x^{" + (a - b) + "}";
        steps = [
          "When dividing powers with the same base, subtract the exponents: \\(\\dfrac{x^a}{x^b} = x^{a-b}\\).",
          "So \\(\\dfrac{x^{" + a + "}}{x^{" + b + "}} = x^{" + (a - b) + "}\\)."
        ];
        formatted = makeMC({ tex: ansTex, value: "xp" + (a - b) }, [
          { tex: "x^{" + (a + b) + "}", value: "add" },
          { tex: "x^{" + (a * b) + "}", value: "mul" },
          { tex: "x^{" + (b - a) + "}", value: "flip" }
        ], rng);
        return finish(stem, steps, formatted);
      }
      const a = irand(rng, 2, 5);
      stem = "If \\(x \\neq 0\\), which expression is equivalent to \\(x^{-" + a + "}\\)?";
      ansTex = "\\frac{1}{x^{" + a + "}}";
      steps = [
        "A negative exponent moves the power to the denominator: \\(x^{-a} = \\dfrac{1}{x^a}\\).",
        "So \\(x^{-" + a + "} = \\dfrac{1}{x^{" + a + "}}\\)."
      ];
      formatted = makeMC({ tex: ansTex, value: "inv" + a }, [
        { tex: "-x^{" + a + "}", value: "neg" },
        { tex: "\\frac{-1}{x^{" + a + "}}", value: "negfrac" },
        { tex: "x^{" + a + "}", value: "drop" }
      ], rng);
      return finish(stem, steps, formatted);
    } else {
      const a = irand(rng, 2, 4);
      const b = irand(rng, 2, 3);
      const c = irand(rng, 2, 3);
      const d = irand(rng, 1, 3);
      const e = irand(rng, 1, 3);
      const xe = a * c - d;
      const ye = b * c - e;
      stem = "If \\(x \\neq 0\\) and \\(y \\neq 0\\), which expression is equivalent to \\(\\dfrac{(x^{" + a + "} y^{" + b + "})^{" + c + "}}{x^{" + d + "} y^{" + e + "}}\\)?";
      ansTex = "x^{" + xe + "} y^{" + ye + "}";
      if (ye < 0 && xe >= 0) ansTex = "\\frac{x^{" + xe + "}}{y^{" + (-ye) + "}}";
      else if (xe < 0 && ye >= 0) ansTex = "\\frac{y^{" + ye + "}}{x^{" + (-xe) + "}}";
      else if (xe < 0 && ye < 0) ansTex = "\\frac{1}{x^{" + (-xe) + "} y^{" + (-ye) + "}}";
      steps = [
        "First apply the power to a product: \\((x^{" + a + "} y^{" + b + "})^{" + c + "} = x^{" + (a * c) + "} y^{" + (b * c) + "}\\).",
        "Then divide: \\(\\dfrac{x^{" + (a * c) + "} y^{" + (b * c) + "}}{x^{" + d + "} y^{" + e + "}} = x^{" + xe + "} y^{" + ye + "}\\).",
        "This is equivalent to \\(" + ansTex + "\\)."
      ];
      formatted = makeMC({ tex: ansTex, value: "x" + xe + "y" + ye }, [
        { tex: "x^{" + (a * c + d) + "} y^{" + (b * c + e) + "}", value: "add" },
        { tex: "x^{" + (a + c - d) + "} y^{" + (b + c - e) + "}", value: "addfirst" },
        { tex: "x^{" + (a * c) + "} y^{" + (b * c) + "}", value: "noden" }
      ], rng);
      return finish(stem, steps, formatted);
    }
  }

  function genExpVsLinear(diff, rng, opts) {
    let stem, steps, ans, formatted;
    if (diff === "easy") {
      const kind = pick(rng, ["identify", "evalL", "evalE"]);
      if (kind === "identify") {
        const start = pick(rng, [3, 4, 5, 6, 8]);
        const add = pick(rng, [2, 3, 4, 5, 6]);
        const mul = pick(rng, [2, 3]);
        const linear = rng() < 0.5;
        const vals = [];
        let v = start;
        for (let i = 0; i < 4; i++) { vals.push(v); v = linear ? v + add : v * mul; }
        stem = "The table shows the value of \\(y\\) for four equally spaced values of \\(t\\).<br><table class=\"data\"><thead><tr><th>\\(t\\)</th><th>0</th><th>1</th><th>2</th><th>3</th></tr></thead><tbody><tr><th>\\(y\\)</th>" +
          vals.map(function (n) { return "<td>" + n + "</td>"; }).join("") + "</tr></tbody></table>Which statement best describes the relationship?";
        const correct = linear
          ? "Linear: \\(y\\) increases by " + add + " each time \\(t\\) increases by 1"
          : "Exponential: \\(y\\) is multiplied by " + mul + " each time \\(t\\) increases by 1";
        const wrong = linear
          ? [
              { text: "Exponential: \\(y\\) is multiplied by " + add + " each time \\(t\\) increases by 1", value: "e1" },
              { text: "Exponential: \\(y\\) doubles each time \\(t\\) increases by 1", value: "e2" },
              { text: "Linear: \\(y\\) increases by " + start + " each time \\(t\\) increases by 1", value: "l2" }
            ]
          : [
              { text: "Linear: \\(y\\) increases by " + (vals[1] - vals[0]) + " each time \\(t\\) increases by 1", value: "l1" },
              { text: "Linear: \\(y\\) increases by " + start + " each time \\(t\\) increases by 1", value: "l2" },
              { text: "Exponential: \\(y\\) is multiplied by " + (mul + 1) + " each time \\(t\\) increases by 1", value: "e2" }
            ];
        steps = linear
          ? ["Look at the first differences of \\(y\\): they are all " + add + ".", "Constant differences mean the relationship is linear, with a constant increase of " + add + "."]
          : ["Look at the ratios of consecutive \\(y\\)-values: each term is " + mul + " times the previous term.", "A constant ratio means the relationship is exponential, with a constant factor of " + mul + "."];
        return finish(stem, steps, packTextMC({ text: correct, value: "ok" }, wrong, rng));
      } else if (kind === "evalL") {
        const start = pick(rng, [10, 15, 20, 25, 40]);
        const add = pick(rng, [4, 5, 6, 8, 10, 12]);
        const t = irand(rng, 4, 9);
        ans = start + add * t;
        stem = "A savings jar starts with \\($" + start + "\\) and then \\($" + add + "\\) is added at the end of each week. How many dollars will be in the jar at the end of week \\(" + t + "\\)?";
        steps = [
          "This is linear growth: the amount after \\(t\\) weeks is \\(" + start + " + " + add + "t\\).",
          "Substitute \\(t = " + t + "\\): \\(" + start + " + " + add + "(" + t + ") = " + ans + "\\)."
        ];
      } else {
        const start = pick(rng, [2, 3, 4, 5, 6]);
        const mul = pick(rng, [2, 3]);
        const stepsN = irand(rng, 3, 5);
        ans = start * Math.pow(mul, stepsN);
        stem = "A culture starts with \\(" + start + "\\) cells and " + (mul === 2 ? "doubles" : "triples") + " every hour. How many cells will there be after \\(" + stepsN + "\\) hours?";
        steps = [
          "This is exponential growth: after \\(t\\) hours the count is \\(" + start + " \\cdot " + mul + "^{t}\\).",
          "Substitute \\(t = " + stepsN + "\\): \\(" + start + " \\cdot " + mul + "^{" + stepsN + "} = " + start + " \\cdot " + Math.pow(mul, stepsN) + " = " + ans + "\\)."
        ];
      }
    } else if (diff === "medium") {
      const start = pick(rng, [20, 25, 40, 50, 80, 100]);
      const mul = pick(rng, [2, 3]);
      const period = pick(rng, [2, 3, 4]);
      const periods = pick(rng, [2, 3, 4]);
      const time = period * periods;
      ans = start * Math.pow(mul, periods);
      const verb = mul === 2 ? "doubles" : "triples";
      stem = "A population starts at \\(" + start + "\\) and " + verb + " every \\(" + period + "\\) years. What is the population after \\(" + time + "\\) years?";
      steps = [
        "The number of doubling/tripling periods is \\(" + time + " \\div " + period + " = " + periods + "\\).",
        "The population is \\(" + start + " \\cdot " + mul + "^{" + periods + "} = " + start + " \\cdot " + Math.pow(mul, periods) + " = " + ans + "\\)."
      ];
    } else {
      const a0 = pick(rng, [40, 50, 60, 80]);
      const add = pick(rng, [20, 25, 30, 40]);
      const b0 = pick(rng, [10, 12, 15, 16, 20]);
      const mul = 2;
      const t = pick(rng, [4, 5, 6]);
      const lin = a0 + add * t;
      const exp = b0 * Math.pow(mul, t);
      const ask = pick(rng, ["which", "diff", "expval"]);
      if (ask === "expval") {
        ans = exp;
        stem = "Model A is linear: \\(A(t) = " + a0 + " + " + add + "t\\). Model B is exponential: \\(B(t) = " + b0 + " \\cdot " + mul + "^{t}\\). What is the value of \\(B(" + t + ")\\)?";
        steps = [
          "Substitute \\(t = " + t + "\\) into the exponential model.",
          "\\(B(" + t + ") = " + b0 + " \\cdot " + mul + "^{" + t + "} = " + b0 + " \\cdot " + Math.pow(mul, t) + " = " + exp + "\\)."
        ];
      } else if (ask === "diff") {
        ans = exp - lin;
        stem = "Model A is linear: \\(A(t) = " + a0 + " + " + add + "t\\). Model B is exponential: \\(B(t) = " + b0 + " \\cdot " + mul + "^{t}\\). By how much is \\(B(" + t + ")\\) greater than \\(A(" + t + ")\\)?";
        steps = [
          "\\(A(" + t + ") = " + a0 + " + " + add + "(" + t + ") = " + lin + "\\).",
          "\\(B(" + t + ") = " + b0 + " \\cdot " + mul + "^{" + t + "} = " + exp + "\\).",
          "The difference is \\(" + exp + " - " + lin + " = " + (exp - lin) + "\\)."
        ];
      } else {
        stem = "Model A is linear: \\(A(t) = " + a0 + " + " + add + "t\\). Model B is exponential: \\(B(t) = " + b0 + " \\cdot " + mul + "^{t}\\). Which model is greater at \\(t = " + t + "\\), and what is that greater value?";
        const greater = exp > lin ? "B" : "A";
        const val = Math.max(exp, lin);
        const other = val === exp ? lin : exp;
        steps = [
          "\\(A(" + t + ") = " + a0 + " + " + add + "(" + t + ") = " + lin + "\\).",
          "\\(B(" + t + ") = " + b0 + " \\cdot " + mul + "^{" + t + "} = " + exp + "\\).",
          "Model " + greater + " is greater, with value \\(" + val + "\\)."
        ];
        return finish(stem, steps, packTextMC(
          { text: "Model " + greater + ", with value " + val, value: greater + String(val) },
          [
            { text: "Model " + (greater === "A" ? "B" : "A") + ", with value " + other, value: "wrongm" },
            { text: "Model " + greater + ", with value " + other, value: "wrongv" },
            { text: "The two models are equal, with value " + lin, value: "eq" }
          ], rng));
      }
    }
    formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, ans * 2, Math.round(ans / 2), ans + 10], rng);
    return finish(stem, steps, formatted);
  }

  function genQuadratics(diff, rng, opts) {
    let stem, steps, ans, ansTex, formatted;
    if (diff === "easy") {
      const h = irand(rng, -6, 6);
      const k = irand(rng, -8, 8);
      const a = pick(rng, [-3, -2, -1, 1, 2, 3]);
      const inner = h === 0 ? "x^2" : "(x " + (h >= 0 ? "- " + h : "+ " + (-h)) + ")^{2}";
      const vf2 = "y = " + (Math.abs(a) === 1 ? (a < 0 ? "-" : "") : a) + inner + (k >= 0 ? " + " + k : " - " + (-k));
      if (rng() < 0.6) {
        stem = "The graph of \\(" + vf2 + "\\) is a parabola. What is the \\(x\\)-coordinate of its vertex?";
        ans = h;
        steps = [
          "A quadratic in vertex form \\(y = a(x - h)^2 + k\\) has vertex \\((h, k)\\).",
          "Here \\(h = " + h + "\\), so the \\(x\\)-coordinate of the vertex is \\(" + h + "\\)."
        ];
      } else {
        stem = "The graph of \\(" + vf2 + "\\) is a parabola. What is the \\(y\\)-coordinate of its vertex?";
        ans = k;
        steps = [
          "A quadratic in vertex form \\(y = a(x - h)^2 + k\\) has vertex \\((h, k)\\).",
          "Here \\(k = " + k + "\\), so the \\(y\\)-coordinate of the vertex is \\(" + k + "\\)."
        ];
      }
      formatted = wantGrid(rng, opts, true)
        ? makeGrid(ans)
        : makeMC(ans, [k, h, -h, -k, h + 1, k - 1, a], rng);
      return finish(stem, steps, formatted);
    } else if (diff === "medium") {
      const r1 = irand(rng, -6, 6);
      let r2 = irand(rng, -6, 6);
      if (r2 === r1) r2 = r1 + nz(rng, 1, 3);
      const a = pick(rng, [1, 1, 1, 2, -1]);
      const b = -a * (r1 + r2);
      const c = a * r1 * r2;
      const std = poly([[a, "x^{2}"], [b, "x"], [c, ""]]);
      const kind = pick(rng, ["roots", "vertex-std", "sumprod"]);
      if (kind === "roots") {
        stem = "What is the product of the solutions to \\(" + std + " = 0\\)?";
        ans = r1 * r2;
        steps = [
          "The equation factors as \\(" + (a === 1 ? "" : a + "") + "(x - (" + r1 + "))(x - (" + r2 + ")) = 0\\).",
          "The solutions are \\(x = " + r1 + "\\) and \\(x = " + r2 + "\\).",
          "Their product is \\(" + (r1 * r2) + "\\). (You can also use that the product of the roots is \\(c/a = " + fracTex(c, a) + "\\).)"
        ];
        formatted = wantGrid(rng, opts, true)
          ? makeGrid(ans)
          : makeMC(ans, [r1 + r2, r1, r2, -(r1 * r2), r1 * r2 + 1], rng);
        return finish(stem, steps, formatted);
      } else if (kind === "sumprod") {
        stem = "What is the sum of the solutions to \\(" + std + " = 0\\)?";
        ans = r1 + r2;
        steps = [
          "For \\(ax^2 + bx + c = 0\\), the sum of the solutions is \\(-b/a\\).",
          "Here \\(-b/a = " + fracTex(-b, a) + " = " + (r1 + r2) + "\\)."
        ];
        formatted = wantGrid(rng, opts, true)
          ? makeGrid(ans)
          : makeMC(ans, [r1 * r2, -(r1 + r2), r1, r2, r1 + r2 + 1], rng);
        return finish(stem, steps, formatted);
      }
      const hv = simpl(-b, 2 * a);
      const hn = hv[0], hd = hv[1];
      stem = "The graph of \\(y = " + std + "\\) is a parabola. What is the \\(x\\)-coordinate of its vertex?";
      steps = [
        "The \\(x\\)-coordinate of the vertex is \\(x = -\\dfrac{b}{2a}\\).",
        "Here \\(a = " + a + "\\) and \\(b = " + b + "\\), so \\(x = " + fracTex(-b, 2 * a) + " = " + fracTex(hn, hd) + "\\)."
      ];
      ans = fracStr(hn, hd);
      ansTex = fracTex(hn, hd);
      formatted = wantGrid(rng, opts, true)
        ? makeGrid(ans, wrap(ansTex))
        : makeMC({ tex: ansTex, value: ans }, numericFracDistractors(ans, rng), rng);
      return finish(stem, steps, formatted);
    } else {
      const kind = pick(rng, ["count", "disc", "k"]);
      if (kind === "k") {
        const h = irand(rng, 2, 6);
        const largest = h * h - 1;
        stem = "What is the largest integer value of \\(k\\) such that \\(x^{2} - " + (2 * h) + "x + k = 0\\) has two distinct real solutions?";
        steps = [
          "The discriminant is \\(D = (" + (2 * h) + ")^2 - 4(1)(k) = " + (4 * h * h) + " - 4k\\).",
          "Two distinct real solutions require \\(D &gt; 0\\): \\(" + (4 * h * h) + " - 4k &gt; 0\\), so \\(k &lt; " + (h * h) + "\\).",
          "The largest integer \\(k\\) is therefore \\(" + largest + "\\)."
        ];
        formatted = wantGrid(rng, opts, true)
          ? makeGrid(largest)
          : makeMC(largest, [h * h, h * h + 1, 2 * h, largest - 1, 0], rng);
        return finish(stem, steps, formatted);
      }
      let a, b, c, D;
      const want = pick(rng, [2, 2, 1, 0]);
      if (want === 2) {
        a = pick(rng, [1, 2, -1, 3]);
        const r1 = irand(rng, -5, 5);
        let r2 = irand(rng, -5, 5);
        if (r2 === r1) r2 = r1 + 2;
        b = -a * (r1 + r2);
        c = a * r1 * r2;
        D = b * b - 4 * a * c;
      } else if (want === 1) {
        a = pick(rng, [1, 2, 3]);
        const r = irand(rng, -5, 5);
        b = -2 * a * r;
        c = a * r * r;
        D = 0;
      } else {
        a = pick(rng, [1, 2, 3]);
        b = irand(rng, -5, 5);
        c = Math.floor((b * b) / (4 * a)) + irand(rng, 1, 5);
        D = b * b - 4 * a * c;
        if (D >= 0) c += 3 + Math.abs(D);
        D = b * b - 4 * a * c;
      }
      const std = poly([[a, "x^{2}"], [b, "x"], [c, ""]]);
      if (kind === "disc") {
        stem = "What is the discriminant of the quadratic equation \\(" + std + " = 0\\)?";
        ans = D;
        steps = [
          "The discriminant is \\(D = b^{2} - 4ac\\).",
          "Here \\(a = " + a + "\\), \\(b = " + b + "\\), and \\(c = " + c + "\\).",
          "So \\(D = (" + b + ")^{2} - 4(" + a + ")(" + c + ") = " + (b * b) + " - " + (4 * a * c) + " = " + D + "\\)."
        ];
        formatted = wantGrid(rng, opts, true)
          ? makeGrid(ans)
          : makeMC(ans, [D + 4, D - 4, -D, 4 * a * c, b * b], rng);
        return finish(stem, steps, formatted);
      }
      const nsol = D > 0 ? 2 : D === 0 ? 1 : 0;
      stem = "How many distinct real solutions does the equation \\(" + std + " = 0\\) have?";
      steps = [
        "Compute the discriminant \\(D = b^{2} - 4ac = (" + b + ")^{2} - 4(" + a + ")(" + c + ") = " + D + "\\).",
        D > 0 ? "Because \\(D &gt; 0\\), there are two distinct real solutions."
          : D === 0 ? "Because \\(D = 0\\), there is exactly one distinct real solution (a repeated root)."
          : "Because \\(D &lt; 0\\), there are no real solutions."
      ];
      formatted = wantGrid(rng, opts, true)
        ? makeGrid(nsol)
        : makeMC(nsol, [0, 1, 2, 3], rng);
      return finish(stem, steps, formatted);
    }
  }

  function genFunctions(diff, rng, opts) {
    let stem, steps, ans;
    if (diff === "easy") {
      const a = nz(rng, -6, 6);
      const b = irand(rng, -9, 9);
      const x = irand(rng, -6, 8);
      ans = a * x + b;
      stem = "If \\(f(x) = " + linTex(a, b) + "\\), what is the value of \\(f(" + x + ")\\)?";
      steps = [
        "Substitute \\(x = " + x + "\\) into the rule for \\(f\\).",
        "\\(f(" + x + ") = " + a + "(" + x + ")" + (b >= 0 ? " + " + b : " - " + (-b)) + " = " + ans + "\\)."
      ];
    } else if (diff === "medium") {
      const a = nz(rng, 1, 5);
      const b = irand(rng, -6, 6);
      const c = nz(rng, 1, 5);
      const d = irand(rng, -6, 6);
      const n = irand(rng, -4, 6);
      if (rng() < 0.55) {
        const gn = c * n + d;
        ans = a * gn + b;
        stem = "If \\(f(x) = " + linTex(a, b) + "\\) and \\(g(x) = " + linTex(c, d) + "\\), what is the value of \\(f(g(" + n + "))\\)?";
        steps = [
          "Evaluate the inner function first: \\(g(" + n + ") = " + c + "(" + n + ")" + (d >= 0 ? " + " + d : " - " + (-d)) + " = " + gn + "\\).",
          "Then \\(f(g(" + n + ")) = f(" + gn + ") = " + a + "(" + gn + ")" + (b >= 0 ? " + " + b : " - " + (-b)) + " = " + ans + "\\)."
        ];
      } else {
        const h = nz(rng, 1, 4);
        const k = nz(rng, -5, 5);
        const x = irand(rng, -3, 6);
        ans = a * (x - h) + b + k;
        stem = "If \\(f(x) = " + linTex(a, b) + "\\) and \\(g(x) = f(x " + (h >= 0 ? "- " + h : "+ " + (-h)) + ") " + (k >= 0 ? "+ " + k : "- " + (-k)) + "\\), what is the value of \\(g(" + x + ")\\)?";
        steps = [
          "First find the inner input: \\(" + x + (h >= 0 ? " - " + h : " + " + (-h)) + " = " + (x - h) + "\\).",
          "\\(f(" + (x - h) + ") = " + a + "(" + (x - h) + ")" + (b >= 0 ? " + " + b : " - " + (-b)) + " = " + (a * (x - h) + b) + "\\).",
          "Then add \\(" + k + "\\): \\(g(" + x + ") = " + (a * (x - h) + b) + " + (" + k + ") = " + ans + "\\)."
        ];
      }
    } else {
      const h = nz(rng, 1, 5);
      const k = nz(rng, -6, 6);
      const input = irand(rng, -4, 8);
      const fval = irand(rng, -8, 10);
      const x0 = input + h;
      ans = fval + k;
      stem = "The function \\(f\\) satisfies \\(f(" + input + ") = " + fval + "\\). If \\(g(x) = f(x " + (h >= 0 ? "- " + h : "+ " + (-h)) + ") " + (k >= 0 ? "+ " + k : "- " + (-k)) + "\\), what is the value of \\(g(" + x0 + ")\\)?";
      steps = [
        "\\(g(" + x0 + ") = f(" + x0 + (h >= 0 ? " - " + h : " + " + (-h)) + ") " + (k >= 0 ? "+ " + k : "- " + (-k)) + " = f(" + input + ") " + (k >= 0 ? "+ " + k : "- " + (-k)) + "\\).",
        "Substitute the given value: \\(" + fval + " + (" + k + ") = " + ans + "\\)."
      ];
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, ans + 2, -ans, 0, ans - 3], rng);
    return finish(stem, steps, formatted);
  }

  function genPercentages(diff, rng, opts) {
    let stem, steps, ans;
    if (diff === "easy") {
      const n = pick(rng, [20, 40, 60, 80, 100, 200, 120, 48, 36]);
      const p = pick(rng, [10, 15, 20, 25, 30, 40, 50, 75]);
      ans = (p * n) / 100;
      stem = "What is \\(" + p + "\\%\\) of \\(" + n + "\\)?";
      steps = [
        "Compute \\(\\dfrac{" + p + "}{100} \\cdot " + n + " = \\dfrac{" + (p * n) + "}{100} = " + ans + "\\)."
      ];
    } else if (diff === "medium") {
      const kind = pick(rng, ["inc", "dec", "whatpct"]);
      if (kind === "whatpct") {
        const b = pick(rng, [20, 25, 40, 50, 80, 100, 200]);
        const p = pick(rng, [10, 15, 20, 25, 30, 40, 50, 60, 80]);
        const a = (p * b) / 100;
        ans = p;
        stem = "The number \\(" + a + "\\) is what percent of \\(" + b + "\\)?";
        steps = [
          "Compute \\(\\dfrac{" + a + "}{" + b + "} \\times 100 = " + p + "\\).",
          "So \\(" + a + "\\) is \\(" + p + "\\%\\) of \\(" + b + "\\)."
        ];
      } else {
        const base = pick(rng, [40, 50, 60, 80, 100, 120, 150, 200]);
        const p = pick(rng, [10, 15, 20, 25, 30, 40, 50]);
        if (kind === "inc") {
          ans = base * (100 + p) / 100;
          stem = "A price of \\($" + base + "\\) increases by \\(" + p + "\\%\\). What is the new price, in dollars?";
          steps = [
            "A " + p + "% increase multiplies the original amount by \\(1 + \\dfrac{" + p + "}{100} = " + ((100 + p) / 100) + "\\).",
            "The new price is \\(" + base + " \\times " + ((100 + p) / 100) + " = " + ans + "\\)."
          ];
        } else {
          ans = base * (100 - p) / 100;
          stem = "A price of \\($" + base + "\\) decreases by \\(" + p + "\\%\\). What is the new price, in dollars?";
          steps = [
            "A " + p + "% decrease multiplies the original amount by \\(1 - \\dfrac{" + p + "}{100} = " + ((100 - p) / 100) + "\\).",
            "The new price is \\(" + base + " \\times " + ((100 - p) / 100) + " = " + ans + "\\)."
          ];
        }
      }
    } else {
      if (rng() < 0.5) {
        const base = pick(rng, [80, 100, 120, 150, 200, 250]);
        const off = pick(rng, [10, 20, 25, 40]);
        const tax = pick(rng, [5, 8, 10]);
        const after = base * (100 - off) / 100;
        ans = after * (100 + tax) / 100;
        if (Math.abs(ans * 10 - Math.round(ans * 10)) > 1e-9) {
          ans = 200 * 0.8 * 1.1;
          stem = "A \\($200\\) item is discounted by \\(20\\%\\), and then a \\(10\\%\\) sales tax is added to the discounted price. What is the final price, in dollars?";
          steps = [
            "After the discount: \\(200 \\times 0.8 = 160\\).",
            "After tax: \\(160 \\times 1.1 = 176\\).",
            "The changes stack by multiplication, not by adding the percents."
          ];
        } else {
          stem = "A \\($" + base + "\\) item is discounted by \\(" + off + "\\%\\), and then a \\(" + tax + "\\%\\) sales tax is added to the discounted price. What is the final price, in dollars?";
          steps = [
            "After the discount: \\(" + base + " \\times " + ((100 - off) / 100) + " = " + after + "\\).",
            "After tax: \\(" + after + " \\times " + ((100 + tax) / 100) + " = " + ans + "\\).",
            "The changes stack by multiplication, not by adding the percents."
          ];
        }
      } else {
        const p = pick(rng, [20, 25, 30, 40, 50]);
        if (rng() < 0.5) {
          const original = pick(rng, [40, 50, 60, 80, 100, 120]);
          const nv = original * (100 + p) / 100;
          ans = original;
          stem = "After a \\(" + p + "\\%\\) increase, a quantity is \\(" + nv + "\\). What was the original quantity?";
          steps = [
            "Let the original amount be \\(x\\). Then \\(x \\left(1 + \\dfrac{" + p + "}{100}\\right) = " + nv + "\\).",
            "So \\(x = " + nv + " \\div " + ((100 + p) / 100) + " = " + original + "\\)."
          ];
        } else {
          const original = pick(rng, [40, 50, 60, 80, 100, 120, 160, 200]);
          const nv = original * (100 - p) / 100;
          ans = original;
          stem = "After a \\(" + p + "\\%\\) decrease, a quantity is \\(" + nv + "\\). What was the original quantity?";
          steps = [
            "Let the original amount be \\(x\\). Then \\(x \\left(1 - \\dfrac{" + p + "}{100}\\right) = " + nv + "\\).",
            "So \\(x = " + nv + " \\div " + ((100 - p) / 100) + " = " + original + "\\)."
          ];
        }
      }
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 5, ans - 5, ans * 2, Math.round(ans * 0.8), ans + 10], rng);
    return finish(stem, steps, formatted);
  }

  function genRatiosUnits(diff, rng, opts) {
    let stem, steps, ans;
    if (diff === "easy") {
      const a = irand(rng, 2, 7);
      let b = irand(rng, 2, 9);
      if (b === a) b = a + 1;
      const k = irand(rng, 3, 12);
      const partA = a * k;
      const partB = b * k;
      const ask = pick(rng, ["b", "total", "a"]);
      if (ask === "b") {
        stem = "Two quantities are in the ratio \\(" + a + " : " + b + "\\). If the first quantity is \\(" + partA + "\\), what is the second quantity?";
        ans = partB;
        steps = [
          "Write the proportion \\(\\dfrac{" + a + "}{" + b + "} = \\dfrac{" + partA + "}{x}\\).",
          "Cross-multiply: \\(" + a + "x = " + b + "\\cdot" + partA + " = " + (b * partA) + "\\), so \\(x = " + partB + "\\)."
        ];
      } else if (ask === "a") {
        stem = "Two quantities are in the ratio \\(" + a + " : " + b + "\\). If the second quantity is \\(" + partB + "\\), what is the first quantity?";
        ans = partA;
        steps = [
          "Write the proportion \\(\\dfrac{" + a + "}{" + b + "} = \\dfrac{x}{" + partB + "}\\).",
          "Cross-multiply: \\(" + b + "x = " + a + "\\cdot" + partB + "\\), so \\(x = " + partA + "\\)."
        ];
      } else {
        stem = "A whole is divided into two parts in the ratio \\(" + a + " : " + b + "\\). If the total is \\(" + (partA + partB) + "\\), what is the larger part?";
        ans = Math.max(partA, partB);
        steps = [
          "The parts are \\(\\dfrac{" + a + "}{" + (a + b) + "}\\) and \\(\\dfrac{" + b + "}{" + (a + b) + "}\\) of the total.",
          "The larger part is \\(\\dfrac{" + Math.max(a, b) + "}{" + (a + b) + "} \\cdot " + (partA + partB) + " = " + ans + "\\)."
        ];
      }
    } else if (diff === "medium") {
      const kind = pick(rng, ["hours", "speed", "recipe"]);
      if (kind === "hours") {
        const hours = pick(rng, [2, 3, 4, 5]);
        const extra = pick(rng, [15, 20, 30, 45]);
        ans = hours * 60 + extra;
        stem = "A film is \\(" + hours + "\\) hours and \\(" + extra + "\\) minutes long. What is its length in minutes?";
        steps = [
          "There are 60 minutes in an hour, so \\(" + hours + "\\) hours is \\(" + (hours * 60) + "\\) minutes.",
          "Add the remaining \\(" + extra + "\\) minutes: \\(" + (hours * 60) + " + " + extra + " = " + ans + "\\)."
        ];
      } else if (kind === "speed") {
        const speed = pick(rng, [20, 30, 40, 48, 50, 60]);
        const hd = pick(rng, [2, 4]);
        const hn = pick(rng, [1, 3]);
        const pair = simpl(hn, hd);
        const hnn = pair[0], hdd = pair[1];
        const dist = speed * hnn / hdd;
        if (Math.abs(dist * 2 - Math.round(dist * 2)) > 1e-9) {
          ans = 60;
          stem = "A train travels \\(45\\) miles in \\(\\dfrac{3}{4}\\) of an hour. What is its average speed in miles per hour?";
          steps = [
            "Average speed is distance divided by time: \\(45 \\div \\dfrac{3}{4} = 45 \\times \\dfrac{4}{3} = 60\\)."
          ];
        } else {
          ans = speed;
          stem = "A train travels \\(" + numTex(dist) + "\\) miles in \\(" + fracTex(hnn, hdd) + "\\) of an hour. What is its average speed in miles per hour?";
          steps = [
            "Average speed is distance divided by time.",
            "\\(" + numTex(dist) + " \\div " + fracTex(hnn, hdd) + " = " + numTex(dist) + " \\times " + fracTex(hdd, hnn) + " = " + speed + "\\)."
          ];
        }
      } else {
        const a = irand(rng, 2, 5);
        const k = irand(rng, 2, 5);
        const serve = pick(rng, [4, 6, 8]);
        const newServe = serve * k;
        ans = a * k;
        stem = "A recipe for \\(" + serve + "\\) servings uses \\(" + a + "\\) cups of flour. How many cups of flour are needed to make \\(" + newServe + "\\) servings?";
        steps = [
          "The scale factor is \\(\\dfrac{" + newServe + "}{" + serve + "} = " + k + "\\).",
          "Multiply the flour by this factor: \\(" + a + " \\times " + k + " = " + ans + "\\)."
        ];
      }
    } else {
      if (rng() < 0.5) {
        const a = irand(rng, 2, 4);
        const b = irand(rng, 2, 5);
        const c = irand(rng, 2, 5);
        const k = irand(rng, 2, 6);
        const total = (a + b + c) * k;
        const ask = pick(rng, [0, 1, 2]);
        const parts = [a, b, c];
        const names = ["first", "second", "third"];
        ans = parts[ask] * k;
        stem = "A total of \\(" + total + "\\) tokens is split among three people in the ratio \\(" + a + " : " + b + " : " + c + "\\). How many tokens does the " + names[ask] + " person receive?";
        steps = [
          "The total number of parts is \\(" + a + " + " + b + " + " + c + " = " + (a + b + c) + "\\).",
          "Each part is worth \\(" + total + " \\div " + (a + b + c) + " = " + k + "\\) tokens.",
          "The " + names[ask] + " person receives \\(" + parts[ask] + " \\times " + k + " = " + ans + "\\) tokens."
        ];
      } else {
        const mph = pick(rng, [15, 30, 45, 60, 75]);
        ans = mph * 22 / 15;
        stem = "A car travels at a constant speed of \\(" + mph + "\\) miles per hour. What is this speed in feet per second? (1 mile = 5,280 feet)";
        steps = [
          "Convert miles per hour to feet per second by multiplying by \\(\\dfrac{5{,}280\\text{ feet}}{1\\text{ mile}}\\) and \\(\\dfrac{1\\text{ hour}}{3{,}600\\text{ seconds}}\\).",
          "\\(" + mph + " \\cdot \\dfrac{5280}{3600} = " + mph + " \\cdot \\dfrac{22}{15} = " + ans + "\\)."
        ];
      }
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, ans * 2, Math.round(ans / 2), ans + 5], rng);
    return finish(stem, steps, formatted);
  }

  function genStatistics(diff, rng, opts) {
    function listTex(arr) { return arr.join(", "); }
    let stem, steps, ans;
    if (diff === "easy") {
      const n = pick(rng, [5, 6, 7]);
      const arr = [];
      for (let i = 0; i < n; i++) arr.push(irand(rng, 2, 20));
      if (rng() < 0.5) {
        const sum = arr.reduce(function (s, v) { return s + v; }, 0);
        const targetMean = irand(rng, 6, 16);
        const newLast = targetMean * n - (sum - arr[n - 1]);
        if (newLast > 0 && newLast < 40) arr[n - 1] = newLast;
        const sum2 = arr.reduce(function (s, v) { return s + v; }, 0);
        ans = sum2 / n;
        stem = "What is the mean of the data set \\(" + listTex(arr) + "\\)?";
        steps = [
          "Add the values: \\(" + arr.join(" + ") + " = " + sum2 + "\\).",
          "Divide by the number of values: \\(" + sum2 + " \\div " + n + " = " + ans + "\\)."
        ];
      } else {
        const sorted = arr.slice().sort(function (x, y) { return x - y; });
        if (n % 2 === 1) ans = sorted[(n - 1) / 2];
        else ans = (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
        stem = "What is the median of the data set \\(" + listTex(arr) + "\\)?";
        steps = [
          "First put the values in order: \\(" + listTex(sorted) + "\\).",
          n % 2 === 1
            ? "There are " + n + " values, so the median is the middle value, \\(" + ans + "\\)."
            : "There are " + n + " values, so the median is the mean of the two middle values: \\(" + numTex(ans) + "\\)."
        ];
      }
    } else if (diff === "medium") {
      const n = pick(rng, [5, 6, 8]);
      const mean = irand(rng, 8, 20);
      const known = [];
      for (let i = 0; i < n - 1; i++) known.push(irand(rng, 2, 25));
      const missing = mean * n - known.reduce(function (s, v) { return s + v; }, 0);
      ans = missing;
      stem = "The mean of \\(" + n + "\\) numbers is \\(" + mean + "\\). " + (n - 1) + " of the numbers are \\(" + listTex(known) + "\\). What is the remaining number?";
      steps = [
        "The sum of all " + n + " numbers is \\(" + n + " \\times " + mean + " = " + (mean * n) + "\\).",
        "The known numbers add to \\(" + known.reduce(function (s, v) { return s + v; }, 0) + "\\).",
        "The remaining number is \\(" + (mean * n) + " - " + known.reduce(function (s, v) { return s + v; }, 0) + " = " + missing + "\\)."
      ];
    } else {
      if (rng() < 0.55) {
        const n = pick(rng, [4, 5, 6]);
        const mean = irand(rng, 8, 16);
        const sum = mean * n;
        const extra = irand(rng, 2, 30);
        ans = fracStr(sum + extra, n + 1);
        const newMeanTex = fracTex(sum + extra, n + 1);
        stem = "A data set of \\(" + n + "\\) numbers has a mean of \\(" + mean + "\\). A new number, \\(" + extra + "\\), is added to the set. What is the mean of the " + (n + 1) + " numbers?";
        steps = [
          "The original sum is \\(" + n + " \\times " + mean + " = " + sum + "\\).",
          "The new sum is \\(" + sum + " + " + extra + " = " + (sum + extra) + "\\).",
          "The new mean is \\(\\dfrac{" + (sum + extra) + "}{" + (n + 1) + "} = " + newMeanTex + "\\)."
        ];
        const formatted = wantGrid(rng, opts, true)
          ? makeGrid(ans, wrap(newMeanTex))
          : makeMC({ tex: newMeanTex, value: ans }, numericFracDistractors(ans, rng).concat([mean, extra]), rng);
        return finish(stem, steps, formatted);
      }
      const a = irand(rng, 2, 10);
      const b = a + irand(rng, 2, 8);
      const c = b + irand(rng, 1, 6);
      const d = c + irand(rng, 1, 8);
      const arr = shuffle(rng, [a, b, c, d]);
      ans = (b + c) / 2;
      stem = "What is the median of the data set \\(" + listTex(arr) + "\\)?";
      steps = [
        "Put the values in order: \\(" + listTex([a, b, c, d]) + "\\).",
        "With 4 values, the median is the mean of the two middle numbers: \\(\\dfrac{" + b + " + " + c + "}{2} = " + numTex(ans) + "\\)."
      ];
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, ans + 2, 0, Math.round(Number(ans) * 2) || 4], rng);
    return finish(stem, steps, formatted);
  }

  function genProbability(diff, rng, opts) {
    const aX = irand(rng, 4, 18);
    const bX = irand(rng, 4, 16);
    const aY = irand(rng, 4, 18);
    const bY = irand(rng, 4, 16);
    const tX = aX + bX, tY = aY + bY, tA = aX + aY, tB = bX + bY, T = tX + tY;
    const labelA = pick(rng, ["Art", "Science", "Yes", "Bus"]);
    let labelB = pick(rng, ["Music", "History", "No", "Walk"]);
    if (labelB === labelA) labelB = "Other";
    const labelX = pick(rng, ["Juniors", "Morning", "Girls", "Team A"]);
    let labelY = pick(rng, ["Seniors", "Afternoon", "Boys", "Team B"]);
    if (labelY === labelX) labelY = "Group Y";
    const table = "<table class=\"data\"><thead><tr><th></th><th>" + labelA + "</th><th>" + labelB + "</th><th>Total</th></tr></thead><tbody>" +
      "<tr><th>" + labelX + "</th><td>" + aX + "</td><td>" + bX + "</td><td>" + tX + "</td></tr>" +
      "<tr><th>" + labelY + "</th><td>" + aY + "</td><td>" + bY + "</td><td>" + tY + "</td></tr>" +
      "<tr><th>Total</th><td>" + tA + "</td><td>" + tB + "</td><td>" + T + "</td></tr>" +
      "</tbody></table>";
    const intro = "The table below summarizes a survey of " + T + " students.<br>" + table;
    let stem, steps, n, d;
    if (diff === "easy") {
      const which = pick(rng, ["A", "B", "X", "Y"]);
      if (which === "A") { n = tA; d = T; stem = intro + "If one student is selected at random, what is the probability the student is in " + labelA + "?"; steps = ["This is the " + labelA + " total divided by the grand total: \\(" + fracTex(tA, T) + "\\)."]; }
      else if (which === "B") { n = tB; d = T; stem = intro + "If one student is selected at random, what is the probability the student is in " + labelB + "?"; steps = ["This is the " + labelB + " total divided by the grand total: \\(" + fracTex(tB, T) + "\\)."]; }
      else if (which === "X") { n = tX; d = T; stem = intro + "If one student is selected at random, what is the probability the student is in " + labelX + "?"; steps = ["This is the " + labelX + " total divided by the grand total: \\(" + fracTex(tX, T) + "\\)."]; }
      else { n = tY; d = T; stem = intro + "If one student is selected at random, what is the probability the student is in " + labelY + "?"; steps = ["This is the " + labelY + " total divided by the grand total: \\(" + fracTex(tY, T) + "\\)."]; }
    } else if (diff === "medium") {
      if (rng() < 0.65) {
        const useAX = rng() < 0.5;
        n = useAX ? aX : bY;
        d = T;
        const cell = useAX ? (labelX + " and " + labelA) : (labelY + " and " + labelB);
        stem = intro + "If one student is selected at random, what is the probability the student is in " + cell + "?";
        steps = [
          "\"And\" refers to a single cell of the table, which is \\(" + n + "\\).",
          "Divide by the grand total: \\(" + fracTex(n, T) + "\\)."
        ];
      } else {
        n = tA + tX - aX;
        d = T;
        stem = intro + "If one student is selected at random, what is the probability the student is in " + labelA + " or in " + labelX + " (or both)?";
        steps = [
          "Use \\(P(A \\text{ or } X) = P(A) + P(X) - P(A \\text{ and } X)\\).",
          "The count is \\(" + tA + " + " + tX + " - " + aX + " = " + n + "\\).",
          "The probability is \\(" + fracTex(n, T) + "\\)."
        ];
      }
    } else {
      const which = pick(rng, ["A|X", "X|A", "B|Y", "Y|B"]);
      if (which === "A|X") {
        n = aX; d = tX;
        stem = intro + "If one student is selected at random from " + labelX + ", what is the probability the student is in " + labelA + "?";
        steps = [
          "This is a conditional probability, so the new total is just the " + labelX + " row, which has \\(" + tX + "\\) students.",
          "Of those, \\(" + aX + "\\) are in " + labelA + ", so the probability is \\(" + fracTex(aX, tX) + "\\)."
        ];
      } else if (which === "X|A") {
        n = aX; d = tA;
        stem = intro + "If one student is selected at random from " + labelA + ", what is the probability the student is in " + labelX + "?";
        steps = [
          "This is a conditional probability, so the new total is just the " + labelA + " column, which has \\(" + tA + "\\) students.",
          "Of those, \\(" + aX + "\\) are in " + labelX + ", so the probability is \\(" + fracTex(aX, tA) + "\\)."
        ];
      } else if (which === "B|Y") {
        n = bY; d = tY;
        stem = intro + "If one student is selected at random from " + labelY + ", what is the probability the student is in " + labelB + "?";
        steps = [
          "Restrict to the " + labelY + " row, which has a total of \\(" + tY + "\\).",
          "Of those, \\(" + bY + "\\) are in " + labelB + ", so the probability is \\(" + fracTex(bY, tY) + "\\)."
        ];
      } else {
        n = bY; d = tB;
        stem = intro + "If one student is selected at random from " + labelB + ", what is the probability the student is in " + labelY + "?";
        steps = [
          "Restrict to the " + labelB + " column, which has a total of \\(" + tB + "\\).",
          "Of those, \\(" + bY + "\\) are in " + labelY + ", so the probability is \\(" + fracTex(bY, tB) + "\\)."
        ];
      }
    }
    const value = fracStr(n, d);
    const tex = fracTex(n, d);
    const dOff = [fracStr(n, d + 1), fracStr(n + 1, d), fracStr(d - n, d), fracStr(n, T), fracStr(T - n, T)];
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(value, wrap(tex))
      : makeMC({ tex: tex, value: value }, dOff, rng);
    return finish(stem, steps, formatted);
  }

  function genRightTrig(diff, rng, opts) {
    const triples = [[3, 4, 5], [5, 12, 13], [6, 8, 10], [7, 24, 25], [8, 15, 17], [9, 12, 15]];
    let stem, steps, ans, ansTex;
    if (diff === "easy") {
      const t = pick(rng, triples);
      const A = t[0], B = t[1], C = t[2];
      const fn = pick(rng, ["sin", "cos", "tan"]);
      let n, d, name;
      if (fn === "sin") { n = A; d = C; name = "\\sin"; }
      else if (fn === "cos") { n = B; d = C; name = "\\cos"; }
      else { n = A; d = B; name = "\\tan"; }
      stem = "In right triangle \\(ABC\\), the right angle is at \\(C\\). The side opposite angle \\(A\\) has length \\(" + A + "\\), the side adjacent to angle \\(A\\) has length \\(" + B + "\\), and the hypotenuse has length \\(" + C + "\\). What is \\(" + name + " A\\)?";
      ans = fracStr(n, d);
      ansTex = fracTex(n, d);
      steps = [
        "Recall that \\(\\sin = \\dfrac{\\text{opp}}{\\text{hyp}}\\), \\(\\cos = \\dfrac{\\text{adj}}{\\text{hyp}}\\), and \\(\\tan = \\dfrac{\\text{opp}}{\\text{adj}}\\).",
        "So \\(" + name + " A = " + fracTex(n, d) + "\\)."
      ];
    } else if (diff === "medium") {
      const kind = pick(rng, ["missing", "fromsin", "special"]);
      if (kind === "special") {
        const typ = pick(rng, ["30", "45", "60"]);
        if (typ === "45") {
          const leg = pick(rng, [2, 3, 4, 5, 6, 8]);
          stem = "A 45-45-90 triangle has legs of length \\(" + leg + "\\). What is the length of the hypotenuse divided by \\(\\sqrt{2}\\)?";
          ans = leg;
          ansTex = String(leg);
          steps = [
            "In a 45-45-90 triangle, the hypotenuse is \\(\\text{leg} \\cdot \\sqrt{2}\\).",
            "So the hypotenuse is \\(" + leg + "\\sqrt{2}\\), and dividing by \\(\\sqrt{2}\\) gives \\(" + leg + "\\)."
          ];
        } else if (typ === "30") {
          const short = pick(rng, [2, 3, 4, 5, 6, 7, 8]);
          ans = 2 * short;
          ansTex = String(ans);
          stem = "In a 30-60-90 triangle, the side opposite the \\(30^{\\circ}\\) angle has length \\(" + short + "\\). What is the length of the hypotenuse?";
          steps = [
            "In a 30-60-90 triangle, the sides are in the ratio \\(1 : \\sqrt{3} : 2\\), and the hypotenuse is twice the shorter leg.",
            "The hypotenuse is \\(2 \\cdot " + short + " = " + ans + "\\)."
          ];
        } else {
          const short = pick(rng, [2, 3, 4, 5, 6]);
          stem = "In a 30-60-90 triangle, the side opposite the \\(30^{\\circ}\\) angle has length \\(" + short + "\\). The side opposite the \\(60^{\\circ}\\) angle equals \\(k\\sqrt{3}\\). What is the value of \\(k\\)?";
          ans = short;
          ansTex = String(short);
          steps = [
            "In a 30-60-90 triangle, the side opposite \\(60^{\\circ}\\) is the shorter leg times \\(\\sqrt{3}\\).",
            "So that side is \\(" + short + "\\sqrt{3}\\), and \\(k = " + short + "\\)."
          ];
        }
      } else if (kind === "fromsin") {
        const t = pick(rng, triples);
        const A = t[0], B = t[1], C = t[2];
        const ask = pick(rng, ["cos", "tan"]);
        stem = "In a right triangle, \\(\\sin \\theta = " + fracTex(A, C) + "\\) and \\(\\theta\\) is acute. What is \\(\\" + ask + " \\theta\\)?";
        if (ask === "cos") { ans = fracStr(B, C); ansTex = fracTex(B, C); }
        else { ans = fracStr(A, B); ansTex = fracTex(A, B); }
        steps = [
          "\\(\\sin \\theta = \\dfrac{\\text{opp}}{\\text{hyp}} = " + fracTex(A, C) + "\\), so you can use a right triangle with opposite side \\(" + A + "\\) and hypotenuse \\(" + C + "\\).",
          "The adjacent side is \\(\\sqrt{" + C + "^{2} - " + A + "^{2}} = \\sqrt{" + (C * C - A * A) + "} = " + B + "\\).",
          ask === "cos"
            ? "Therefore \\(\\cos \\theta = \\dfrac{" + B + "}{" + C + "} = " + fracTex(B, C) + "\\)."
            : "Therefore \\(\\tan \\theta = \\dfrac{" + A + "}{" + B + "} = " + fracTex(A, B) + "\\)."
        ];
      } else {
        const t = pick(rng, triples);
        const A = t[0], C = t[2];
        stem = "In a right triangle, \\(\\sin \\theta = " + fracTex(A, C) + "\\) and the hypotenuse has length \\(" + (C * 2) + "\\). What is the length of the side opposite \\(\\theta\\)?";
        ans = A * 2;
        ansTex = String(ans);
        steps = [
          "\\(\\sin \\theta = \\dfrac{\\text{opposite}}{\\text{hypotenuse}}\\), so \\(\\dfrac{" + A + "}{" + C + "} = \\dfrac{\\text{opposite}}{" + (C * 2) + "}\\).",
          "Cross-multiply: the opposite side has length \\(" + (A * 2) + "\\)."
        ];
      }
    } else {
      const kind = pick(rng, ["fromsin", "area", "tanfind"]);
      if (kind === "area") {
        const t = pick(rng, [[3, 4, 5], [6, 8, 10], [5, 12, 13]]);
        const A = t[0], B = t[1];
        ans = (A * B) / 2;
        ansTex = numTex(ans);
        stem = "A right triangle has legs of length \\(" + A + "\\) and \\(" + B + "\\). What is the area of the triangle?";
        steps = [
          "The area of a right triangle is half the product of the legs.",
          "Area \\(= \\dfrac{1}{2}(" + A + ")(" + B + ") = " + numTex(ans) + "\\)."
        ];
      } else if (kind === "tanfind") {
        const t = pick(rng, triples);
        const A = t[0], B = t[1];
        stem = "In a right triangle, \\(\\tan \\theta = " + fracTex(A, B) + "\\) and the side adjacent to \\(\\theta\\) has length \\(" + (B * 3) + "\\). What is the length of the side opposite \\(\\theta\\)?";
        ans = A * 3;
        ansTex = String(ans);
        steps = [
          "\\(\\tan \\theta = \\dfrac{\\text{opposite}}{\\text{adjacent}} = " + fracTex(A, B) + "\\).",
          "So \\(\\dfrac{\\text{opposite}}{" + (B * 3) + "} = " + fracTex(A, B) + "\\), and the opposite side is \\(" + (A * 3) + "\\)."
        ];
      } else {
        const t = pick(rng, triples);
        const A = t[0], B = t[1], C = t[2];
        stem = "In a right triangle, \\(\\cos \\theta = " + fracTex(B, C) + "\\) and \\(\\theta\\) is acute. What is \\(\\tan \\theta\\)?";
        ans = fracStr(A, B);
        ansTex = fracTex(A, B);
        steps = [
          "\\(\\cos \\theta = \\dfrac{\\text{adj}}{\\text{hyp}} = " + fracTex(B, C) + "\\).",
          "The opposite side is \\(\\sqrt{" + C + "^{2} - " + B + "^{2}} = " + A + "\\).",
          "So \\(\\tan \\theta = \\dfrac{" + A + "}{" + B + "} = " + fracTex(A, B) + "\\)."
        ];
      }
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans, wrap(ansTex))
      : makeMC({ tex: ansTex, value: String(ans) }, numericFracDistractors(ans, rng), rng);
    return finish(stem, steps, formatted);
  }

  function genSimilar(diff, rng, opts) {
    let stem, steps, ans;
    if (diff === "easy") {
      const base = pick(rng, [[6, 8, 10], [5, 12, 13], [9, 12, 15], [4, 6, 8], [8, 15, 17]]);
      const smallK = irand(rng, 1, 3);
      const bigK = smallK + irand(rng, 1, 3);
      const small = base.map(function (v) { return v * smallK; });
      const big = base.map(function (v) { return v * bigK; });
      stem = "Triangle \\(ABC\\) is similar to triangle \\(DEF\\). The side lengths of \\(ABC\\) include \\(AB = " + small[0] + "\\) and \\(BC = " + small[1] + "\\). The corresponding sides of \\(DEF\\) are \\(DE = " + big[0] + "\\) and \\(EF = x\\). What is the value of \\(x\\)?";
      ans = big[1];
      steps = [
        "Corresponding sides of similar triangles are proportional: \\(\\dfrac{AB}{DE} = \\dfrac{BC}{EF}\\).",
        "So \\(\\dfrac{" + small[0] + "}{" + big[0] + "} = \\dfrac{" + small[1] + "}{x}\\).",
        "Cross-multiply: \\(" + small[0] + " x = " + (small[1] * big[0]) + "\\), so \\(x = " + big[1] + "\\)."
      ];
    } else if (diff === "medium") {
      const stick = pick(rng, [3, 4, 5, 6]);
      const stickSh = pick(rng, [2, 3, 4, 5]);
      const k = irand(rng, 4, 10);
      const treeSh = stickSh * k;
      ans = stick * k;
      stem = "A vertical stick of height \\(" + stick + "\\) feet casts a shadow \\(" + stickSh + "\\) feet long. At the same time, a tree casts a shadow \\(" + treeSh + "\\) feet long. What is the height of the tree, in feet?";
      steps = [
        "The stick and the tree form similar right triangles with the sun's rays.",
        "Set up the proportion \\(\\dfrac{\\text{tree}}{" + treeSh + "} = \\dfrac{" + stick + "}{" + stickSh + "}\\).",
        "Then the tree's height is \\(" + treeSh + " \\cdot \\dfrac{" + stick + "}{" + stickSh + "} = " + ans + "\\)."
      ];
    } else {
      const k = irand(rng, 2, 5);
      const smallBase = pick(rng, [4, 5, 6, 8]);
      const bigBase = smallBase * k;
      const smallSide = pick(rng, [5, 6, 7, 9, 10]);
      const bigSide = smallSide * k;
      const ask = pick(rng, ["side", "base", "leftover"]);
      if (ask === "leftover") {
        stem = "A line parallel to the base of a triangle cuts off a smaller triangle. The small triangle has a side of length \\(" + smallSide + "\\) that corresponds to a side of length \\(" + bigSide + "\\) on the large triangle. What is the length of the segment of the large side that lies between the parallel line and the base?";
        ans = bigSide - smallSide;
        steps = [
          "A line parallel to the base makes the small triangle similar to the large one, so the corresponding sides are \\(" + smallSide + "\\) and \\(" + bigSide + "\\).",
          "The length between the parallel line and the base is the difference: \\(" + bigSide + " - " + smallSide + " = " + ans + "\\)."
        ];
      } else if (ask === "base") {
        stem = "Two similar triangles have corresponding sides of length \\(" + smallSide + "\\) and \\(" + bigSide + "\\). If the smaller triangle has a base of \\(" + smallBase + "\\), what is the base of the larger triangle?";
        ans = bigBase;
        steps = [
          "The scale factor from small to large is \\(\\dfrac{" + bigSide + "}{" + smallSide + "} = " + k + "\\).",
          "The larger base is \\(" + smallBase + " \\times " + k + " = " + bigBase + "\\)."
        ];
      } else {
        stem = "Two similar triangles have corresponding bases of length \\(" + smallBase + "\\) and \\(" + bigBase + "\\). A side of the smaller triangle has length \\(" + smallSide + "\\). What is the corresponding side of the larger triangle?";
        ans = bigSide;
        steps = [
          "The scale factor from small to large is \\(\\dfrac{" + bigBase + "}{" + smallBase + "} = " + k + "\\).",
          "The corresponding side is \\(" + smallSide + " \\times " + k + " = " + bigSide + "\\)."
        ];
      }
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans)
      : makeMC(ans, [ans + 1, ans - 1, ans * 2, Math.round(ans / 2), ans + 3], rng);
    return finish(stem, steps, formatted);
  }

  function genCircles(diff, rng, opts) {
    let stem, steps, ans, ansTex;
    if (diff === "easy") {
      const r = irand(rng, 2, 12);
      const ask = pick(rng, ["area", "circ", "diam"]);
      if (ask === "area") {
        stem = "A circle has radius \\(" + r + "\\). The area of the circle is \\(k\\pi\\). What is the value of \\(k\\)?";
        ans = r * r;
        steps = [
          "The area of a circle is \\(\\pi r^{2}\\).",
          "So the area is \\(" + (r * r) + "\\pi\\), and \\(k = " + (r * r) + "\\)."
        ];
      } else if (ask === "circ") {
        stem = "A circle has radius \\(" + r + "\\). The circumference of the circle is \\(k\\pi\\). What is the value of \\(k\\)?";
        ans = 2 * r;
        steps = [
          "The circumference of a circle is \\(2\\pi r\\).",
          "So the circumference is \\(" + (2 * r) + "\\pi\\), and \\(k = " + (2 * r) + "\\)."
        ];
      } else {
        const d = 2 * r;
        stem = "A circle has diameter \\(" + d + "\\). The circumference of the circle is \\(k\\pi\\). What is the value of \\(k\\)?";
        ans = d;
        steps = [
          "The radius is half the diameter, \\(" + r + "\\), and the circumference is \\(2\\pi r = " + d + "\\pi\\).",
          "Equivalently, circumference is \\(\\pi d\\), so \\(k = " + d + "\\)."
        ];
      }
      ansTex = String(ans);
    } else if (diff === "medium") {
      const r = pick(rng, [3, 4, 5, 6, 8, 9, 10, 12]);
      const theta = pick(rng, [30, 45, 60, 90, 120, 135, 150, 180]);
      if (rng() < 0.5) {
        const kN = theta * r, kD = 180;
        ans = fracStr(kN, kD);
        ansTex = fracTex(kN, kD);
        stem = "A circle has radius \\(" + r + "\\). An arc of the circle has a central angle of \\(" + theta + "^{\\circ}\\). The length of the arc is \\(k\\pi\\). What is the value of \\(k\\)?";
        steps = [
          "Arc length is \\(\\dfrac{\\theta}{360} \\cdot 2\\pi r = \\dfrac{" + theta + "}{360} \\cdot 2\\pi(" + r + ")\\).",
          "This simplifies to \\(" + fracTex(kN, kD) + "\\pi\\), so \\(k = " + fracTex(kN, kD) + "\\)."
        ];
      } else {
        const kN = theta * r * r, kD = 360;
        ans = fracStr(kN, kD);
        ansTex = fracTex(kN, kD);
        stem = "A circle has radius \\(" + r + "\\). A sector of the circle has a central angle of \\(" + theta + "^{\\circ}\\). The area of the sector is \\(k\\pi\\). What is the value of \\(k\\)?";
        steps = [
          "Sector area is \\(\\dfrac{\\theta}{360} \\cdot \\pi r^{2} = \\dfrac{" + theta + "}{360} \\cdot \\pi(" + (r * r) + ")\\).",
          "This simplifies to \\(" + fracTex(kN, kD) + "\\pi\\), so \\(k = " + fracTex(kN, kD) + "\\)."
        ];
      }
    } else {
      const kind = pick(rng, ["eq", "inscribed", "point"]);
      if (kind === "inscribed") {
        const arc = pick(rng, [40, 50, 60, 70, 80, 100, 120, 140]);
        ans = arc / 2;
        ansTex = String(ans);
        stem = "A circle has an inscribed angle that intercepts an arc of \\(" + arc + "^{\\circ}\\). What is the measure, in degrees, of the inscribed angle?";
        steps = [
          "The measure of an inscribed angle is half the measure of its intercepted arc.",
          "The angle is \\(\\dfrac{1}{2}(" + arc + ") = " + ans + "\\) degrees."
        ];
      } else if (kind === "point") {
        const h = irand(rng, -5, 5);
        const k0 = irand(rng, -5, 5);
        const r = irand(rng, 2, 8);
        const eq = "(x " + (h >= 0 ? "- " + h : "+ " + (-h)) + ")^{2} + (y " + (k0 >= 0 ? "- " + k0 : "+ " + (-k0)) + ")^{2} = " + (r * r);
        if (rng() < 0.6) {
          stem = "The equation of a circle in the \\(xy\\)-plane is \\(" + eq + "\\). What is the radius of the circle?";
          ans = r;
          ansTex = String(r);
          steps = [
            "The standard form is \\((x - h)^{2} + (y - k)^{2} = r^{2}\\).",
            "Here \\(r^{2} = " + (r * r) + "\\), so \\(r = " + r + "\\) (radius is positive)."
          ];
        } else {
          stem = "The equation of a circle in the \\(xy\\)-plane is \\(" + eq + "\\). What is the \\(x\\)-coordinate of the center of the circle?";
          ans = h;
          ansTex = String(h);
          steps = [
            "The standard form is \\((x - h)^{2} + (y - k)^{2} = r^{2}\\), and the center is \\((h, k)\\).",
            "The center is \\((" + h + ", " + k0 + ")\\), so the \\(x\\)-coordinate is \\(" + h + "\\)."
          ];
        }
      } else {
        const h = irand(rng, -6, 6);
        const k0 = irand(rng, -6, 6);
        const r = irand(rng, 2, 9);
        const eq = "(x " + (h >= 0 ? "- " + h : "+ " + (-h)) + ")^{2} + (y " + (k0 >= 0 ? "- " + k0 : "+ " + (-k0)) + ")^{2} = " + (r * r);
        stem = "The equation of a circle in the \\(xy\\)-plane is \\(" + eq + "\\). What is the \\(y\\)-coordinate of the center?";
        ans = k0;
        ansTex = String(k0);
        steps = [
          "The center of \\((x - h)^{2} + (y - k)^{2} = r^{2}\\) is \\((h, k)\\).",
          "The center is \\((" + h + ", " + k0 + ")\\), so the \\(y\\)-coordinate is \\(" + k0 + "\\)."
        ];
      }
    }
    const formatted = wantGrid(rng, opts, true)
      ? makeGrid(ans, wrap(ansTex || String(ans)))
      : makeMC({ tex: ansTex || numTex(typeof ans === "number" ? ans : parseNum(ans)), value: String(ans) }, numericFracDistractors(ans, rng), rng);
    return finish(stem, steps, formatted);
  }

  const GENERATORS = {
    "linear-equations": genLinearEquations,
    "systems": genSystems,
    "slope-lines": genSlopeLines,
    "linear-word": genLinearWord,
    "inequalities": genInequalities,
    "exponents": genExponents,
    "exp-vs-linear": genExpVsLinear,
    "quadratics": genQuadratics,
    "functions": genFunctions,
    "percentages": genPercentages,
    "ratios-units": genRatiosUnits,
    "statistics": genStatistics,
    "probability": genProbability,
    "right-trig": genRightTrig,
    "similar-triangles": genSimilar,
    "circles": genCircles
  };

  function looksBad(q) {
    const blob = JSON.stringify(q);
    if (/NaN|undefined|Infinity/.test(blob)) return "nonfinite token in question";
    if (!q.stem || !String(q.stem).trim()) return "empty stem";
    if (!q.steps || !q.steps.length) return "missing steps";
    if (!q.answer && q.answer !== 0 && q.answer !== "0") return "missing answer";
    if (q.type === "mc") {
      if (!q.choices || q.choices.length !== 4) return "need 4 choices";
      const keys = q.choices.map(function (c) { return c.key; });
      if (keys.join("") !== "ABCD") return "choice keys";
      const vals = q.choices.map(function (c) { return String(c.value); });
      if (new Set(vals).size !== 4) return "duplicate choices";
      if (!q.choices.some(function (c) { return c.key === q.answerKey; })) return "answerKey not among choices";
      const hit = q.choices.find(function (c) { return c.key === q.answerKey; });
      if (!hit) return "no matching choice";
      if (q.answerValue != null && String(hit.value) !== String(q.answerValue) && !sameAnswer(hit.value, q.answerValue)) {
        return "correct choice value mismatch";
      }
    } else if (q.type === "grid") {
      const n = parseNum(q.answer);
      if (n == null) return "grid answer not numeric";
      if (!Number.isFinite(n)) return "grid answer not finite";
    } else return "bad type";
    return null;
  }

  function generate(topicId, difficulty, seed, opts) {
    opts = opts || {};
    if (seed == null) seed = ((Math.random() * 0x7fffffff) | 0) + 1;
    const rng = makeRng(seed >>> 0 || 1);
    const diffs = ["easy", "medium", "hard"];
    if (!difficulty || difficulty === "mixed") difficulty = pick(rng, diffs);
    if (diffs.indexOf(difficulty) < 0) difficulty = "medium";
    const fn = GENERATORS[topicId];
    if (!fn) throw new Error("Unknown topic: " + topicId);
    let last = "no attempt";
    for (let i = 0; i < 25; i++) {
      try {
        const q = fn(difficulty, rng, opts);
        const err = looksBad(q);
        if (err) { last = err; continue; }
        q.topic = topicId;
        const meta = TOPICS.find(function (t) { return t.id === topicId; });
        q.topicName = meta ? meta.name : topicId;
        q.domain = meta ? meta.domain : "";
        q.difficulty = difficulty;
        q.seed = seed;
        q.id = topicId + "-" + difficulty + "-" + seed + "-" + i;
        return q;
      } catch (e) {
        last = e && e.message ? e.message : String(e);
      }
    }
    throw new Error("Could not generate " + topicId + " / " + difficulty + ": " + last);
  }

  function generateExam(seed) {
    if (seed == null) seed = ((Math.random() * 0x7fffffff) | 0) + 1;
    const rng = makeRng(seed >>> 0 || 1);
    const ids = shuffle(rng, TOPICS.map(function (t) { return t.id; }));
    const diffs = shuffle(rng, [
      "easy", "easy", "easy", "easy", "easy", "easy",
      "medium", "medium", "medium", "medium", "medium", "medium", "medium", "medium", "medium", "medium",
      "hard", "hard", "hard", "hard", "hard", "hard"
    ]);
    const questions = [];
    for (let i = 0; i < 22; i++) {
      const topic = ids[i % ids.length];
      const preferGrid = i >= 15;
      const qSeed = irand(rng, 1, 1e9);
      questions.push(generate(topic, diffs[i], qSeed, { preferGrid: preferGrid }));
    }
    return { seed: seed, questions: questions, durationSec: 35 * 60 };
  }

  const SATMath = {
    TOPICS: TOPICS,
    DOMAINS: DOMAINS,
    LESSONS: LESSONS,
    generate: generate,
    generateExam: generateExam,
    sameAnswer: sameAnswer,
    parseNum: parseNum,
    looksBad: looksBad,
    makeRng: makeRng,
    version: "1.0.0-batch1"
  };

  if (typeof module !== "undefined" && module.exports) module.exports = SATMath;
  root.SATMath = SATMath;
})(typeof globalThis !== "undefined" ? globalThis : this);
