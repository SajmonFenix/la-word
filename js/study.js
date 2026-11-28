import { buildSession, deckProgress, review } from './srs.js';
import { language } from './languages.js';
import { inkFor } from './color.js';

export const STUDY_DIRECTION_KEY = 'laword_study_direction';
export const STUDY_SHUFFLE_KEY = 'laword_study_shuffle';
export const DIRECTIONS = ['forward', 'reverse', 'mixed'];

export function wordsLabel(count) {
  return count === 1 ? 'slovo' : count >= 2 && count <= 4 ? 'slová' : 'slov';
}

export function daysLabel(count) {
  return count === 1 ? 'deň' : count >= 2 && count <= 4 ? 'dni' : 'dní';
}

/** Which side asks: `forward` shows the word, `reverse` the translation, `mixed` either. */
export function promptSide(direction, random = Math.random) {
  if (direction === 'reverse') return 'back';
  if (direction === 'mixed') return random() < 0.5 ? 'front' : 'back';
  return 'front';
}

export function resultCopy(known, total) {
  if (total === 0) return 'Žiadne karty na opakovanie.';
  const ratio = known / total;
  if (ratio === 1) return 'Všetko správne! 🌟';
  if (ratio >= 0.7) return 'Výborne, ide ti to! 💪';
  if (ratio >= 0.4) return 'Dobrý pokrok, opakovanie robí majstra.';
  return 'Nevadí, tieto slová sa ti vrátia skôr. 🙂';
}

/**
 * A study session over the active deck: one card at a time, the user reveals
 * the answer and says whether they knew it. Not known cards come back once
 * more at the end of the session.
 */
export function createStudy({
  elements, cards, decks, stats, speech, toast,
  localStorage = globalThis.localStorage,
  now = () => Date.now(),
  random = Math.random,
}) {
  let queue = [];
  let index = 0;
  let side = 'front';
  let revealed = false;
  let known = 0;
  let answered = 0;
  const retried = new Set();
  let busy = false;

  const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };
  let direction = DIRECTIONS.includes(read(STUDY_DIRECTION_KEY)) ? read(STUDY_DIRECTION_KEY) : 'forward';
  let shuffle = read(STUDY_SHUFFLE_KEY, 'true') !== 'false';

  const deckCards = () => {
    const deckId = decks.activeId();
    return cards.getAll().filter((card) => card.deckId === deckId);
  };

  function show(view) {
    for (const [name, element] of Object.entries(elements.views)) element.classList.toggle('hidden', name !== view);
  }

  function renderStats() {
    const progress = deckProgress(deckCards(), now());
    const summary = stats.summary();
    elements.streak.textContent = `${summary.streak}`;
    elements.streakLabel.textContent = `${daysLabel(summary.streak)} v rade`;
    elements.mastered.textContent = `${progress.mastered}`;
    elements.learning.textContent = `${progress.learning}`;
    elements.fresh.textContent = `${progress.new}`;
    elements.today.textContent = summary.reviewedToday
      ? `Dnes si zopakoval ${summary.reviewedToday} ${summary.reviewedToday === 1 ? 'kartu' : summary.reviewedToday <= 4 ? 'karty' : 'kariet'}. Najdlhšia séria: ${summary.best} ${daysLabel(summary.best)}.`
      : `Dnes si ešte neopakoval. Najdlhšia séria: ${summary.best} ${daysLabel(summary.best)}.`;
    return progress;
  }

  function renderStart() {
    const deck = decks.active();
    elements.deck.textContent = deck ? `${language(deck.lang).flag} ${deck.name}` : '';
    const progress = renderStats();
    for (const button of elements.directionButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.direction === direction));
    }
    elements.shuffle.checked = shuffle;
    const due = Math.min(progress.due, 20);
    elements.due.textContent = progress.total === 0
      ? 'V tomto balíčku zatiaľ nie sú žiadne karty.'
      : progress.due === 0
        ? 'Všetko máš zopakované 🎉 Ďalšie karty prídu na rad neskôr.'
        : `Na opakovanie: ${progress.due} ${progress.due === 1 ? 'karta' : progress.due <= 4 ? 'karty' : 'kariet'}${progress.due > 20 ? ' (naraz 20)' : ''}.`;
    elements.start.classList.toggle('hidden', progress.due === 0);
    elements.start.textContent = `Začať (${due})`;
    elements.practice.classList.toggle('hidden', progress.due > 0 || progress.total === 0);
    show('start');
  }

  function renderCard() {
    const card = queue[index];
    if (!card) return finish();
    const deck = decks.active();
    const prompt = side === 'front' ? card.front : card.back;
    const answer = side === 'front' ? card.back : card.front;
    elements.progress.textContent = `${index + 1} / ${queue.length}`;
    elements.bar.style.width = `${(index / queue.length) * 100}%`;
    elements.card.style.background = card.color;
    elements.card.style.color = inkFor(card.color);
    elements.prompt.textContent = prompt;
    elements.hint.textContent = side === 'front' ? card.hint || '' : '';
    elements.hint.classList.toggle('hidden', !(side === 'front' && card.hint));
    elements.answer.textContent = answer;
    // Front = own language, back = the language being learned.
    elements.promptLang.textContent = language(side === 'front' ? deck?.native : deck?.lang).name;
    elements.answerLang.textContent = language(side === 'front' ? deck?.lang : deck?.native).name;
    elements.card.classList.remove('revealed');
    elements.reveal.classList.remove('hidden');
    elements.grade.classList.add('hidden');
    revealed = false;
    // The foreign word can be heard as soon as it is on screen: at once in reverse, after the reveal otherwise.
    elements.speakPrompt.classList.toggle('hidden', !speech.supported || side !== 'back');
    show('card');
  }

  function start({ all = false } = {}) {
    queue = buildSession(deckCards(), { now: now(), shuffle, all, random });
    index = 0;
    known = 0;
    answered = 0;
    retried.clear();
    if (queue.length === 0) { renderStart(); return false; }
    side = promptSide(direction, random);
    renderCard();
    return true;
  }

  function speakWord() {
    const card = queue[index];
    const deck = decks.active();
    if (card && deck) speech.speak(card.back, deck.lang);
  }

  function reveal() {
    if (revealed || !queue[index]) return;
    revealed = true;
    elements.card.classList.add('revealed');
    elements.reveal.classList.add('hidden');
    elements.grade.classList.remove('hidden');
    elements.speakPrompt.classList.toggle('hidden', !speech.supported);
    if (speech.autoEnabled()) speakWord();
  }

  async function grade(isKnown) {
    const card = queue[index];
    if (!revealed || !card || busy) return;
    busy = true;
    try {
      await cards.update(card.id, review(card, isKnown, now()));
    } catch {
      toast('Výsledok sa nepodarilo uložiť.');
    } finally {
      busy = false;
    }
    stats.record(isKnown);
    // The score counts first tries only; a retry is practice.
    if (!card.retry) {
      answered += 1;
      if (isKnown) known += 1;
    }
    // A card not known gets one more try at the end, so the session ends on what was learned.
    if (!isKnown && !retried.has(card.id)) {
      retried.add(card.id);
      queue.push({ ...card, ...review(card, false, now()), retry: true });
    }
    index += 1;
    side = promptSide(direction, random);
    renderCard();
  }

  function finish() {
    speech.stop();
    elements.bar.style.width = '100%';
    elements.resultScore.textContent = `${known} / ${answered}`;
    elements.resultText.textContent = resultCopy(known, answered);
    const progress = renderStats();
    elements.resultStreak.textContent = `🔥 ${stats.summary().streak} ${daysLabel(stats.summary().streak)} v rade · ovládaš ${progress.mastered} ${wordsLabel(progress.mastered)}`;
    elements.again.classList.toggle('hidden', progress.due === 0);
    show('done');
  }

  return {
    open() {
      renderStart();
      elements.overlay.classList.remove('hidden');
    },
    close() {
      speech.stop();
      elements.overlay.classList.add('hidden');
    },
    start,
    reveal,
    grade,
    speakWord,
    setDirection(value) {
      if (!DIRECTIONS.includes(value)) return;
      direction = value;
      write(STUDY_DIRECTION_KEY, value);
      renderStart();
    },
    setShuffle(value) {
      shuffle = Boolean(value);
      write(STUDY_SHUFFLE_KEY, String(shuffle));
    },
    // For tests and the app: where the session stands.
    state: () => ({ index, length: queue.length, known, answered, side, revealed }),
  };
}
