// A Celery-style queue in miniature: retries with exponential backoff,
// idempotency keys (a job never runs twice) and a dead-letter list (lab 4).

export function backoff(attempt, base = 2, cap = 60) {
  return Math.min(cap, Math.pow(base, attempt));
}

export class Queue {
  constructor(maxAttempts = 3) {
    this.done = {};
    this.dead = [];
    this.max = maxAttempts;
    this.waited = 0;
    this.attempts = {};
  }
  async run(key, fn) {
    if (key in this.done) return this.done[key]; // idempotent
    this.attempts[key] = 0;
    for (let attempt = 1; attempt <= this.max; attempt++) {
      this.attempts[key] = attempt;
      try {
        const r = await fn(attempt);
        this.done[key] = r;
        return r;
      } catch (e) {
        this.waited += backoff(attempt);
      }
    }
    this.dead.push(key);
    return null;
  }
}
