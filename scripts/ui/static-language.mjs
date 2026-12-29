import { LANG_FLAGS, LANG_EN_NAMES, MISSING_LABEL_I18N, SKIP_LINK_I18N } from './locales-meta.js'
import { FLAG_SHAPES } from './flag-icons.js'
import { API_LABELS, CONTRIBUTE_LABELS, LICENSE_LABELS, PROJECT_LABELS, RESOURCES_LABELS, RULES_LABELS } from './footer-copy.mjs'
import { MISSION_COPY } from './mission-copy.mjs'

const labels = {
it: ['Lingua','Tema chiaro','Tema scuro','Roadmap','Download e dataset'],
en: ['Language','Light theme','Dark theme','Roadmap','Downloads and datasets'],
de: ['Sprache','Helles Design','Dunkles Design','Projektplan','Downloads und Datensätze'],
es: ['Idioma','Tema claro','Tema oscuro','Hoja de ruta','Descargas y datos'],
fr: ['Langue','Thème clair','Thème sombre','Feuille de route','Téléchargements et données'],
pt: ['Idioma','Tema claro','Tema escuro','Roteiro','Transferências e dados'],
nl: ['Taal','Licht thema','Donker thema','Planning','Downloads en datasets'],
pl: ['Język','Jasny motyw','Ciemny motyw','Plan rozwoju','Pliki i dane'],
ru: ['Язык','Светлая тема','Тёмная тема','План развития','Загрузки и данные'],
tr: ['Dil','Açık tema','Koyu tema','Yol haritası','İndirmeler ve veriler'],
ar: ['اللغة','سمة فاتحة','سمة داكنة','خطة التطوير','التنزيلات والبيانات'],
hi: ['भाषा','हल्की थीम','गहरी थीम','विकास योजना','डाउनलोड और डेटासेट'],
ja: ['言語','ライトテーマ','ダークテーマ','開発計画','ダウンロードとデータ'],
ko: ['언어','밝은 테마','어두운 테마','개발 계획','다운로드 및 데이터'],
zh: ['语言','浅色主题','深色主题','开发计划','下载与数据'],
}
export const STATIC_LANGUAGE_SCRIPT = `setTimeout(function () {
  var flags = ${JSON.stringify(LANG_FLAGS)}
  var flagShapes = ${JSON.stringify(FLAG_SHAPES)}
  function makeFlagSvg(code, cls) {
    var shapes = flagShapes[code]
    if (!shapes) {
      var fallback = document.createElement('span')
      fallback.className = cls || 'pg-flag-svg'
      fallback.textContent = (code || '').toUpperCase()
      return fallback
    }
    var ns = 'http://www.w3.org/2000/svg'
    var svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 24 16')
    svg.setAttribute('width', '24')
    svg.setAttribute('height', '16')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('focusable', 'false')
    svg.setAttribute('class', cls || 'pg-flag-svg')
    for (var i = 0; i < shapes.length; i++) {
      var node = document.createElementNS(ns, shapes[i][0])
      var attrs = shapes[i][1]
      for (var k in attrs) node.setAttribute(k, String(attrs[k]))
      svg.append(node)
    }
    return svg
  }
  var missing = ${JSON.stringify(MISSING_LABEL_I18N)}
  var skipLabels = ${JSON.stringify(SKIP_LINK_I18N)}
  var names = ${JSON.stringify(LANG_EN_NAMES)}
  var labels = ${JSON.stringify(labels)}
  var apiLabels = ${JSON.stringify(API_LABELS)}
  var contributeLabels = ${JSON.stringify(CONTRIBUTE_LABELS)}
  var licenseLabels = ${JSON.stringify(LICENSE_LABELS)}
  var projectLabels = ${JSON.stringify(PROJECT_LABELS)}
  var resourcesLabels = ${JSON.stringify(RESOURCES_LABELS)}
  var rulesLabels = ${JSON.stringify(RULES_LABELS)}
  var crumbs = ${JSON.stringify(Object.fromEntries(Object.entries(MISSION_COPY).map(([code,copy])=>[code,copy.crumb])))}
  var floating = document.querySelector('.floating-controls')
  if (!floating || floating.querySelector('.language-picker')) return
  var picker = document.createElement('details')
  picker.className = 'language-picker'
  var summary = document.createElement('summary')
  var search = document.createElement('input')
  search.type = 'search'
  var options = document.createElement('div')
  options.className = 'language-options'
  picker.append(summary, search, options)
  floating.prepend(picker)
  var selected = 'it'
  var nativeNames = {}
  Object.keys(names).forEach(function(code) {
    try { nativeNames[code] = new Intl.DisplayNames([code], {type:'language'}).of(code) } catch(e) { nativeNames[code] = names[code] }
  })
  function readKnownLangs() {
    try {
      var s = JSON.parse(localStorage.getItem('polyglotta.session.v1') || 'null')
      var list = s && s.user && s.user.languages && Array.isArray(s.user.languages.known) ? s.user.languages.known : []
      return list.filter(function(c) { return Object.hasOwn(names, c) })
    } catch (e) { return [] }
  }
  function makeLangBtn(code) {
    var text = nativeNames[code] + ' · ' + names[code]
    var button = document.createElement('button')
    button.type = 'button'
    button.lang = code
    button.append(makeFlagSvg(code, 'pg-flag-svg'), document.createTextNode(' ' + text))
    if (code === selected) button.setAttribute('aria-current','true')
    button.onclick = function() {
      choose(code)
      try { localStorage.setItem('polyglotta.ui', code) } catch(e) {}
      if (location.protocol === 'file:') {
        try {
          var state = window.name.indexOf('poliglotta:') === 0 ? JSON.parse(window.name.slice(11)) : {}
          state.ui = code
          window.name = 'poliglotta:' + JSON.stringify(state)
        } catch(e) {}
      }
      picker.open = false
      summary.focus()
    }
    return button
  }
  function list() {
    options.replaceChildren()
    var query = search.value.trim().toLowerCase()
    if (!query) {
      var known = readKnownLangs()
      if (known.length) {
        known.forEach(function(code) { options.append(makeLangBtn(code)) })
        var sep = document.createElement('hr')
        sep.className = 'lang-picker-sep'
        options.append(sep)
      }
    }
    Object.keys(names).forEach(function(code) {
      var text = nativeNames[code] + ' · ' + names[code]
      if (query && !(text + ' ' + code).toLowerCase().includes(query)) return
      options.append(makeLangBtn(code))
    })
  }
  function choose(code) {
    selected = Object.hasOwn(names,code) ? code : 'it'
    document.documentElement.lang = selected
    document.documentElement.dir = selected === 'ar' ? 'rtl' : 'ltr'
    summary.replaceChildren(makeFlagSvg(selected, 'pg-flag-svg is-dock'))
    summary.setAttribute('aria-label', labels[selected][0] + ': ' + nativeNames[selected])
    summary.title = summary.getAttribute('aria-label')
    search.placeholder = labels[selected][0]
    search.setAttribute('aria-label', labels[selected][0])
    var toggle = document.getElementById('theme-toggle')
    function themeLabel() {
      if (!toggle) return
      var label = labels[selected][document.documentElement.dataset.theme === 'night' ? 1 : 2]
      toggle.setAttribute('aria-label',label)
      toggle.title = label
    }
    themeLabel()
    if (toggle && !toggle.dataset.localized) {
      toggle.dataset.localized = 'true'
      new MutationObserver(themeLabel).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    }
    document.querySelectorAll('.footer-link').forEach(function(link) {
      var span = link.querySelector('span')
      if (!span) return
      var href = link.getAttribute('href') || ''
      if (href.includes('project/index.html')) span.textContent = projectLabels[selected]
      if (href.includes('resources/index.html')) span.textContent = resourcesLabels[selected]
      if (href.includes('rules/index.html')) span.textContent = rulesLabels[selected]
      if (href.includes('api/index.html')) span.textContent = apiLabels[selected]
      if (href.includes('contribute/index.html')) span.textContent = contributeLabels[selected]
      if (href.includes('licenses/index.html')) span.textContent = licenseLabels[selected]
      if (/mission/.test(href)) span.textContent = crumbs[selected]
      if (/roadmap/.test(href)) span.textContent = labels[selected][3]
      if (/downloads/.test(href)) span.textContent = labels[selected][4]
    })
    var skipEl = document.querySelector('.skip-link')
    if (skipEl && skipLabels[selected]) skipEl.textContent = skipLabels[selected]
    var main = document.querySelector('main')
    if (main && !main.querySelector('[data-mission], [data-localized-page], .dl-hero')) {
      main.lang = 'it'
      var badge = document.getElementById('static-translation-missing')
      if (!badge) {
        badge = document.createElement('a')
        badge.id = 'static-translation-missing'
        badge.className = 'missing'
        badge.href = 'https://github.com/vesta-learning/poliglotta/issues/new'
        main.prepend(badge)
      }
      badge.hidden = selected === 'it'
      badge.lang = selected
      badge.textContent = '⚠ ' + missing[selected] + ' · ' + selected.toUpperCase()
    }
    list()
    window.dispatchEvent(new CustomEvent('poliglotta:language',{detail:selected}))
  }
  search.oninput = list
  picker.ontoggle = function() { if (picker.open) { search.value = ''; list(); search.focus() } }
  picker.onkeydown = function(event) {
    if (event.key === 'Escape') { picker.open = false; summary.focus() }
    var rows = Array.from(options.querySelectorAll('button'))
    var index = rows.indexOf(document.activeElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      ;(rows[index + (event.key === 'ArrowDown' ? 1 : -1)] || search).focus()
    }
    if (event.key === 'Enter' && document.activeElement === search) { event.preventDefault(); rows[0]?.click() }
  }
  document.addEventListener('click',function(event) { if (!picker.contains(event.target)) picker.open = false })
  function restore() {
    var code = 'it'
    try { code = localStorage.getItem('polyglotta.ui') || navigator.language.split('-')[0] } catch(e) {}
    if (location.protocol === 'file:' && window.name.indexOf('poliglotta:') === 0) {
      try { code = JSON.parse(window.name.slice(11)).ui || code } catch(e) {}
    }
    choose(code)
  }
  window.addEventListener('storage',restore)
  window.addEventListener('pageshow',restore)
  restore()
}, 0)`
