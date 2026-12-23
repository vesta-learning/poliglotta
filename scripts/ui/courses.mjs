// Shared course catalog, framework metadata, and header course-switcher helper.
import { escapeHtml } from './html.mjs'

export const COURSE_CATALOG = [
  {
    code: 'en',
    localeKey: 'english',
    flag: '🇬🇧',
    native: 'English',
    it: 'Inglese',
    en: 'English',
    introIt: 'Grammatica inglese',
    introEn: 'English grammar',
    framework: 'CEFR A1–C2',
    levelSummary: 'A1–C2',
    ready: true,
    readyLevels: ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'],
  },
  {
    code: 'de',
    localeKey: 'german',
    flag: '🇩🇪',
    native: 'Deutsch',
    it: 'Tedesco',
    en: 'German',
    introIt: 'Grammatica tedesca',
    introEn: 'German grammar',
    framework: 'CEFR A1–C2',
    levelSummary: 'A1 Preview',
    ready: true,
    readyLevels: ['a1'],
  },
  { code: 'it', localeKey: 'italian', flag: '🇮🇹', native: 'Italiano', it: 'Italiano', en: 'Italian', introIt: 'Grammatica italiana', introEn: 'Italian grammar', framework: 'CEFR A1–C2', levelSummary: '', ready: false, readyLevels: [] },
  { code: 'es', localeKey: 'spanish', flag: '🇪🇸', native: 'Español', it: 'Spagnolo', en: 'Spanish', introIt: 'Grammatica spagnola', introEn: 'Spanish grammar', framework: 'CEFR A1–C2', levelSummary: '', ready: false, readyLevels: [] },
  { code: 'fr', localeKey: 'french', flag: '🇫🇷', native: 'Français', it: 'Francese', en: 'French', introIt: 'Grammatica francese', introEn: 'French grammar', framework: 'CEFR A1–C2', levelSummary: '', ready: false, readyLevels: [] },
  { code: 'pt', localeKey: 'portuguese', flag: '🇵🇹', native: 'Português', it: 'Portoghese', en: 'Portuguese', introIt: 'Grammatica portoghese', introEn: 'Portuguese grammar', framework: 'CEFR A1–C2', levelSummary: '', ready: false, readyLevels: [] },
  { code: 'ru', localeKey: 'russian', flag: '🇷🇺', native: 'Русский', it: 'Russo', en: 'Russian', introIt: 'Grammatica russa', introEn: 'Russian grammar', framework: 'TRKI / ТРКИ', levelSummary: '', ready: false, readyLevels: [] },
  { code: 'ja', localeKey: 'japanese', flag: '🇯🇵', native: '日本語', it: 'Giapponese', en: 'Japanese', introIt: 'Grammatica giapponese', introEn: 'Japanese grammar', framework: 'JLPT N5–N1', levelSummary: '', ready: false, readyLevels: [] },
  { code: 'zh', localeKey: 'chinese', flag: '🇨🇳', native: '中文', it: 'Cinese', en: 'Chinese', introIt: 'Grammatica cinese', introEn: 'Chinese grammar', framework: 'HSK 3.0 · 1–6', levelSummary: '', ready: false, readyLevels: [] },
]

export function getCourseMeta(courseCode, level = 'A1') {
  const c = COURSE_CATALOG.find((x) => x.code === courseCode) || COURSE_CATALOG[0]
  const downloadsHref =
    c.code === 'en'
      ? `../../downloads/index.html?level=${String(level).toLowerCase()}`
      : `../../downloads/${c.code}/index.html`
  return {
    code: c.code,
    native: c.native,
    it: c.it,
    en: c.en,
    introIt: c.introIt,
    introEn: c.introEn,
    readyLevels: c.readyLevels,
    downloadsHref,
  }
}

export function getPlannedCourses() {
  return COURSE_CATALOG.filter((c) => !c.ready).map((c) => ({
    language: c.code,
    label: c.en,
    framework: c.framework,
    notes: `Planned ${c.framework} course`,
  }))
}

export const COURSE_LABEL_I18N = {
  it: 'Corso:',
  en: 'Course:',
  fr: 'Cours :',
  es: 'Curso:',
  de: 'Kurs:',
  pt: 'Curso:',
  nl: 'Cursus:',
  pl: 'Kurs:',
  ru: 'Курс:',
  tr: 'Kurs:',
  ar: 'الدورة:',
  hi: 'कोर्स:',
  ja: 'コース:',
  ko: '코스:',
  zh: '课程：',
}

export const COURSE_SOON_I18N = {
  it: 'Prossimamente',
  en: 'Coming soon',
  fr: 'Bientôt',
  es: 'Próximamente',
  de: 'Demnächst',
  pt: 'Em breve',
  nl: 'Binnenkort',
  pl: 'Wkrótce',
  ru: 'Скоро',
  tr: 'Yakında',
  ar: 'قريبًا',
  hi: 'जल्द आ रहा है',
  ja: '近日公開',
  ko: '준비 중',
  zh: '即将推出',
}

export function courseBaseLabel(course) {
  return course.native === course.en
    ? `${course.flag} ${course.native}`
    : `${course.flag} ${course.native} · ${course.en}`
}

export function renderCourseSwitcherHtml(currentCourse, rootPrefix = '..', uiLang = 'it') {
  const label = COURSE_LABEL_I18N[uiLang] || COURSE_LABEL_I18N.en
  const soon = COURSE_SOON_I18N[uiLang] || COURSE_SOON_I18N.en
  const ariaLabel = label.replace(/[:：\s]+$/, '')
  const options = COURSE_CATALOG.map((course) => {
    const base = courseBaseLabel(course)
    const selected = course.code === currentCourse ? ' selected' : ''
    if (course.ready) {
      return `<option value="${escapeHtml(course.code)}"${selected}>${escapeHtml(base)}</option>`
    }
    return `<option value="${escapeHtml(course.code)}" disabled data-soon-base="${escapeHtml(base)}">${escapeHtml(base + ' · ' + soon)}</option>`
  }).join('')
  return (
    `<label class="course-switcher" data-course-root="${escapeHtml(rootPrefix)}">` +
    `<span class="course-switcher-label" data-course-label>${escapeHtml(label)}</span>` +
    `<select class="course-switcher-select" aria-label="${escapeHtml(ariaLabel)}" data-current-course="${escapeHtml(currentCourse)}">${options}</select>` +
    `</label>`
  )
}
