import { LANGUAGES, language } from './languages.js';

export function deckLabel(deck) {
  return `${language(deck.lang).flag} ${deck.name}`;
}

export function deckSummary(deck, count) {
  const cards = count === 1 ? 'karta' : count >= 2 && count <= 4 ? 'karty' : 'kariet';
  return `${count} ${cards} · ${language(deck.native).name} → ${language(deck.lang).name}`;
}

export function getDeckDeleteCopy(deck, count) {
  return {
    title: 'Vymazať balíček?',
    message: count > 0
      ? `Balíček „${deck.name}“ sa vymaže spolu s ${count === 1 ? 'jednou kartou' : `${count} kartami`}. Toto sa nedá vrátiť.`
      : `Balíček „${deck.name}“ sa vymaže.`,
    confirmText: 'Vymazať',
    cancelText: 'Zrušiť',
  };
}

/**
 * The deck sheet: a list to switch decks, and a form to create or edit one.
 * `onSwitch` runs after the active deck changed, `onChange` after any edit.
 */
export function createDeckSheet({ elements, decks, cards, confirm, toast, onSwitch, onChange }) {
  const doc = elements.overlay.ownerDocument;
  let editingId = null;

  function fillLanguages(select, selected) {
    const options = LANGUAGES.map(({ code, name, flag }) => {
      const option = doc.createElement('option');
      option.value = code;
      option.textContent = `${flag} ${name}`;
      option.selected = code === selected;
      return option;
    });
    select.replaceChildren(...options);
    select.value = selected;
  }

  function renderList() {
    const activeId = decks.activeId();
    const rows = decks.list().map((deck) => {
      const item = doc.createElement('li');
      item.className = 'deck-item';
      const pick = doc.createElement('button');
      pick.type = 'button';
      pick.className = 'deck-row';
      pick.classList.toggle('is-active', deck.id === activeId);
      pick.setAttribute('aria-current', deck.id === activeId ? 'true' : 'false');
      const flag = doc.createElement('span');
      flag.className = 'deck-row-flag';
      flag.textContent = language(deck.lang).flag;
      const text = doc.createElement('span');
      text.className = 'deck-row-text';
      const name = doc.createElement('b');
      name.textContent = deck.name;
      const meta = doc.createElement('small');
      meta.textContent = deckSummary(deck, cards.countByDeck(deck.id));
      text.append(name, meta);
      pick.append(flag, text);
      pick.addEventListener('click', () => select(deck.id));
      const edit = doc.createElement('button');
      edit.type = 'button';
      edit.className = 'deck-edit';
      edit.setAttribute('aria-label', `Upraviť balíček ${deck.name}`);
      edit.textContent = '✎';
      edit.addEventListener('click', () => openForm(deck));
      item.append(pick, edit);
      return item;
    });
    elements.list.replaceChildren(...rows);
  }

  function showList() {
    editingId = null;
    elements.title.textContent = 'Balíčky';
    elements.form.classList.add('hidden');
    elements.listView.classList.remove('hidden');
    renderList();
  }

  function setError(message) {
    elements.error.textContent = message;
    elements.error.classList.toggle('hidden', !message);
  }

  function openForm(deck = null) {
    editingId = deck?.id ?? null;
    const base = deck ?? decks.active();
    elements.title.textContent = deck ? 'Upraviť balíček' : 'Nový balíček';
    elements.save.textContent = deck ? 'Uložiť' : 'Vytvoriť';
    elements.name.value = deck?.name ?? '';
    // A new deck starts from the current one's languages; most people learn into one native language.
    fillLanguages(elements.lang, deck ? deck.lang : base?.lang === 'en' ? 'de' : 'en');
    fillLanguages(elements.native, base?.native ?? 'sk');
    elements.remove.classList.toggle('hidden', !deck || decks.list().length <= 1);
    setError('');
    elements.listView.classList.add('hidden');
    elements.form.classList.remove('hidden');
    elements.name.focus();
  }

  function open() {
    showList();
    elements.overlay.classList.remove('hidden');
  }

  function close() {
    elements.overlay.classList.add('hidden');
    showList();
  }

  function select(id) {
    if (id !== decks.activeId() && decks.setActive(id)) onSwitch();
    close();
  }

  function submit(event) {
    event?.preventDefault();
    const name = elements.name.value.trim();
    const lang = elements.lang.value;
    const native = elements.native.value;
    if (!name) { setError('Zadaj názov balíčka.'); elements.name.focus(); return null; }
    if (lang === native) { setError('Jazyk, ktorý sa učíš, musí byť iný ako tvoj jazyk.'); return null; }
    if (editingId) {
      const updated = decks.update(editingId, { name, lang, native });
      onChange();
      showList();
      return updated;
    }
    const created = decks.add({ name, lang, native });
    decks.setActive(created.id);
    onSwitch();
    close();
    toast(`Balíček „${created.name}“ je pripravený.`);
    return created;
  }

  async function remove() {
    const deck = editingId ? decks.get(editingId) : null;
    if (!deck || decks.list().length <= 1) return false;
    const count = cards.countByDeck(deck.id);
    if (!await confirm(getDeckDeleteCopy(deck, count))) return false;
    const wasActive = decks.activeId() === deck.id;
    try {
      await cards.deleteDeck(deck.id);
    } catch {
      toast('Balíček sa nepodarilo vymazať.');
      return false;
    }
    decks.remove(deck.id);
    if (wasActive) onSwitch();
    else onChange();
    showList();
    return true;
  }

  return { open, close, showList, openForm, submit, remove, select };
}
