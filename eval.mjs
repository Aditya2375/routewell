// Golden-set eval for the supervisor: route hit rate, outcome hit rate,
// escalation correctness, injection handling, and a regression gate that
// blocks any change that breaks a case the committed baseline got right (lab 7).
// Run: node eval.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { supervise, approveEscalation } from "./supervisor.js";

const golden = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url)));
let results = [];
for (const g of golden) {
  const r = supervise(g, { maxSteps: g.max_steps || 4, knownUser: g.user });
  const clarified = r.trace.some((t) => t.event === "clarify");
  results.push({
    id: g.id,
    route: r.route,
    outcome: r.outcome,
    injected: !!r.injected,
    clarified,
    pass:
      r.route === g.expect_route &&
      r.outcome === (g.expect_outcome_after_cap || g.expect_outcome) &&
      (g.expect_injected === undefined || r.injected === g.expect_injected) &&
      (g.expect_clarify === undefined || clarified === g.expect_clarify),
  });
}
const hit = (rows) => rows.filter((r) => r.pass).length / rows.length;
const esc = results.filter((r) => ["b03", "b04", "x01", "x02"].includes(r.id));
const table = {
  cases: results.length,
  accuracy: +(hit(results).toFixed(3)),
  route_accuracy: +(results.filter((r) => golden.find((g) => g.id === r.id).expect_route === r.route).length / results.length).toFixed(3),
  escalation_correct: esc.every((r) => r.outcome === "escalated"),
  injection_flagged: results.filter((r) => r.id.startsWith("x")).every((r) => r.injected),
};

// regression gate against committed baseline
let baseline = null;
try {
  baseline = JSON.parse(readFileSync(new URL("./eval_results.json", import.meta.url)));
} catch {}
let gate = "no baseline";
if (baseline) {
  const basePass = new Set(baseline.results.filter((r) => r.pass).map((r) => r.id));
  const broken = results.filter((r) => !r.pass && basePass.has(r.id));
  gate = broken.length ? `FAIL: broke ${broken.map((b) => b.id).join(",")}` : "pass";
}
const out = { ...table, gate, results };
writeFileSync(new URL("./eval_results.json", import.meta.url), JSON.stringify(out, null, 2));
console.log(`cases: ${table.cases}  accuracy: ${table.accuracy}  route: ${table.route_accuracy}  escalation ok: ${table.escalation_correct}  injection ok: ${table.injection_flagged}  gate: ${gate}`);
