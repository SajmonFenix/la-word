export const SPEAK_KEY = 'laword_speak_on_flip';

/** Regional tags pick a natural voice where a bare code would not. */
const VOICE_TAGS = {
  en: 'en-GB', de: 'de-DE', es: 'es-ES', it: 'it-IT', fr: 'fr-FR', pt: 'pt-PT', sk: 'sk-SK',
  cs: 'cs-CZ', pl: 'pl-PL', hu: 'hu-HU', uk: 'uk-UA', ru: 'ru-RU', nl: 'nl-NL', sv: 'sv-SE',
  no: 'nb-NO', da: 'da-DK', fi: 'fi-FI', el: 'el-GR', tr: 'tr-TR', zh: 'zh-CN', ja: 'ja-JP',
  ko: 'ko-KR', ar: 'ar-SA', he: 'he-IL', hi: 'hi-IN', hr: 'hr-HR', ro: 'ro-RO', bg: 'bg-BG',
};

export function voiceTag(code) {
  return VOICE_TAGS[code] ?? code;
}

/** The best voice for a language: exact region first, then any voice of the language. */
export function pickVoice(voices, code) {
  const tag = voiceTag(code).toLowerCase();
  const base = code.toLowerCase();
  const lang = (voice) => String(voice.lang || '').toLowerCase().replace('_', '-');
  return voices.find((voice) => lang(voice) === tag)
    ?? voices.find((voice) => lang(voice).split('-')[0] === base)
    ?? null;
}

export function createSpeech({
  synth = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance,
  localStorage = globalThis.localStorage,
} = {}) {
  const supported = Boolean(synth && Utterance);

  return {
    supported,
    /** Reading aloud on flip is on unless the user turned it off. */
    autoEnabled() {
      try { return localStorage.getItem(SPEAK_KEY) !== 'false'; } catch { return true; }
    },
    setAutoEnabled(enabled) {
      try { localStorage.setItem(SPEAK_KEY, String(Boolean(enabled))); } catch { /* not remembered */ }
    },
    speak(text, code) {
      if (!supported || !String(text || '').trim()) return false;
      synth.cancel();
      const utterance = new Utterance(text);
      utterance.lang = voiceTag(code);
      const voice = pickVoice(synth.getVoices?.() ?? [], code);
      if (voice) utterance.voice = voice;
      utterance.rate = 0.9;
      synth.speak(utterance);
      return true;
    },
    stop() {
      if (supported) synth.cancel();
    },
  };
}
