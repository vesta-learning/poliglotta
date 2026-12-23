// Shared course catalog & header course-switcher helper used by portals, studio, and German preview.

export const COURSE_CATALOG = [
  { code: 'en', flag: '🇬🇧', native: 'English', en: 'English', ready: true, readyLevels: ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'] },
  { code: 'de', flag: '🇩🇪', native: 'Deutsch', en: 'German', ready: true, readyLevels: ['a1'] },
  { code: 'it', flag: '🇮🇹', native: 'Italiano', en: 'Italian', ready: false, readyLevels: [] },
  { code: 'es', flag: '🇪🇸', native: 'Español', en: 'Spanish', ready: false, readyLevels: [] },
  { code: 'fr', flag: '🇫🇷', native: 'Français', en: 'French', ready: false, readyLevels: [] },
  { code: 'pt', flag: '🇵🇹', native: 'Português', en: 'Portuguese', ready: false, readyLevels: [] },
  { code: 'ru', flag: '🇷🇺', native: 'Русский', en: 'Russian', ready: false, readyLevels: [] },
  { code: 'ja', flag: '🇯🇵', native: '日本語', en: 'Japanese', ready: false, readyLevels: [] },
  { code: 'zh', flag: '🇨🇳', native: '中文', en: 'Chinese', ready: false, readyLevels: [] },
]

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

const escapeHtml = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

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
