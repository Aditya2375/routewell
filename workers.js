// Specialist workers. Deterministic stand-ins for model-backed agents (lab 3):
// each worker drafts a concrete, checkable action from policy macros.
// A real deployment would call a model through the gateway (project 3).

const MACROS = {
  refund: "Refund policy: returns accepted within 30 days to the original payment method; refunds over $100 need a manager's approval.",
  reset: "Sign-in recovery: send a reset link, verify the recovery email, then require a fresh password and sign out other sessions.",
  sso: "SSO troubleshooting: confirm the IdP metadata URL, check the NameID format, then re-run the SAML trace.",
  export: "Export failures: large exports time out at 10,000 rows; split the date range or use the async export API.",
};

export const WORKERS = {
  billing(task, { amount = 0, approved = false } = {}) {
    if (approved) return `billing: refund of $${amount} issued after human approval`;
    return `billing: refund of $${amount} prepared per policy (${MACROS.refund})`;
  },
  tech(task) {
    const text = `${task.subject} ${task.body}`.toLowerCase();
    const macro = text.includes("sso") ? MACROS.sso : text.includes("export") ? MACROS.export : MACROS.reset;
    return `tech: ${macro}`;
  },
};
