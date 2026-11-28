import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS, MASTERED_BOX, buildSession, cardState, deckProgress, isDue, review, shuffled,
} from '../js/srs.js';
import { createStats, dayKey, streakFrom } from '../js/stats.js';
import { createSpeech, pickVoice, voiceTag } from '../js/speech.js';
import { createStudy, daysLabel, promptSide, resultCopy } from '../js/study.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
  };
}

test('knowing a card climbs a box and spaces it out; not knowing starts over', () => {
  const now = 1_000_000;
  const first = review({}, true, now);
  assert.deepEqual(first, { box: 1, due: now + DAY_MS, reviews: 1, lapses: 0 });
  const second = review(first, true, now);
  assert.equal(second.box, 2);
  assert.equal(second.due, now + 3 * DAY_MS);
  const lapse = review(second, false, now);
  assert.deepEqual(lapse, { box: 0, due: now, reviews: 3, lapses: 1 });
  let top = first;
  for (let i = 0; i < 10; i += 1) top = review(top, true, now);
  assert.equal(top.box, 5, 'the box stops at the last interval');
  assert.equal(top.due, now + 30 * DAY_MS);
});

test('new cards are due, mastered ones count from the third box', () => {
  assert.equal(cardState({}), 'new');
  assert.equal(cardState({ reviews: 2, box: 1 }), 'learning');
  assert.equal(cardState({ reviews: 4, box: MASTERED_BOX }), 'mastered');
  assert.ok(isDue({}, 5));
  assert.ok(!isDue({ due: 10 }, 5));
  assert.deepEqual(
    deckProgress([{}, { reviews: 1, box: 1, due: 99 }, { reviews: 5, box: 4, due: 1 }], 50),
    { total: 3, new: 1, learning: 1, mastered: 1, due: 2 }
  );
});

test('a session takes due cards, most overdue first, and can practise everything', () => {
  const cards = [
    { id: 'later', due: 500 }, { id: 'old', due: 10 }, { id: 'new' }, { id: 'mid', due: 50 },
  ];
  assert.deepEqual(buildSession(cards, { now: 100, shuffle: false }).map((c) => c.id), ['new', 'old', 'mid']);
  assert.equal(buildSession(cards, { now: 100, shuffle: false, limit: 2 }).length, 2);
  assert.equal(buildSession(cards, { now: 100, all: true, shuffle: false }).length, 4);
  const mixed = shuffled([1, 2, 3, 4, 5], () => 0);
  assert.deepEqual([...mixed].sort(), [1, 2, 3, 4, 5]);
});

test('the streak counts days in a row and survives a day not yet studied', () => {
  const days = { '2026-11-26': { reviewed: 3 }, '2026-11-27': { reviewed: 1 }, '2026-11-24': { reviewed: 9 } };
  assert.equal(streakFrom(days, '2026-11-27'), 2);
  assert.equal(streakFrom(days, '2026-11-28'), 2, 'today is not lost before studying');
  assert.equal(streakFrom(days, '2026-11-29'), 0);
  assert.equal(streakFrom({ '2026-03-01': { reviewed: 1 }, '2026-02-28': { reviewed: 1 } }, '2026-03-01'), 2, 'across months');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('stats record reviews per day and keep the best streak', () => {
  let date = new Date(2026, 10, 27, 10);
  const stats = createStats({ localStorage: memoryStorage(), now: () => date });
  stats.record(true);
  stats.record(false);
  date = new Date(2026, 10, 28, 9);
  stats.record(true);
  assert.deepEqual(stats.summary(), { streak: 2, best: 2, reviewedToday: 1, knownToday: 1 });
  date = new Date(2026, 11, 3, 9);
  assert.deepEqual(stats.summary(), { streak: 0, best: 2, reviewedToday: 0, knownToday: 0 });
});

test('speech picks a regional voice, reads in the deck language and remembers the switch', () => {
  assert.equal(voiceTag('de'), 'de-DE');
  assert.equal(voiceTag('eo'), 'eo');
  const voices = [{ lang: 'en-US', name: 'US' }, { lang: 'en_GB', name: 'GB' }, { lang: 'es-MX', name: 'MX' }];
  assert.equal(pickVoice(voices, 'en').name, 'GB');
  assert.equal(pickVoice(voices, 'es').name, 'MX', 'any voice of the language beats none');
  assert.equal(pickVoice(voices, 'ja'), null);

  const spoken = [];
  const localStorage = memoryStorage();
  const speech = createSpeech({
    synth: { cancel() {}, getVoices: () => voices, speak: (u) => spoken.push([u.text, u.lang, u.voice?.name, u.rate]) },
    Utterance: class { constructor(text) { this.text = text; } },
    localStorage,
  });
  assert.ok(speech.speak('the house', 'en'));
  assert.deepEqual(spoken, [['the house', 'en-GB', 'GB', 0.9]]);
  assert.equal(speech.speak('   ', 'en'), false);
  assert.equal(speech.autoEnabled(), true);
  speech.setAutoEnabled(false);
  assert.equal(speech.autoEnabled(), false);
  assert.equal(createSpeech({ synth: undefined, Utterance: undefined, localStorage }).speak('x', 'en'), false);
});

test('direction and result wording', () => {
  assert.equal(promptSide('forward'), 'front');
  assert.equal(promptSide('reverse'), 'back');
  assert.equal(promptSide('mixed', () => 0.9), 'back');
  assert.equal(daysLabel(1), 'deň');
  assert.equal(daysLabel(3), 'dni');
  assert.equal(daysLabel(7), 'dní');
  assert.match(resultCopy(5, 5), /Všetko správne/);
  assert.match(resultCopy(0, 4), /vrátia skôr/);
});

function el() {
  const classes = new Set();
  return {
    textContent: '', checked: false, dataset: {}, style: {},
    classList: {
      add: (c) => classes.add(c), remove: (c) => classes.delete(c),
      toggle: (c, force) => ((force ?? !classes.has(c)) ? classes.add(c) : classes.delete(c)),
      contains: (c) => classes.has(c),
    },
    setAttribute() {},
  };
}

function studyRig(initialCards) {
  let items = initialCards.map((card) => ({ deckId: 'de', color: '#f5e3c4', ...card }));
  const recorded = [];
  const spoken = [];
  const names = ['overlay', 'progress', 'bar', 'deck', 'streak', 'streakLabel', 'mastered', 'learning', 'fresh',
    'today', 'due', 'shuffle', 'start', 'practice', 'card', 'prompt', 'hint', 'answer', 'promptLang',
    'answerLang', 'speakPrompt', 'reveal', 'grade', 'resultScore', 'resultText', 'resultStreak', 'again'];
  const elements = Object.fromEntries(names.map((name) => [name, el()]));
  elements.views = { start: el(), card: el(), done: el() };
  elements.directionButtons = [];
  const study = createStudy({
    elements,
    cards: {
      getAll: () => items,
      update: async (id, patch) => { items = items.map((c) => (c.id === id ? { ...c, ...patch } : c)); },
    },
    decks: { activeId: () => 'de', active: () => ({ id: 'de', name: 'Nemčina', lang: 'de', native: 'sk' }) },
    stats: { record: (known) => recorded.push(known), summary: () => ({ streak: 1, best: 1, reviewedToday: recorded.length, knownToday: 0 }) },
    speech: { supported: true, autoEnabled: () => true, speak: (text, lang) => spoken.push([text, lang]), stop() {} },
    toast() {},
    localStorage: memoryStorage({ laword_study_shuffle: 'false' }),
    now: () => 1000,
    random: () => 0.1,
  });
  return { study, elements, recorded, spoken, cards: () => items };
}

test('a session reveals, grades, retries a missed card once and scores first tries', async () => {
  const { study, elements, recorded, spoken, cards } = studyRig([
    { id: 'a', front: 'der Hund', back: 'pes', createdAt: 1 },
    { id: 'b', front: 'das Haus', back: 'dom', createdAt: 2 },
    { id: 'c', front: 'other deck', back: 'x', deckId: 'es', createdAt: 3 },
  ]);
  study.open();
  assert.equal(elements.due.textContent, 'Na opakovanie: 2 karty.');
  assert.ok(study.start());
  assert.equal(elements.prompt.textContent, 'der Hund');
  await study.grade(true);
  assert.equal(recorded.length, 0, 'grading needs the answer shown first');

  study.reveal();
  assert.deepEqual(spoken.at(-1), ['pes', 'de'], 'the back, in the language learned, is read on reveal');
  await study.grade(true);
  study.reveal();
  await study.grade(false);
  assert.equal(study.state().length, 3, 'the missed card comes back');
  assert.equal(elements.prompt.textContent, 'das Haus');
  study.reveal();
  await study.grade(true);

  assert.ok(!elements.views.done.classList.contains('hidden'));
  assert.equal(elements.resultScore.textContent, '1 / 2');
  assert.deepEqual(recorded, [true, false, true]);
  const byId = Object.fromEntries(cards().map((c) => [c.id, c]));
  assert.equal(byId.a.box, 1);
  assert.equal(byId.b.box, 1);
  assert.equal(byId.b.lapses, 1);
  assert.equal(byId.b.reviews, 2);
  assert.equal(byId.c.reviews, undefined, 'other decks are untouched');
});

test('reverse direction asks with the translation; nothing due offers practice', () => {
  const { study, elements } = studyRig([{ id: 'a', front: 'der Hund', back: 'pes', due: 5000, reviews: 1, box: 1 }]);
  study.open();
  assert.ok(elements.start.classList.contains('hidden'));
  assert.ok(!elements.practice.classList.contains('hidden'));
  assert.equal(study.start(), false, 'nothing due starts nothing');
  study.setDirection('reverse');
  assert.ok(study.start({ all: true }));
  assert.equal(elements.prompt.textContent, 'pes');
  assert.equal(elements.answer.textContent, 'der Hund');
  assert.ok(!elements.speakPrompt.classList.contains('hidden'), 'in reverse the foreign word is shown, so it can be heard');
  study.setDirection('forward');
  study.start({ all: true });
  assert.ok(elements.speakPrompt.classList.contains('hidden'), 'forward: hearing it early would give the answer away');
});
