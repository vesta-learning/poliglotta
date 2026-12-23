// Shared ISO 639-1 locale flags, English display names, and localized missing-translation badges.

export const LANG_FLAGS = {
  ar: '🇸🇦',
  de: '🇩🇪',
  en: '🇬🇧',
  es: '🇪🇸',
  fr: '🇫🇷',
  hi: '🇮🇳',
  it: '🇮🇹',
  ja: '🇯🇵',
  ko: '🇰🇷',
  nl: '🇳🇱',
  pl: '🇵🇱',
  pt: '🇵🇹',
  ru: '🇷🇺',
  tr: '🇹🇷',
  zh: '🇨🇳',
}

export const LANG_EN_NAMES = {
  ar: 'Arabic',
  de: 'German',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  hi: 'Hindi',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  nl: 'Dutch',
  pl: 'Polish',
  pt: 'Portuguese',
  ru: 'Russian',
  tr: 'Turkish',
  zh: 'Chinese',
}

export const MISSING_LABEL_I18N = {
  en: 'Translation missing',
  it: 'Traduzione mancante',
  fr: 'Traduction manquante',
  es: 'Traducción faltante',
  de: 'Übersetzung fehlt',
  pt: 'Tradução ausente',
  nl: 'Vertaling ontbreekt',
  pl: 'Brak tłumaczenia',
  ru: 'Перевод отсутствует',
  tr: 'Çeviri eksik',
  ar: 'الترجمة غير متوفرة',
  hi: 'अनुवाद उपलब्ध नहीं',
  ja: '翻訳がありません',
  ko: '번역 없음',
  zh: '缺少翻译',
}

export function langDisplay(code, native) {
  const eng = LANG_EN_NAMES[code]
  return eng && eng.toLowerCase() !== String(native).toLowerCase() ? `${native} · ${eng}` : native
}
