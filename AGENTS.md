# la-word — Flashcard Learning App

PWA aplikácia na učenie sa slovíčok pomocou otočných kartičiek.

## Stack
- Vanilla HTML/CSS/JS (žiadny framework)
- IndexedDB pre primárne ukladanie dát
- localStorage ako fallback a záloha
- Service Worker pre offline režim
- MyMemory API pre automatický preklad

## Struktúra projektu
```
la-word/
├── index.html            # Hlavný HTML súbor
├── manifest.json         # PWA manifest
├── service-worker.js     # Service worker pre offline
├── css/
│   └── style.css         # Všetky štýly
├── js/
│   ├── app.js            # Inicializácia, eventy, routing
│   ├── cards.js          # CRUD operácie s kartami
│   ├── storage.js        # IndexedDB + localStorage persistence
│   ├── decks.js          # Balíčky (jazyk karty + jazyk prekladu), localStorage
│   ├── deck-sheet.js     # Prepínanie a úprava balíčkov
│   ├── languages.js      # Zoznam jazykov (kód, slovenský názov, vlajka)
│   ├── color.js          # Čitateľná farba textu podľa farby karty
│   └── ui.js             # DOM manipulácia, vlastný slider, renderovanie
├── docs/superpowers/     # Špecifikácie a plány
├── AGENTS.md
```

## Konvencie
- Kód v slovenčine/angličtine podľa kontextu (UI text v slovenčine)
- CSS triedy: kebab-case
- JS funkcie: camelCase
- localStorage kľúč: `laword_cards`
- IndexedDB databáza: `laword`, store: `cards`
- Žiadne externé knižnice — čistý vanilla JS/CSS

## Cards dátová štruktúra
```js
{
  id: "timestamp_nanoid",
  front: "slovo",         // predná strana
  hint: "pomôcka",        // voliteľné
  back: "translation",    // zadná strana (preklad)
  color: "#4A90D9",       // farba karty
  deckId: "d…",           // balíček; staré karty bez neho sa pri štarte priradia
  createdAt: 1700000000000
}
```

## Deck dátová štruktúra
```js
// localStorage `laword_decks` (pole), aktívny balíček `laword_active_deck`
{
  id: "d…",
  name: "Nemčina",
  lang: "de",     // jazyk slova na prednej strane (aj výslovnosť)
  native: "sk",   // jazyk prekladu na zadnej strane
  createdAt: 1700000000000
}
```
Automatický preklad používa jazyky aktívneho balíčka. Záloha (`la-carta-backup`, verzia 1)
obsahuje voliteľne `decks` a `activeDeckId`.
