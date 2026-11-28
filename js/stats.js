export const STATS_KEY = 'laword_stats';
/** Only this many recent days are kept; a streak longer than that is still counted up to it. */
const KEEP_DAYS = 400;

export function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function previousDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
}

/** Days in a row with at least one review, ending today, or yesterday if today has none yet. */
export function streakFrom(days, today) {
  let key = days[today]?.reviewed > 0 ? today : previousDay(today);
  let streak = 0;
  while (days[key]?.reviewed > 0 && streak < KEEP_DAYS) {
    streak += 1;
    key = previousDay(key);
  }
  return streak;
}

export function createStats({ localStorage = globalThis.localStorage, now = () => new Date() } = {}) {
  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
      return value && typeof value.days === 'object' && value.days ? value : { days: {} };
    } catch {
      return { days: {} };
    }
  }

  function write(value) {
    const keys = Object.keys(value.days).sort();
    for (const key of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete value.days[key];
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(value));
    } catch (error) {
      console.error('Štatistiky sa nepodarilo uložiť:', error);
    }
  }

  return {
    record(known) {
      const value = read();
      const today = dayKey(now());
      const day = value.days[today] ?? { reviewed: 0, known: 0 };
      day.reviewed += 1;
      if (known) day.known += 1;
      value.days[today] = day;
      value.best = Math.max(value.best ?? 0, streakFrom(value.days, today));
      write(value);
    },
    summary() {
      const value = read();
      const today = dayKey(now());
      const streak = streakFrom(value.days, today);
      return {
        streak,
        best: Math.max(value.best ?? 0, streak),
        reviewedToday: value.days[today]?.reviewed ?? 0,
        knownToday: value.days[today]?.known ?? 0,
      };
    },
  };
}

export const stats = createStats();
