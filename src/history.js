// tabasargames · One stored record represents one mission, including all its retries.
const prefix = 'corefall.mission.';
const session = new Map();
let current = null;

function save() {
  session.set(current.id, current);
  try {
    localStorage.setItem(prefix + current.id, JSON.stringify(current));
  } catch {
    /* Private browsing may limit storage. */
  }
}
export function startMission() {
  current = { id: crypto.randomUUID(), retries: 0, seconds: null };
  save();
}
export function retryMission() {
  if (current) {
    current.retries++;
    save();
  }
}
export function clearRing(number) {
  if (current && number > (current.rings || 0)) {
    current.rings = number;
    save();
  }
}
export function finishMission(seconds) {
  if (current) {
    current.seconds = seconds;
    save();
    current = null;
  }
}
export function historySummary() {
  const runs = new Map(session);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const run = JSON.parse(localStorage.getItem(key));
        if (
          run &&
          Number.isInteger(run.retries) &&
          (run.seconds === null || Number.isFinite(run.seconds)) &&
          !runs.has(run.id)
        )
          runs.set(run.id, run);
      } catch {
        /* Ignore a damaged entry. */
      }
    }
  } catch {
    /* Use the session history. */
  }
  const wins = [...runs.values()]
    .filter((run) => run.seconds !== null)
    .sort((a, b) => a.seconds - b.seconds || a.retries - b.retries);
  let earned = 0;
  for (const run of runs.values()) {
    const n = run.rings || 0;
    // Ring rewards form a series: 10 + 20 + ... + 10n. Tracking the
    // furthest cleared ring also prevents a retry from paying twice.
    earned += 5 * n * (n + 1);
  }
  return {
    attempts: runs.size,
    wins: wins.length,
    best: wins.slice(0, 5),
    earned,
  };
}
