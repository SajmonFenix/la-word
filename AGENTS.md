# La Carta — aplikácia na učenie slovíčok

PWA aplikácia na učenie sa slovíčok pomocou otočných kartičiek. Aplikácia sa volá **La Carta**;
`la-word` je len názov repozitára (a prefix kľúčov v úložisku, ktorý sa kvôli existujúcim dátam nemení).

## Stack
- Vanilla HTML/CSS/JS (žiadny framework)
- IndexedDB pre primárne ukladanie dát
- localStorage ako fallback a záloha
- Service Worker pre offline režim
- MyMemory API pre automatický preklad
- Web Speech API (speechSynthesis) pre výslovnosť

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
│   ├── srs.js            # Opakovanie v intervaloch (Leitner, 6 úrovní)
│   ├── study.js          # Režim učenia: Viem / Neviem, smer, zamiešanie
│   ├── stats.js          # Štatistiky a séria dní (localStorage `laword_stats`)
│   ├── speech.js         # Výslovnosť, prepínač `laword_speak_on_flip`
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
  box: 0,                 // učenie: úroveň 0–5 (od 3 = ovládam), voliteľné
  due: 1700000000000,     // učenie: kedy je karta znova na rade, voliteľné
  reviews: 0, lapses: 0,  // učenie: počet opakovaní a „neviem“, voliteľné
  createdAt: 1700000000000
}
```

## Deck dátová štruktúra
```js
// localStorage `laword_decks` (pole), aktívny balíček `laword_active_deck`
{
  id: "d…",
  name: "Nemčina",
  native: "sk",   // môj jazyk: predná strana karty
  lang: "it",     // jazyk, ktorý sa učím: zadná strana (preklad), číta sa nahlas
  createdAt: 1700000000000
}
```
Predná strana je vo vlastnom jazyku (napr. „ahoj“), zadná v učenom jazyku („Salve“).
Automatický preklad prekladá prednú stranu (`native`) do zadnej (`lang`) podľa aktívneho balíčka. Záloha (`la-carta-backup`, verzia 1)
obsahuje voliteľne `decks` a `activeDeckId`.
