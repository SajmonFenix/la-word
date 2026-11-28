/**
 * Spaced repetition in the Leitner style: a card climbs a box each time it is
 * known and falls back to the first box when it is not. The box decides how
 * many days pass before the card is due again.
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
export const MAX_BOX = BOX_INTERVAL_DAYS.length - 1;
/** From this box on a word counts as mastered in the statistics. */
export const MASTERED_BOX = 3;
export const SESSION_LIMIT = 20;

export function cardBox(card) {
  return Number.isInteger(card?.box) ? Math.min(MAX_BOX, Math.max(0, card.box)) : 0;
}

/** Never reviewed cards are new; a card is due once its time has come. */
export function isDue(card, now) {
  return !Number.isFinite(card?.due) || card.due <= now;
}

export function cardState(card) {
  if (!Number.isInteger(card?.reviews) || card.reviews === 0) return 'new';
  return cardBox(card) >= MASTERED_BOX ? 'mastered' : 'learning';
}

/** The learning fields a review writes back onto the card. */
export function review(card, known, now) {
  const box = known ? Math.min(MAX_BOX, cardBox(card) + 1) : 0;
  return {
    box,
    due: now + BOX_INTERVAL_DAYS[box] * DAY_MS,
    reviews: (Number.isInteger(card.reviews) ? card.reviews : 0) + 1,
    lapses: (Number.isInteger(card.lapses) ? card.lapses : 0) + (known ? 0 : 1),
  };
}

export function shuffled(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * The cards for one session: due cards, the most overdue first (or shuffled),
 * at most `limit`. With `all`, every card of the deck is practised regardless.
 */
export function buildSession(cards, { now, limit = SESSION_LIMIT, shuffle = true, all = false, random = Math.random } = {}) {
  const pool = all ? [...cards] : cards.filter((card) => isDue(card, now));
  const ordered = shuffle
    ? shuffled(pool, random)
    : pool.sort((a, b) => (a.due ?? 0) - (b.due ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  return ordered.slice(0, limit);
}

export function deckProgress(cards, now) {
  const counts = { total: cards.length, new: 0, learning: 0, mastered: 0, due: 0 };
  for (const card of cards) {
    counts[cardState(card)] += 1;
    if (isDue(card, now)) counts.due += 1;
  }
  return counts;
}
