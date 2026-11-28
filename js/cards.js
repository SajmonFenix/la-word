import { storage } from './storage.js';

export function createCards({
  persistence = storage,
  eventTarget = globalThis.document,
  createEvent = (type, options) => new CustomEvent(type, options),
  now = () => Date.now(),
  random = () => Math.random(),
} = {}) {

function generateId() {
  return now().toString(36) + random().toString(36).slice(2, 7);
}

const cards = {
  _items: [],

  async init() {
    this._items = await persistence.load();
    this._notify();
  },

  getAll() {
    return [...this._items];
  },

  getById(id) {
    return this._items.find(c => c.id === id) || null;
  },

  async add({ front, hint, back, color, deckId }) {
    return this._commitMutation(() => {
      const card = {
        id: generateId(),
        front: front.trim(),
        hint: (hint || '').trim(),
        back: back.trim(),
        color: color || '#4A90D9',
        favorite: false,
        createdAt: now()
      };
      if (deckId) card.deckId = deckId;
      this._items.push(card);
      return card;
    });
  },

  async update(id, updates) {
    const index = this._items.findIndex(c => c.id === id);
    if (index === -1) return null;
    return this._commitMutation(() => {
      this._items[index] = { ...this._items[index], ...updates };
      return this._items[index];
    });
  },

  async delete(id) {
    const index = this._items.findIndex(c => c.id === id);
    if (index === -1) return false;
    return this._commitMutation(() => {
      this._items.splice(index, 1);
      return true;
    });
  },

  count() {
    return this._items.length;
  },

  /** Cards whose deck is unknown (older cards, a deleted deck) move to `deckId`. */
  async adoptOrphans(validDeckIds, deckId) {
    const valid = new Set(validDeckIds);
    if (this._items.every(card => valid.has(card.deckId))) return 0;
    let moved = 0;
    await this._commitMutation(() => {
      this._items = this._items.map((card) => {
        if (valid.has(card.deckId)) return card;
        moved += 1;
        return { ...card, deckId };
      });
    });
    return moved;
  },

  async deleteDeck(deckId) {
    if (!this._items.some(card => card.deckId === deckId)) return 0;
    let removed = 0;
    await this._commitMutation(() => {
      const kept = this._items.filter(card => card.deckId !== deckId);
      removed = this._items.length - kept.length;
      this._items = kept;
    });
    return removed;
  },

  countByDeck(deckId) {
    return this._items.filter(card => card.deckId === deckId).length;
  },

  async _commitMutation(mutate) {
    const previous = this._items.map(card => ({ ...card }));
    const result = mutate();
    try {
      await persistence.save(this._items);
      this._notify();
      return result;
    } catch (error) {
      this._items = previous;
      throw error;
    }
  },

  _notify() {
    const event = createEvent('cards-change', { detail: this._items });
    eventTarget.dispatchEvent(event);
  }
};

return cards;
}

export const cards = createCards();
