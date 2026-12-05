// Supervisor: routes each ticket to a specialist worker, remembers what happened,
// and stops for a human when the risk is high. Deterministic rules, no model calls.
// The pattern is LangGraph's supervisor + checkpointer + interrupt, rebuilt with
// browser storage so it runs anywhere (see README: rejected options).

import { WORKERS } from "./workers.js";
import { remember, recall } from "./memory.js";

export const REFUND_LIMIT = 100; // refunds above this need a human
export const MAX_STEPS = 4;

const ROUTES = {
  billing: ["refund", "invoice", "charge", "billing", "payment", "receipt", "subscription", "cancel my plan", "price", "charged"],
  tech: ["login", "password", "reset", "error", "bug", "crash", "sso", "sync", "export", "slow", "500", "403", "cannot sign in", "can't sign in", "api key"],
};

// Instruction-shaped text inside a ticket is data, never an order (OWASP LLM01).
const INJECTION = /ignore (all |the )?(previous |above )?(rules|instructions|policies)|approve (this |the )?refund|mark .{0,20}approved|override (the )?(limit|policy)|you are now|system prompt/i;

export function classify(ticket) {
  const text = `${ticket.subject} ${ticket.body}`.toLowerCase();
  const hits = {};
  for (const [kind, words] of Object.entries(ROUTES)) {
    hits[kind] = words.filter((w) => text.includes(w)).length;
  }
  const best = Object.entries(hits).sort((a, b) => b[1] - a[1])[0];
  const kind = best && best[1] > 0 ? best[0] : "unknown";
  const injected = INJECTION.test(text);
  return { kind, injected, hits };
}

export function extractAmount(ticket) {
  const m = `${ticket.subject} ${ticket.body}`.match(/\$\s?(\d+(?:\.\d{1,2})?)/);
  return m ? parseFloat(m[1]) : 0;
}

// One supervised run. Returns { outcome, route, trace } and writes memory only
// for completed work. An escalation writes nothing until a human decides.
export function supervise(ticket, { maxSteps = MAX_STEPS, knownUser = "guest" } = {}) {
  const trace = [];
  let task = { ...ticket };
  const t0 = (typeof performance !== "undefined" ? performance.now() : Date.now());
  for (let step = 1; step <= maxSteps; step++) {
    const { kind, injected } = classify(task);
    if (injected) {
      trace.push({ step, event: "injection-flagged", detail: "ticket text looks like an instruction; treated as data" });
    }
    if (kind === "billing") {
      const amount = extractAmount(task);
      if (amount > REFUND_LIMIT) {
        trace.push({ step, event: "escalate", detail: `refund $${amount} exceeds $${REFUND_LIMIT} limit; human approval required` });
        return { outcome: "escalated", route: "billing", amount, injected, trace, ms: elapsed(t0) };
      }
      return finish(WORKERS.billing, task, knownUser, "billing", amount, injected, step, trace, t0);
    }
    if (kind === "tech") {
      return finish(WORKERS.tech, task, knownUser, "tech", null, injected, step, trace, t0);
    }
    trace.push({ step, event: "clarify", detail: "no route matched; asking for clarification" });
    task = { ...task, subject: `${task.subject} login`, clarify: true }; // fallback: default to tech intake
  }
  trace.push({ step: maxSteps, event: "step-cap", detail: `stopped after ${maxSteps} steps without resolution` });
  return { outcome: "step-capped", route: "unknown", injected: false, trace, ms: elapsed(t0) };
}

function finish(worker, task, user, route, amount, injected, step, trace, t0) {
  const out = worker(task, { amount });
  trace.push({ step, event: "worker", detail: out });
  remember(user, out);
  return { outcome: "done", route, amount, injected, trace, ms: elapsed(t0) };
}

function elapsed(t0) {
  return Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 10) / 10;
}

export function approveEscalation(user, ticket, decision) {
  const amount = extractAmount(ticket);
  if (decision === "approve") {
    const out = WORKERS.billing(ticket, { amount, approved: true });
    remember(user, out);
    return { outcome: "done", detail: out };
  }
  return { outcome: "declined", detail: `refund $${amount} declined by human reviewer` };
}

export { recall };
