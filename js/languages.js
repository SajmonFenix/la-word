/**
 * Languages a deck can be learned in. Codes are the ISO 639-1 codes that
 * MyMemory (translation) and the Web Speech API (pronunciation) both accept.
 */
export const LANGUAGES = [
  ['sk', 'Slovenčina', '🇸🇰'], ['cs', 'Čeština', '🇨🇿'], ['en', 'Angličtina', '🇬🇧'],
  ['de', 'Nemčina', '🇩🇪'], ['es', 'Španielčina', '🇪🇸'], ['it', 'Taliančina', '🇮🇹'],
  ['fr', 'Francúzština', '🇫🇷'], ['pt', 'Portugalčina', '🇵🇹'], ['pl', 'Poľština', '🇵🇱'],
  ['hu', 'Maďarčina', '🇭🇺'], ['uk', 'Ukrajinčina', '🇺🇦'], ['ru', 'Ruština', '🇷🇺'],
  ['hr', 'Chorvátčina', '🇭🇷'], ['sr', 'Srbčina', '🇷🇸'], ['sl', 'Slovinčina', '🇸🇮'],
  ['bg', 'Bulharčina', '🇧🇬'], ['ro', 'Rumunčina', '🇷🇴'], ['el', 'Gréčtina', '🇬🇷'],
  ['nl', 'Holandčina', '🇳🇱'], ['sv', 'Švédčina', '🇸🇪'], ['no', 'Nórčina', '🇳🇴'],
  ['da', 'Dánčina', '🇩🇰'], ['fi', 'Fínčina', '🇫🇮'], ['et', 'Estónčina', '🇪🇪'],
  ['lv', 'Lotyština', '🇱🇻'], ['lt', 'Litovčina', '🇱🇹'], ['tr', 'Turečtina', '🇹🇷'],
  ['ar', 'Arabčina', '🇸🇦'], ['he', 'Hebrejčina', '🇮🇱'], ['hi', 'Hindčina', '🇮🇳'],
  ['zh', 'Čínština', '🇨🇳'], ['ja', 'Japončina', '🇯🇵'], ['ko', 'Kórejčina', '🇰🇷'],
  ['vi', 'Vietnamčina', '🇻🇳'], ['th', 'Thajčina', '🇹🇭'], ['id', 'Indonézština', '🇮🇩'],
  ['ga', 'Írčina', '🇮🇪'], ['is', 'Islandčina', '🇮🇸'], ['la', 'Latinčina', '🏛️'],
  ['eo', 'Esperanto', '🌍'],
].map(([code, name, flag]) => ({ code, name, flag }));

const BY_CODE = new Map(LANGUAGES.map((language) => [language.code, language]));

export function isLanguage(code) {
  return BY_CODE.has(code);
}

export function language(code) {
  return BY_CODE.get(code) ?? { code, name: String(code || '').toUpperCase(), flag: '🌐' };
}
