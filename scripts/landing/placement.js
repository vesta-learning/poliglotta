import { correggi } from '@poliglotta/core'
import { assess, sample } from '../studio/assessment.js'
const { course, bank, size, revision, written, rules, titles } = JSON.parse(
  document.getElementById('data').textContent,
)
const levels = Object.keys(bank)
const key = 'polyglotta.placement.' + course + '.v1'
const root = document.querySelector('main')
let it = navigator.language.startsWith('it')
let run, result
try {
  it = (localStorage.getItem('polyglotta.ui') || navigator.language).startsWith('it')
  result = JSON.parse(localStorage.getItem(key))
  const saved = JSON.parse(localStorage.getItem(key + '.run'))
  if (saved?.revision === revision) run = saved
} catch {}
document.documentElement.lang = it ? 'it' : 'en'
const t = (a, b) => (it ? a : b)
const label = course === 'de' ? t('Diagnosi A1', 'A1 diagnostic') : t('Test di livello', 'Placement test')
document.title = label + ' · Poliglotta'
function add(parent, tag, text, cls = '') {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  parent.append(node)
  return node
}
function action(text, fn, cls = 'primary') {
  const b = add(root, 'button', text, cls)
  b.onclick = fn
  return b
}
function shuffle(items) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
function persist() {
  try {
    if (run) localStorage.setItem(key + '.run', JSON.stringify(run))
    else {
      localStorage.setItem(key, JSON.stringify(result))
      localStorage.removeItem(key + '.run')
    }
  } catch {
    document.getElementById('warning').textContent = t(
      'Salvataggio locale non disponibile',
      'Local saving unavailable',
    )
  }
}
function start() {
  const questions = sample(bank, size, shuffle, written)
  run = { revision, answers: [], queue: questions.map((q) => [q.level, q.id, q.options]) }
  persist()
  play()
}
function play() {
  root.replaceChildren()
  const i = run.answers.length
  if (i === run.queue.length) {
    const questions = run.queue.map(([level, id]) => ({ ...bank[level].find((q) => q.id === id), level }))
    result = assess(levels, questions, run.answers)
    run = null
    persist()
    return home()
  }
  const [level, id, options] = run.queue[i]
  const q = bank[level].find((row) => row.id === id)
  add(root, 'div', label + ' · ' + (i + 1) + ' / ' + run.queue.length, 'meta')
  const bar = add(root, 'progress', '')
  bar.max = run.queue.length
  bar.value = i
  bar.setAttribute('aria-label', label)
  const prompt = add(root, 'h1', q.prompt, 'sentence')
  prompt.lang = course
  prompt.tabIndex = -1
  prompt.focus()
  const answer = (value) => {
    run.answers.push(value)
    persist()
    play()
  }
  if (q.accept) {
    const words = q.prompt.split(/\s+/)
    prompt.replaceChildren()
    words.forEach((word, index) => {
      if (index) prompt.append(' ')
      if (index === q.wrong_token) add(prompt, 'mark', word)
      else prompt.append(word)
    })
    const form = add(root, 'form', '')
    const label = add(form, 'label', t('Correggi la parola evidenziata', 'Correct the highlighted word'))
    const field = add(label, 'input', '')
    field.autocomplete = 'off'
    field.spellcheck = false
    field.required = true
    field.maxLength = 80
    add(form, 'button', t('Conferma', 'Submit'), 'primary')
    form.onsubmit = (e) => {
      e.preventDefault()
      if (!field.value.trim()) return
      const task = { ...q, type: 'error-id' }
      answer(correggi(task, task, q.wrong_token + ':' + field.value, rules).corretto)
    }
  }
  for (const n of options) action(q.options[n], () => answer(n), 'option').lang = course
  action(t('Non lo so', 'I don’t know'), () => answer(-1), 'link')
  action(t('Pausa', 'Pause'), home, 'link')
}
function home() {
  root.replaceChildren()
  add(root, 'h1', label)
  add(
    root,
    'p',
    course === 'de'
      ? t('Prova breve sulle sole lezioni A1 disponibili.', 'Short check covering only the available A1 lessons.')
      : t(
          'Domande casuali di grammatica da A1 a C2. Riparti dal primo livello con meno di 26/30, 8/10 correzioni o 16/20 scelte corrette.',
          'Random grammar questions from A1 to C2. Start at the first level below 26/30 overall, 8/10 written corrections or 16/20 choices.',
        ),
  )
  add(
    root,
    'p',
    size * levels.length +
      t(
        ' domande · Puoi fare una pausa e riprendere qui. Il risultato è orientativo e non completa le lezioni.',
        ' questions · Pause and resume here. This estimate does not mark lessons complete.',
      ),
  )
  if (result?.results) {
    const next = levels.includes(result.next) ? result.next : null
    if (course === 'en') {
      const recommendation = add(
        root,
        'a',
        next
          ? t('Inizia da ', 'Start at ') + next
          : t('Tutte le soglie superate · Approfondisci C2', 'All thresholds met · Explore C2'),
        'placement-link',
      )
      recommendation.href = '../' + (next || 'C2').toLowerCase() + '/index.html?view=map'
    }
    for (const row of result.results) {
      if (!levels.includes(row.level)) continue
      const section = add(root, 'section', '')
      add(
        section,
        'h2',
        row.level + ' · ' + Math.round((100 * row.correct) / row.total) + '% · ' + row.correct + ' / ' + row.total,
      )
      if(row.breakdown?.[1]?.total){
        const [choice,typed]=row.breakdown
        add(section,'p', t('Scelte','Choices')+' '+choice.correct+'/'+choice.total+' · '+t('Correzioni','Corrections')+' '+typed.correct+'/'+typed.total+' · '+(row.passed?t('Soglia superata','Threshold met'):t('Da consolidare','Needs practice')))
        add(section,'small','◇ '+row.credited.length+t(' argomenti riconosciuti. Servono almeno 3 risposte nel capitolo, tutte corrette, inclusa una scritta.',' topics credited. Requires at least 3 answers in a chapter, all correct, including a written correction.'))
      }
      if (row.review.length) add(section, 'p', t('Da ripassare', 'Review'))
      for (const slug of row.review) {
        const q = titles[slug]
        if (!q || !Object.hasOwn(titles, slug)) continue
        const link = add(section, 'a', q[it ? 'it' : 'en'], 'placement-topic')
        link.href =
          course === 'de' ? '../a1/index.html#' + slug : '../' + row.level.toLowerCase() + '/index.html#' + slug
      }
    }
  }
  if (run) action(t('Riprendi', 'Resume') + ' · ' + run.answers.length + ' / ' + run.queue.length, play)
  action(
    result || run ? t('Nuovo test', 'New test') : t('Inizia', 'Start'),
    () => {
      if (!run || confirm(t('Sostituire il test in corso?', 'Replace your current test?'))) start()
    },
    run ? 'link' : 'primary',
  )
}
home()
