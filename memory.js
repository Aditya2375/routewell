// Case memory. Lab 3 used stdlib sqlite; in the browser the equivalent
// persistent store is localStorage (see README: rejected options).
const KEY = "routewell.memory.v1";

function load() {
  try {
    return JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(KEY)) || "{}");
  } catch {
    return {};
  }
}
function save(m) {
  if (typeof localStorage !== "undefined") localStorage.setItem(KEY, JSON.stringify(m));
}

export function remember(user, fact) {
  const m = load();
  (m[user] = m[user] || []).push({ fact, at: new Date().toISOString() });
  save(m);
}
export function recall(user) {
  return (load()[user] || []).map((r) => r.fact);
}
export function allMemory() {
  return load();
}
export function clearMemory() {
  save({});
}
