// German (Deutsch) A1–C2 CEFR course data consumed by the unified studio build and open-dataset exporter.

export const LEVELS = [
  { code: 'A1', titleEn: 'Foundations · Introductions', titleIt: 'Basi · Presentarsi', prereq: [], ready: true, planned: 5 },
  { code: 'A2', titleEn: 'Everyday situations · Past tenses', titleIt: 'Vita quotidiana · Passato', prereq: ['A1'], ready: false, planned: 18 },
  { code: 'B1', titleEn: 'Independent use · Subordinate clauses', titleIt: 'Autonomia · Subordinate', prereq: ['A2'], ready: false, planned: 20 },
  { code: 'B2', titleEn: 'Complex arguments · Passive & Konjunktiv', titleIt: 'Testi complessi · Passivo e Konjunktiv', prereq: ['B1'], ready: false, planned: 20 },
  { code: 'C1', titleEn: 'Nuance · Academic & nominal style', titleIt: 'Sfumature · Stile nominale', prereq: ['B2'], ready: false, planned: 16 },
  { code: 'C2', titleEn: 'Mastery · Precision & idiomatic control', titleIt: 'Padronanza · Precisione e registro', prereq: ['C1'], ready: false, planned: 14 },
]

export const LESSONS = [
  {
    id: 'de-pronouns',
    order: 1,
    level: 'A1',
    prereq: [],
    category: 'Pronouns',
    titleEn: 'Personal pronouns',
    titleIt: 'Pronomi personali',
    bodyEn: 'German distinguishes informal singular (du), informal plural (ihr), and formal (Sie, always capitalized). Er/sie/es match the grammatical gender of the noun.',
    bodyIt: 'Il tedesco distingue il singolare informale (du), il plurale informale (ihr) e il formale (Sie, sempre maiuscolo). Er/sie/es seguono il genere grammaticale del nome.',
    richIt: '### Quadro rapido dei pronomi\n\n- **ich** — io\n- **du** — tu (informale singolare)\n- **er / sie / es** — lui / lei / esso (segue il genere grammaticale)\n- **wir** — noi\n- **ihr** — voi (informale plurale)\n- **sie / Sie** — essi / Lei (formale, sempre maiuscolo)\n\n[!TIP] Il pronome formale **Sie** (*Lei*) si scrive **sempre** con la S maiuscola, anche in mezzo alla frase.',
    richEn: '### Quick pronoun overview\n\n- **ich** — I\n- **du** — you (informal singular)\n- **er / sie / es** — he / she / it (matches grammatical gender)\n- **wir** — we\n- **ihr** — you all (informal plural)\n- **sie / Sie** — they / you (formal, always capitalized)\n\n[!TIP] The formal pronoun **Sie** (*you*) is **always** capitalized, even in the middle of a sentence.',
    exampleDe: 'Hallo, ich heiße Lukas. Woher kommst du?',
    exampleEn: 'Hello, my name is Lukas. Where do you come from?',
    exampleIt: 'Ciao, mi chiamo Lukas. Da dove vieni?',
    question: '___ wohne in Berlin.',
    options: ['Ich', 'Du', 'Wir'],
    answer: 0,
  },
  {
    id: 'de-sein',
    order: 2,
    level: 'A1',
    prereq: ['de-pronouns'],
    category: 'Verbs',
    titleEn: 'sein (to be) in the present',
    titleIt: 'sein (essere) al presente',
    bodyEn: 'sein is irregular and essential: ich bin, du bist, er/sie/es ist, wir sind, ihr seid, sie/Sie sind.',
    bodyIt: 'sein è irregolare e fondamentale: ich bin, du bist, er/sie/es ist, wir sind, ihr seid, sie/Sie sind.',
    richIt: '| Pronome | `sein` | Traduzione |\n|---|---|---|\n| ich | **bin** | sono |\n| du | **bist** | sei |\n| er / sie / es | **ist** | è |\n| wir | **sind** | siamo |\n| ihr | **seid** | siete |\n| sie / Sie | **sind** | sono / è (Lei) |\n\n- Memorizza per prime le forme ad alta frequenza: `ich bin`, `du bist`, `er/sie/es ist`.\n- `wir`, `sie` e `Sie` condividono la stessa forma **`sind`**.',
    richEn: '| Pronoun | `sein` | Meaning |\n|---|---|---|\n| ich | **bin** | I am |\n| du | **bist** | you are |\n| er / sie / es | **ist** | he / she / it is |\n| wir | **sind** | we are |\n| ihr | **seid** | you are (pl.) |\n| sie / Sie | **sind** | they / you (formal) are |\n\n- Master the high-frequency singular forms first: `ich bin`, `du bist`, `er/sie/es ist`.\n- `wir`, `sie`, and `Sie` all share the form **`sind`**.',
    exampleDe: 'Wir sind heute im Büro.',
    exampleEn: 'We are in the office today.',
    exampleIt: 'Oggi siamo in ufficio.',
    question: 'Maria ___ Ärztin.',
    options: ['bin', 'ist', 'seid'],
    answer: 1,
  },
  {
    id: 'de-articles',
    order: 3,
    level: 'A1',
    prereq: ['de-pronouns'],
    category: 'Nouns & Articles',
    titleEn: 'Definite articles (der / die / das)',
    titleIt: 'Articoli determinativi (der / die / das)',
    bodyEn: 'Every German noun has a grammatical gender: der (masculine), die (feminine), das (neuter). Always learn each noun together with its article. Plural uses die.',
    bodyIt: 'Ogni nome tedesco ha un genere grammaticale: der (maschile), die (femminile), das (neutro). Impara sempre il nome insieme al suo articolo. Al plurale si usa die.',
    richIt: '| Genere | Articolo | Esempio |\n|---|---|---|\n| Maschile | **der** | der Tisch (il tavolo) |\n| Femminile | **die** | die Lampe (la lampada) |\n| Neutro | **das** | das Buch (il libro) |\n| Plurale | **die** | die Bücher (i libri) |\n\n> [!TIP] Memorizza ogni nuovo sostantivo sempre insieme al suo articolo (`der Tisch`, non solo `Tisch`) e con la maiuscola.',
    richEn: '| Gender | Article | Example |\n|---|---|---|\n| Masculine | **der** | der Tisch (the table) |\n| Feminine | **die** | die Lampe (the lamp) |\n| Neuter | **das** | das Buch (the book) |\n| Plural | **die** | die Bücher (the books) |\n\n> [!TIP] Always memorize each new noun with its article (`der Tisch`, not just `Tisch`) and capitalized.',
    exampleDe: 'Der Tisch, die Lampe, das Buch.',
    exampleEn: 'The table, the lamp, the book.',
    exampleIt: 'Il tavolo, la lampada, il libro.',
    question: '___ Buch liegt auf dem Tisch.',
    options: ['Der', 'Die', 'Das'],
    answer: 2,
  },
  {
    id: 'de-v2',
    order: 4,
    level: 'A1',
    prereq: ['de-sein'],
    category: 'Word Order',
    titleEn: 'V2 word order in main clauses',
    titleIt: 'Posizione del verbo (V2)',
    bodyEn: 'In a German statement, the conjugated verb always occupies the second slot (V2). If you start with a time expression, the subject moves right after the verb.',
    bodyIt: 'In una frase affermativa tedesca il verbo coniugato occupa sempre la seconda posizione (V2). Se inizi con un complemento di tempo, il soggetto passa subito dopo il verbo.',
    richIt: '> [!WARNING] Non tradurre letteralmente dall’italiano o dall’inglese: *Heute ich lerne* è scorretto! Il verbo coniugato resta **sempre** al 2° posto.\n\n1. **Ich** *lerne* heute Deutsch.\n2. **Heute** *lerne* ich Deutsch.\n3. **Morgen** *fahren* wir nach München.',
    richEn: '> [!WARNING] Do not keep English word order: *Heute ich lerne* is wrong! The conjugated verb must **always** sit in position 2.\n\n1. **Ich** *lerne* heute Deutsch.\n2. **Heute** *lerne* ich Deutsch.\n3. **Morgen** *fahren* wir nach München.',
    exampleDe: 'Heute lerne ich Deutsch.',
    exampleEn: 'Today I am learning German.',
    exampleIt: 'Oggi studio tedesco.',
    question: 'Morgen ___ wir nach München.',
    options: ['fahren', 'wir fahren', 'nach'],
    answer: 0,
  },
  {
    id: 'de-negation',
    order: 5,
    level: 'A1',
    prereq: ['de-articles', 'de-v2'],
    category: 'Negation',
    titleEn: 'nicht vs. kein',
    titleIt: 'nicht e kein',
    bodyEn: 'Use kein to negate nouns without an article or with ein/eine (like "no / not a"). Use nicht to negate verbs, adjectives, or specific nouns with der/die/das.',
    bodyIt: 'Usa kein per negare nomi senza articolo o con ein/eine. Usa nicht per negare verbi, aggettivi o nomi specifici con der/die/das.',
    richIt: '| Quando usi | Negazione | Esempio |\n|---|---|---|\n| Nome senza articolo o con `ein/eine` | **kein / keine** | Ich habe **keinen** Kaffee. |\n| Verbi o aggettivi | **nicht** | Ich trinke **nicht**. |\n| Nomi definiti (`der/die/das`) | **nicht** | Das ist **nicht** mein Auto. |\n\n[!TIP] Trucco rapido: se in positivo diresti `ein / eine` o nessun articolo, nega quasi sempre con **`kein`** (non *nicht ein*).',
    richEn: '| When negating | Use | Example |\n|---|---|---|\n| Noun without article or with `ein/eine` | **kein / keine** | Ich habe **keinen** Kaffee. |\n| Verbs or adjectives | **nicht** | Ich trinke **nicht**. |\n| Definite nouns (`der/die/das`) | **nicht** | Das ist **nicht** mein Auto. |\n\n[!TIP] Quick rule: whenever the positive sentence has `ein / eine` or no article, negate with **`kein`** (never *nicht ein*).',
    exampleDe: 'Ich habe keinen Kaffee. / Ich trinke nicht.',
    exampleEn: 'I have no coffee. / I am not drinking.',
    exampleIt: 'Non ho caffè. / Non bevo.',
    question: 'Ich habe ___ Auto.',
    options: ['nicht', 'kein', 'nein'],
    answer: 1,
  },
]

const CHAPTER_IT = {
  Pronouns: 'Pronomi',
  Verbs: 'Verbi',
  'Nouns & Articles': 'Nomi e articoli',
  'Word Order': 'Ordine delle parole',
  Negation: 'Negazione',
}

export function buildGermanCourses(ui, allLocales, rules, germanRecords, fingerprint) {
  const courseMeta = {
    code: 'de',
    native: 'Deutsch',
    it: 'Tedesco',
    en: 'German',
    introIt: 'Grammatica tedesca',
    introEn: 'German grammar',
    readyLevels: ['a1'],
    downloadsHref: '../../downloads/de/index.html',
  }
  const courses = {}
  for (const { code: level } of LEVELS) {
    const isA1 = level === 'A1'
    const levelLessons = isA1 ? LESSONS : []
    const path = levelLessons.map((l) => ({
      chapter: CHAPTER_IT[l.category] || l.category,
      slug: l.id,
    }))
    const chapterNames = isA1 ? [...new Set(levelLessons.map((l) => l.category))] : []
    const curriculum = levelLessons.map((l) => ({
      level: 'A1',
      chapter: CHAPTER_IT[l.category] || l.category,
      slug: l.id,
      objective: l.titleIt,
      example: l.exampleDe,
      prerequisites: l.prereq.join(' '),
      evidence: '',
    }))
    const it = {}
    const en = {}
    const exam = {}
    for (const l of levelLessons) {
      it[l.id] = {
        title: l.titleIt,
        corpo: `${l.bodyIt}\n\n> ${l.exampleDe}\n\n${l.exampleIt}${l.richIt ? '\n\n' + l.richIt : ''}`,
        prerequisites: l.prereq,
        questions: [
          {
            id: `${l.id}-quiz`,
            type: 'mcq',
            prompt: l.question,
            options: l.options,
            answer: l.answer,
            explanation: l.bodyIt,
            family: l.id,
          },
        ],
      }
      en[l.id] = {
        title: l.titleEn,
        corpo: `${l.bodyEn}\n\n> ${l.exampleDe}\n\n${l.exampleEn}${l.richEn ? '\n\n' + l.richEn : ''}`,
        prerequisites: l.prereq,
        questions: [
          {
            id: `${l.id}-quiz`,
            type: 'mcq',
            prompt: l.question,
            options: l.options,
            answer: l.answer,
            explanation: l.bodyEn,
            family: l.id,
          },
        ],
      }
      exam[l.id] = [[l.question, l.options[l.answer], l.options.find((_, i) => i !== l.answer)]]
    }
    const revisions = Object.fromEntries(
      germanRecords.filter((r) => r.level === level).map((r) => [r.id, r.revision]),
    )
    const course = {
      course: 'de',
      courseMeta,
      level,
      ui,
      allLocales,
      rules,
      curriculum,
      path,
      chapterNames,
      it,
      en,
      exam,
      examNotes: {},
      scenarios: {},
      revisions,
    }
    course.quizRevision = fingerprint([course.exam, course.en, course.it])
    courses[level] = course
  }
  return courses
}
