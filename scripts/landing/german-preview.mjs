// German (Deutsch) A1–C2 CEFR course data consumed by the unified studio build and open-dataset exporter.
import { getCourseMeta } from '../ui/courses.mjs'

export const LEVELS = [
  { code: 'A1', titleEn: 'Foundations · Introductions', titleIt: 'Basi · Presentarsi', prereq: [], ready: true, planned: 10 },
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
    richIt: '| Pronome | Traduzione | Registro / uso |\n|---|---|---|\n| **ich** | io | 1ª singolare |\n| **du** | tu | informale singolare |\n| **er / sie / es** | lui / lei / esso | segue il genere grammaticale |\n| **wir** | noi | 1ª plurale |\n| **ihr** | voi | informale plurale |\n| **sie / Sie** | essi / Lei | plurale / formale (maiuscolo) |\n\n- Usa **`du`** con amici e famiglia, **`ihr`** con più persone a cui dai del tu.\n- Usa **`Sie`** in contesti formali (singolare e plurale).\n\n[!TIP] Il pronome formale **Sie** (*Lei*) si scrive **sempre** con la S maiuscola, anche in mezzo alla frase.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Pronomi personali e registro formale/informale a livello A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Ambito lessicale di riferimento A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Presentarsi con ich, du, ihr e Sie',
    richEn: '| Pronoun | Meaning | Register / use |\n|---|---|---|\n| **ich** | I | 1st singular |\n| **du** | you | informal singular |\n| **er / sie / es** | he / she / it | matches grammatical gender |\n| **wir** | we | 1st plural |\n| **ihr** | you all | informal plural |\n| **sie / Sie** | they / you | plural / formal (capitalized) |\n\n- Use **`du`** with friends and family, **`ihr`** when addressing several people informally.\n- Use **`Sie`** in formal situations (both singular and plural).\n\n[!TIP] The formal pronoun **Sie** (*you*) is **always** capitalized, even in the middle of a sentence.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Personal pronouns and formal/informal address at A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — A1 vocabulary scope reference\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Introductions with ich, du, ihr, and Sie',
    exampleDe: 'Hallo, ich heiße Lukas. Woher kommst du?',
    exampleEn: 'Hello, my name is Lukas. Where do you come from?',
    exampleIt: 'Ciao, mi chiamo Lukas. Da dove vieni?',
    question: '___ wohne in Berlin.',
    options: ['Ich', 'Du', 'Wir'],
    answer: 0,
    examItems: [
      {
        prompt: '___ sprecht sehr gut Deutsch.',
        options: ['Ihr', 'Er', 'Ich'],
        answer: 0,
      },
      {
        prompt: 'Kommen ___ aus Italien, Frau Weber?',
        options: ['Sie', 'er', 'ihr'],
        answer: 0,
      },
    ],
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
    richIt: '| Pronome | `sein` | Traduzione |\n|---|---|---|\n| ich | **bin** | sono |\n| du | **bist** | sei |\n| er / sie / es | **ist** | è |\n| wir | **sind** | siamo |\n| ihr | **seid** | siete |\n| sie / Sie | **sind** | sono / è (Lei) |\n\n- Memorizza per prime le forme ad alta frequenza: `ich bin`, `du bist`, `er/sie/es ist`.\n- `wir`, `sie` e `Sie` condividono la stessa forma **`sind`**.\n\n[!TIP] Controlla la maiuscola e il contesto: **`sie ist`** significa *lei è*, **`sie sind`** significa *loro sono*, **`Sie sind`** significa *Lei è / Loro sono*.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Uso di sein nelle presentazioni e descrizioni semplici A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Forme ad alta frequenza per livello A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Coniugazione di sein al presente',
    richEn: '| Pronoun | `sein` | Meaning |\n|---|---|---|\n| ich | **bin** | I am |\n| du | **bist** | you are |\n| er / sie / es | **ist** | he / she / it is |\n| wir | **sind** | we are |\n| ihr | **seid** | you are (pl.) |\n| sie / Sie | **sind** | they / you (formal) are |\n\n- Master the high-frequency singular forms first: `ich bin`, `du bist`, `er/sie/es ist`.\n- `wir`, `sie`, and `Sie` all share the form **`sind`**.\n\n[!TIP] Check capitalization and verb endings: **`sie ist`** means *she is*, **`sie sind`** means *they are*, and **`Sie sind`** means *you (formal) are*.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Using sein in A1 introductions and simple descriptions\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — High-frequency A1 core forms\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Present-tense conjugation of sein',
    exampleDe: 'Wir sind heute im Büro.',
    exampleEn: 'We are in the office today.',
    exampleIt: 'Oggi siamo in ufficio.',
    question: 'Maria ___ Ärztin.',
    options: ['bin', 'ist', 'seid'],
    answer: 1,
    examItems: [
      {
        prompt: 'Paul und Anna ___ meine Freunde.',
        options: ['sind', 'ist', 'seid'],
        answer: 0,
      },
      {
        prompt: 'Du ___ sehr pünktlich.',
        options: ['bist', 'bin', 'sind'],
        answer: 0,
      },
    ],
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
    richIt: '| Genere | Articolo | Esempio | Suffissi tipici |\n|---|---|---|---|\n| Maschile | **der** | der Tisch (il tavolo) | `-er`, `-ig`, `-ling` |\n| Femminile | **die** | die Lampe (la lampada) | `-ung`, `-heit`, `-keit`, `-schaft` |\n| Neutro | **das** | das Buch (il libro) | `-chen`, `-lein`, `-ment` |\n| Plurale | **die** | die Bücher (i libri) | tutti i generi usano `die` |\n\n### Formazioni comuni del plurale\n\n| Tipo | Singolare | Plurale |\n|---|---|---|\n| `-e` (spesso Umlaut) | der Stuhl | **die Stühle** |\n| `-er` (spesso Umlaut) | das Kind / das Buch | **die Kinder** / **die Bücher** |\n| `-n` / `-en` | die Lampe / die Zeitung | **die Lampen** / **die Zeitungen** |\n| `-s` (prestiti) | das Auto | **die Autos** |\n\n- Tutti i sostantivi tedeschi iniziano sempre con la **lettera maiuscola**.\n- Al nominativo plurale il genere non conta più: l’articolo determinativo è sempre **`die`**.\n\n[!TIP] Memorizza ogni nuovo sostantivo sempre insieme al suo articolo e al plurale (`der Tisch, die Tische`, non solo `Tisch`).\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Genere grammaticale e articoli determinativi a livello A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Apprendimento dei sostantivi con articolo e plurale\n- [Deutsche Welle — Deutschtrainer](https://learngerman.dw.com/en/deutschtrainer/c-56705009) — Pratica di der, die, das e plurali comuni',
    richEn: '| Gender | Article | Example | Typical endings |\n|---|---|---|---|\n| Masculine | **der** | der Tisch (the table) | `-er`, `-ig`, `-ling` |\n| Feminine | **die** | die Lampe (the lamp) | `-ung`, `-heit`, `-keit`, `-schaft` |\n| Neuter | **das** | das Buch (the book) | `-chen`, `-lein`, `-ment` |\n| Plural | **die** | die Bücher (the books) | all genders take `die` |\n\n### Common plural patterns\n\n| Pattern | Singular | Plural |\n|---|---|---|\n| `-e` (often Umlaut) | der Stuhl | **die Stühle** |\n| `-er` (often Umlaut) | das Kind / das Buch | **die Kinder** / **die Bücher** |\n| `-n` / `-en` | die Lampe / die Zeitung | **die Lampen** / **die Zeitungen** |\n| `-s` (loanwords) | das Auto | **die Autos** |\n\n- Every German noun is **always capitalized**.\n- In the nominative plural, gender disappears: the definite article is always **`die`**.\n\n[!TIP] Always memorize each new noun with its article and plural (`der Tisch, die Tische`, not just `Tisch`).\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Grammatical gender and definite articles at A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Learning nouns with their article and plural form\n- [Deutsche Welle — Deutschtrainer](https://learngerman.dw.com/en/deutschtrainer/c-56705009) — Practice with der, die, das and common plurals',
    exampleDe: 'Der Tisch, die Lampe, das Buch.',
    exampleEn: 'The table, the lamp, the book.',
    exampleIt: 'Il tavolo, la lampada, il libro.',
    question: '___ Buch liegt auf dem Tisch.',
    options: ['Der', 'Die', 'Das'],
    answer: 2,
    practice: [
      {
        prompt: '___ Zeitung liegt auf dem Stuhl.',
        options: ['Der', 'Die', 'Das'],
        answer: 1,
        explanationIt: 'I sostantivi che terminano in -ung sono sempre femminili: die Zeitung (il giornale).',
        explanationEn: 'Nouns ending in -ung are always feminine: die Zeitung (the newspaper).',
      },
      {
        prompt: '___ Mädchen trinkt Wasser.',
        options: ['Der', 'Die', 'Das'],
        answer: 2,
        explanationIt: 'I diminutivi in -chen (e -lein) sono sempre neutri: das Mädchen (la ragazza).',
        explanationEn: 'Diminutives ending in -chen (and -lein) are always neuter: das Mädchen (the girl).',
      },
      {
        prompt: '___ Stühle sind neu.',
        options: ['Der', 'Die', 'Das'],
        answer: 1,
        explanationIt: 'Anche se il singolare è der Stuhl (maschile), al nominativo plurale si usa sempre die: die Stühle.',
        explanationEn: 'Even though the singular is der Stuhl (masculine), the nominative plural always takes die: die Stühle.',
      },
    ],
    examItems: [
      {
        prompt: '___ Apfel schmeckt süß.',
        options: ['Der', 'Die', 'Das'],
        answer: 0,
      },
      {
        prompt: '___ Kinder spielen im Garten.',
        options: ['Die', 'Der', 'Das'],
        answer: 0,
      },
    ],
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
    richIt: '[!WARNING] Non tradurre letteralmente dall’italiano o dall’inglese: *Heute ich lerne* è scorretto! Il verbo coniugato resta **sempre** al 2° posto nelle frasi affermative.\n\n| Tipo di frase | Posizione 1 | Posizione 2 (verbo) | Resto della frase |\n|---|---|---|---|\n| Affermativa (soggetto prima) | **Ich** | *lerne* | heute Deutsch. |\n| Affermativa (tempo prima) | **Heute** | *lerne* | ich Deutsch. |\n| Domanda W- | **Wo** | *wohnst* | du? |\n| Domanda sì/no (V1) | *—* | **Lernst** | du heute Deutsch? |\n\n1. **Ich** *lerne* heute Deutsch.\n2. **Heute** *lerne* ich Deutsch.\n3. **Morgen** *fahren* wir nach München.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Struttura della frase principale e domande di base A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Posizione del verbo (V2), W-Fragen e domande sì/no\n- [Goethe-Institut — Mein Weg nach Deutschland](https://www.goethe.de/prj/mwd/en/index.html) — Esempi di comunicazione quotidiana A1',
    richEn: '[!WARNING] Do not keep English word order: *Heute ich lerne* is wrong! The conjugated verb must **always** sit in position 2 in statements.\n\n| Sentence type | Position 1 | Position 2 (verb) | Rest of clause |\n|---|---|---|---|\n| Statement (subject first) | **Ich** | *lerne* | heute Deutsch. |\n| Statement (time first) | **Heute** | *lerne* | ich Deutsch. |\n| W-question | **Wo** | *wohnst* | du? |\n| Yes/no question (V1) | *—* | **Lernst** | du heute Deutsch? |\n\n1. **Ich** *lerne* heute Deutsch.\n2. **Heute** *lerne* ich Deutsch.\n3. **Morgen** *fahren* wir nach München.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Basic main-clause structure and questions at A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — V2 word order, W-questions, and yes/no questions\n- [Goethe-Institut — Mein Weg nach Deutschland](https://www.goethe.de/prj/mwd/en/index.html) — Everyday A1 communication examples',
    exampleDe: 'Heute lerne ich Deutsch.',
    exampleEn: 'Today I am learning German.',
    exampleIt: 'Oggi studio tedesco.',
    question: 'Morgen ___ wir nach München.',
    options: ['fahren', 'wir fahren', 'nach'],
    answer: 0,
    practice: [
      {
        prompt: 'Am Montag ___ ich ins Kino.',
        options: ['ich gehe', 'gehe', 'ins Kino'],
        answer: 1,
        explanationIt: 'Il complemento di tempo «Am Montag» occupa la posizione 1, quindi il verbo coniugato «gehe» va subito in posizione 2 prima del soggetto.',
        explanationEn: 'The time phrase «Am Montag» fills position 1, so the conjugated verb «gehe» must sit in position 2 before the subject.',
      },
      {
        prompt: '___ du heute Abend Zeit?',
        options: ['Du hast', 'Hast', 'Zeit'],
        answer: 1,
        explanationIt: 'Nelle domande chiuse (sì/no) il verbo coniugato si sposta in prima posizione (V1): Hast du ...?',
        explanationEn: 'In yes/no questions the conjugated verb moves to position 1 (V1): Hast du ...?',
      },
      {
        prompt: 'Wo ___ dein Bruder jetzt?',
        options: ['wohnt', 'er wohnt', 'dein Bruder wohnt'],
        answer: 0,
        explanationIt: 'Nelle domande con parola interrogativa (W-Fragen), la parola «Wo» è al 1° posto e il verbo coniugato «wohnt» resta al 2° posto.',
        explanationEn: 'In W-questions, the question word «Wo» takes position 1 and the conjugated verb «wohnt» stays in position 2.',
      },
    ],
    examItems: [
      {
        prompt: 'Abends ___ Lena gern Musik.',
        options: ['hört', 'sie hört', 'gern'],
        answer: 0,
      },
      {
        prompt: 'Wann ___ der Zug ab?',
        options: ['fährt', 'der Zug fährt', 'ab'],
        answer: 0,
      },
    ],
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
    richIt: '| Quando usi | Negazione | Esempio |\n|---|---|---|\n| Nome senza articolo o con `ein/eine` | **kein / keine** | Ich habe **keinen** Kaffee. |\n| Verbi o aggettivi | **nicht** | Ich trinke **nicht**. |\n| Nomi definiti (`der/die/das`) | **nicht** | Das ist **nicht** mein Auto. |\n\n- Nega con **`kein/keine`** esattamente come faresti con `ein/eine`.\n- Metti **`nicht`** subito dopo il verbo coniugato o davanti all’aggettivo che neghi.\n\n[!TIP] Trucco rapido: se in positivo diresti `ein / eine` o nessun articolo, nega quasi sempre con **`kein`** (non *nicht ein*).\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Negazione di frasi semplici e sostantivi a livello A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Uso contrastivo di nicht e kein\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Negazione nel lessico quotidiano A1',
    richEn: '| When negating | Use | Example |\n|---|---|---|\n| Noun without article or with `ein/eine` | **kein / keine** | Ich habe **keinen** Kaffee. |\n| Verbs or adjectives | **nicht** | Ich trinke **nicht**. |\n| Definite nouns (`der/die/das`) | **nicht** | Das ist **nicht** mein Auto. |\n\n- Inflect **`kein/keine`** just like the indefinite article `ein/eine`.\n- Place **`nicht`** directly before the adjective you negate, or after a conjugated verb.\n\n[!TIP] Quick rule: whenever the positive sentence has `ein / eine` or no article, negate with **`kein`** (never *nicht ein*).\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Negating simple statements and nouns at A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Contrastive use of nicht and kein\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Negation in everyday A1 vocabulary',
    exampleDe: 'Ich habe keinen Kaffee. / Ich trinke nicht.',
    exampleEn: 'I have no coffee. / I am not drinking.',
    exampleIt: 'Non ho caffè. / Non bevo.',
    question: 'Ich habe ___ Auto.',
    options: ['nicht', 'kein', 'nein'],
    answer: 1,
    examItems: [
      {
        prompt: 'Wir haben ___ Zeit heute.',
        options: ['keine', 'nicht', 'nein'],
        answer: 0,
      },
      {
        prompt: 'Das Wetter ist heute ___ schön.',
        options: ['nicht', 'kein', 'keine'],
        answer: 0,
      },
    ],
  },
  {
    id: 'de-haben',
    order: 6,
    level: 'A1',
    prereq: ['de-pronouns', 'de-articles'],
    category: 'Verbs',
    titleEn: 'haben (to have) in the present',
    titleIt: 'haben (avere) al presente',
    bodyEn: 'haben is irregular in du and er/sie/es (the b drops): ich habe, du hast, er/sie/es hat, wir haben, ihr habt, sie/Sie haben. With masculine nouns, haben triggers the accusative (einen).',
    bodyIt: 'haben è irregolare con du ed er/sie/es (cade la b): ich habe, du hast, er/sie/es hat, wir haben, ihr habt, sie/Sie haben. Con i nomi maschili regge l’accusativo (einen).',
    richIt: '| Pronome | `haben` | Traduzione |\n|---|---|---|\n| ich | **habe** | ho |\n| du | **hast** | hai |\n| er / sie / es | **hat** | ha |\n| wir | **haben** | abbiamo |\n| ihr | **habt** | avete |\n| sie / Sie | **haben** | hanno / ha (Lei) |\n\n- Fai attenzione alla radice senza **b** solo in **`du hast`** e **`er/sie/es hat`**.\n- Anteprima accusativo: dopo `haben`, un nome maschile prende **`einen`** (`Ich habe einen Hund`).\n- Con nomi femminili (`eine Katze`) e neutri (`ein Buch`) l’articolo non cambia.\n\n[!TIP] Per descrivere possesso usa sempre **`haben`** + articolo indeterminativo: **`einen`** (maschile), **`eine`** (femminile), **`ein`** (neutro).\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Espressione del possesso in frasi semplici A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Coniugazione di haben e anteprima accusativo\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Verbi essenziali di livello A1',
    richEn: '| Pronoun | `haben` | Meaning |\n|---|---|---|\n| ich | **habe** | I have |\n| du | **hast** | you have |\n| er / sie / es | **hat** | he / she / it has |\n| wir | **haben** | we have |\n| ihr | **habt** | you have (pl.) |\n| sie / Sie | **haben** | they / you (formal) have |\n\n- Notice the **b** drops only in **`du hast`** and **`er/sie/es hat`**.\n- Accusative preview: after `haben`, a masculine singular noun takes **`einen`** (`Ich habe einen Hund`).\n- Feminine (`eine Katze`) and neuter (`ein Buch`) stay unchanged.\n\n[!TIP] To state possession, pair **`haben`** with the indefinite article: **`einen`** (masculine), **`eine`** (feminine), **`ein`** (neuter).\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Expressing possession in simple A1 statements\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Conjugating haben and accusative preview\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Essential A1 verbs',
    exampleDe: 'Ich habe einen Hund und zwei Katzen.',
    exampleEn: 'I have a dog and two cats.',
    exampleIt: 'Ho un cane e due gatti.',
    question: 'Du ___ morgen frei.',
    options: ['hast', 'habe', 'habt'],
    answer: 0,
    practice: [
      {
        prompt: 'Wir ___ eine große Wohnung.',
        options: ['hat', 'haben', 'habt'],
        answer: 1,
        explanationIt: 'Con il pronome wir si usa la forma base all’infinito: wir haben.',
        explanationEn: 'With wir the verb matches the infinitive form: wir haben.',
      },
      {
        prompt: 'Er ___ heute keine Zeit.',
        options: ['hast', 'habe', 'hat'],
        answer: 2,
        explanationIt: 'Alla terza persona singolare (er/sie/es) cade la b: er hat.',
        explanationEn: 'In the third person singular (er/sie/es) the b drops: er hat.',
      },
    ],
    examItems: [
      {
        prompt: 'Ihr ___ einen schönen Garten.',
        options: ['habt', 'haben', 'hast'],
        answer: 0,
      },
      {
        prompt: 'Anna ___ einen Bruder in Hamburg.',
        options: ['hat', 'habe', 'haben'],
        answer: 0,
      },
    ],
  },
  {
    id: 'de-regular-verbs',
    order: 7,
    level: 'A1',
    prereq: ['de-pronouns', 'de-v2'],
    category: 'Verbs',
    titleEn: 'Regular present tense endings',
    titleIt: 'Verbi regolari al presente',
    bodyEn: 'Most German verbs form the present tense by taking the stem (drop -en) and adding -e, -st, -t, -en, -t, -en. German uses one present tense for both simple and continuous actions.',
    bodyIt: 'La maggior parte dei verbi tedeschi forma il presente togliendo -en all’infinito e aggiungendo -e, -st, -t, -en, -t, -en. Un solo presente copre sia l’azione abituale sia quella in corso.',
    richIt: '| Pronome | Desinenza | `lernen` (studiare) |\n|---|---|---|\n| ich | **-e** | lern**e** |\n| du | **-st** | lern**st** |\n| er / sie / es | **-t** | lern**t** |\n| wir | **-en** | lern**en** |\n| ihr | **-t** | lern**t** |\n| sie / Sie | **-en** | lern**en** |\n\n- Se la radice termina in **`-t`** o **`-d`** (es. *arbeiten*), aggiungi una **`-e-`** eufonica: `du arbeitest`, `er arbeitet`.\n- `wir` e `sie/Sie` coincidono sempre con l’infinito.\n\n[!TIP] Il tedesco non ha un tempo progressivo: **`Ich lerne Deutsch`** significa sia *Studio tedesco* sia *Sto studiando tedesco*.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Coniugazione al presente dei verbi quotidiani A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Desinenze regolari -e, -st, -t, -en\n- [Deutsche Welle — Beginners Directory](https://learngerman.dw.com/en/beginners/s-62078399) — Moduli introduttivi sul presente indicativo',
    richEn: '| Pronoun | Ending | `lernen` (to learn) |\n|---|---|---|\n| ich | **-e** | lern**e** |\n| du | **-st** | lern**st** |\n| er / sie / es | **-t** | lern**t** |\n| wir | **-en** | lern**en** |\n| ihr | **-t** | lern**t** |\n| sie / Sie | **-en** | lern**en** |\n\n- When the stem ends in **`-t`** or **`-d`** (e.g. *arbeiten*), insert an extra **`-e-`**: `du arbeitest`, `er arbeitet`.\n- `wir` and `sie/Sie` always match the infinitive.\n\n[!TIP] German has no continuous tense: **`Ich lerne Deutsch`** means both *I learn German* and *I am learning German*.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Present-tense conjugation of everyday A1 verbs\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Regular endings -e, -st, -t, -en\n- [Deutsche Welle — Beginners Directory](https://learngerman.dw.com/en/beginners/s-62078399) — Introductory present-tense modules',
    exampleDe: 'Wir wohnen in Köln und arbeiten im Zentrum.',
    exampleEn: 'We live in Cologne and work in the center.',
    exampleIt: 'Abitiamo a Colonia e lavoriamo in centro.',
    question: 'Peter ___ jeden Tag Gitarre.',
    options: ['spiele', 'spielst', 'spielt'],
    answer: 2,
    practice: [
      {
        prompt: 'Ich ___ gern Kaffee.',
        options: ['trinke', 'trinkst', 'trinkt'],
        answer: 0,
        explanationIt: 'Con ich la desinenza regolare del presente è -e: ich trinke.',
        explanationEn: 'With ich the regular present tense ending is -e: ich trinke.',
      },
      {
        prompt: 'Du ___ sehr schnell.',
        options: ['lerne', 'lernst', 'lernt'],
        answer: 1,
        explanationIt: 'Con du la desinenza regolare del presente è -st: du lernst.',
        explanationEn: 'With du the regular present tense ending is -st: du lernst.',
      },
    ],
    examItems: [
      {
        prompt: 'Sabine ___ seit zwei Jahren Spanisch.',
        options: ['lernt', 'lernst', 'lerne'],
        answer: 0,
      },
      {
        prompt: 'Die Eltern ___ abends oft zusammen.',
        options: ['kochen', 'kocht', 'kochst'],
        answer: 0,
      },
    ],
  },
  {
    id: 'de-accusative',
    order: 8,
    level: 'A1',
    prereq: ['de-articles', 'de-haben'],
    category: 'Cases',
    titleEn: 'Nominative vs. accusative (der → den)',
    titleIt: 'Nominativo e accusativo (der → den)',
    bodyEn: 'The direct object takes the accusative case. At A1, only masculine singular articles change: der becomes den, ein becomes einen, and kein becomes keinen. Feminine, neuter, and plural stay identical.',
    bodyIt: 'Il complemento oggetto usa il caso accusativo. Ad A1 cambia solo il maschile singolare: der diventa den, ein diventa einen, kein diventa keinen. Femminile, neutro e plurale restano invariati.',
    richIt: '| Genere | Nominativo (soggetto) | Accusativo (oggetto) | Esempio |\n|---|---|---|---|\n| Maschile | der / ein / kein | **den / einen / keinen** | Ich kaufe **den** Tisch. |\n| Femminile | die / eine / keine | die / eine / keine | Ich kaufe die Lampe. |\n| Neutro | das / ein / kein | das / ein / kein | Ich kaufe das Buch. |\n| Plurale | die / — / keine | die / — / keine | Ich kaufe die Stühle. |\n\n- Verbi A1 frequenti con l’accusativo: **`haben`**, **`sehen`**, **`kaufen`**, **`suchen`**, **`brauchen`**, **`lesen`**.\n- Chiedi sempre *Wen oder was?* (chi o che cosa?) per riconoscere il complemento oggetto.\n\n[!WARNING] Il verbo **`sein`** non regge **mai** l’accusativo: si dice **`Das ist ein Tisch`** (nominativo), mai *Das ist einen Tisch*.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Distinzione tra soggetto e complemento oggetto a livello A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Cambio der → den e ein → einen all’accusativo\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Verbi ad alta frequenza con oggetto diretto A1',
    richEn: '| Gender | Nominative (subject) | Accusative (object) | Example |\n|---|---|---|---|\n| Masculine | der / ein / kein | **den / einen / keinen** | Ich kaufe **den** Tisch. |\n| Feminine | die / eine / keine | die / eine / keine | Ich kaufe die Lampe. |\n| Neuter | das / ein / kein | das / ein / kein | Ich kaufe das Buch. |\n| Plural | die / — / keine | die / — / keine | Ich kaufe die Stühle. |\n\n- High-frequency A1 verbs taking accusative: **`haben`**, **`sehen`**, **`kaufen`**, **`suchen`**, **`brauchen`**, **`lesen`**.\n- Ask *Wen oder was?* (whom or what?) to spot the direct object.\n\n[!WARNING] The verb **`sein`** **never** takes the accusative: say **`Das ist ein Tisch`** (nominative), never *Das ist einen Tisch*.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Distinguishing subject and direct object at A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Masculine accusative shift der → den and ein → einen\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — High-frequency A1 verbs taking direct objects',
    exampleDe: 'Ich sehe den Lehrer, aber der Stuhl ist leer.',
    exampleEn: 'I see the teacher, but the chair is empty.',
    exampleIt: 'Vedo l’insegnante, ma la sedia è vuota.',
    question: 'Ich kaufe ___ Tisch für die Küche.',
    options: ['der', 'den', 'das'],
    answer: 1,
    practice: [
      {
        prompt: 'Max sucht ___ Schlüssel.',
        options: ['der', 'den', 'das'],
        answer: 1,
        explanationIt: 'der Schlüssel è maschile e qui è complemento oggetto di suchen, quindi all’accusativo diventa den Schlüssel.',
        explanationEn: 'der Schlüssel is masculine and serves as the direct object of suchen, so it changes to den Schlüssel.',
      },
      {
        prompt: 'Wir brauchen ___ neuen Stuhl.',
        options: ['ein', 'einen', 'eine'],
        answer: 1,
        explanationIt: 'Dopo brauchen il nome maschile der Stuhl va all’accusativo: einen neuen Stuhl.',
        explanationEn: 'After brauchen, masculine der Stuhl takes the accusative: einen neuen Stuhl.',
      },
    ],
    examItems: [
      {
        prompt: 'Tomas liest ___ Roman auf dem Sofa.',
        options: ['den', 'der', 'das'],
        answer: 0,
      },
      {
        prompt: 'Sie kauft ___ Mantel im Kaufhaus.',
        options: ['den', 'der', 'die'],
        answer: 0,
      },
    ],
  },
  {
    id: 'de-numbers',
    order: 9,
    level: 'A1',
    prereq: ['de-sein'],
    category: 'Numbers & Time',
    titleEn: 'Numbers 0–20 and tens',
    titleIt: 'Numeri 0–20 e decine',
    bodyEn: 'Learn 0–12 first, then 13–19 add -zehn (note sechzehn and siebzehn). Tens usually add -zig (dreißig uses -ßig). Compound numbers read ones before tens: 21 is einundzwanzig.',
    bodyIt: 'Impara prima i numeri 0–12; poi 13–19 aggiungono -zehn (attenzione a sechzehn e siebzehn). Le decine usano -zig (dreißig ha -ßig). Nei composti si leggono prima le unità: 21 è einundzwanzig.',
    richIt: '| Fascia | Numeri chiave |\n|---|---|---|\n| 0–6 | `null`, `eins`, `zwei`, `drei`, `vier`, `fünf`, `sechs` |\n| 7–12 | `sieben`, `acht`, `neun`, `zehn`, `elf`, `zwölf` |\n| 13–19 | `dreizehn`, `vierzehn`, `fünfzehn`, **`sechzehn`**, **`siebzehn`**, `achtzehn`, `neunzehn` |\n| Decine 20–60 | `zwanzig`, **`dreißig`**, `vierzig`, `fünfzig`, **`sechzig`** |\n| Decine 70–100 | **`siebzig`**, `achtzig`, `neunzig`, `hundert` |\n\n- **`sechs`** perde la *s* in **`sechzehn`** e **`sechzig`**.\n- **`sieben`** perde *-en* in **`siebzehn`** e **`siebzig`**.\n- **`dreißig`** è l’unica decina scritta con **`ß`** al posto di `z`.\n\n[!TIP] Dal 21 al 99 il tedesco legge **prima l’unità, poi `und`, poi la decina**: `21` = **einundzwanzig** (letteralmente *uno e venti*), sempre tutto attaccato.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Numeri, quantità e prezzi essenziali a livello A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Numeri cardinali da 0 a 100 nel sillabo A1\n- [Deutsche Welle — Deutschtrainer](https://learngerman.dw.com/en/deutschtrainer/c-56705009) — Pratica sui numeri e sulle eccezioni ortografiche',
    richEn: '| Range | Key numbers |\n|---|---|---|\n| 0–6 | `null`, `eins`, `zwei`, `drei`, `vier`, `fünf`, `sechs` |\n| 7–12 | `sieben`, `acht`, `neun`, `zehn`, `elf`, `zwölf` |\n| 13–19 | `dreizehn`, `vierzehn`, `fünfzehn`, **`sechzehn`**, **`siebzehn`**, `achtzehn`, `neunzehn` |\n| Tens 20–60 | `zwanzig`, **`dreißig`**, `vierzig`, `fünfzig`, **`sechzig`** |\n| Tens 70–100 | **`siebzig`**, `achtzig`, `neunzig`, `hundert` |\n\n- **`sechs`** drops its final *s* in **`sechzehn`** and **`sechzig`**.\n- **`sieben`** drops *-en* in **`siebzehn`** and **`siebzig`**.\n- **`dreißig`** is the only ten spelled with **`ß`** instead of `z`.\n\n[!TIP] From 21 to 99, German reads **ones first, then `und`, then tens**: `21` = **einundzwanzig** (literally *one-and-twenty*), written as one word.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Essential numbers, quantities, and prices at A1\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Cardinal numbers 0–100 in the A1 syllabus\n- [Deutsche Welle — Deutschtrainer](https://learngerman.dw.com/en/deutschtrainer/c-56705009) — Practice with numbers and spelling exceptions',
    exampleDe: 'Mein Kurs hat siebzehn Teilnehmer und kostet dreißig Euro pro Monat.',
    exampleEn: 'My course has seventeen participants and costs thirty euros per month.',
    exampleIt: 'Il mio corso ha diciassette partecipanti e costa trenta euro al mese.',
    question: 'Wie schreibt man 12 auf Deutsch? — ___',
    options: ['zwei', 'zwölf', 'zwanzig'],
    answer: 1,
    practice: [
      {
        prompt: '7 + 9 = ___',
        options: ['sechzehn', 'sechszehn', 'sechzig'],
        answer: 0,
        explanationIt: '7 + 9 fa 16. In tedesco sechs perde la s finale: sechzehn.',
        explanationEn: '7 + 9 equals 16. German drops the final s of sechs: sechzehn.',
      },
      {
        prompt: '21 auf Deutsch ist ___.',
        options: ['zwanzigundeins', 'einundzwanzig', 'einsundzwanzig'],
        answer: 1,
        explanationIt: 'Si legge prima l’unità senza la s finale di eins, poi und, poi la decina: einundzwanzig.',
        explanationEn: 'Read the ones digit first (dropping the s of eins), then und, then the ten: einundzwanzig.',
      },
    ],
    examItems: [
      {
        prompt: '10 + 10 + 10 = ___',
        options: ['dreißig', 'dreizig', 'dreizehn'],
        answer: 0,
      },
      {
        prompt: 'Die Zahl 17 schreibt man ___.',
        options: ['siebzehn', 'siebenzehn', 'siebzig'],
        answer: 0,
      },
    ],
  },
  {
    id: 'de-time',
    order: 10,
    level: 'A1',
    prereq: ['de-numbers', 'de-v2'],
    category: 'Numbers & Time',
    titleEn: 'Telling time (Uhr, halb, Viertel)',
    titleIt: 'Dire l’ora (Uhr, halb, Viertel)',
    bodyEn: 'Ask "Wie spät ist es?" and answer with "Es ist ... Uhr." In everyday speech, use Viertel nach, Viertel vor, and halb BEFORE the next hour (halb neun = 8:30). Use um for scheduled times.',
    bodyIt: 'Chiedi «Wie spät ist es?» e rispondi con «Es ist ... Uhr». Nel parlato quotidiano usa Viertel nach, Viertel vor e halb riferiti all’ora SUCCESSIVA (halb neun = 8:30). Usa um per gli orari.',
    richIt: '| Orario | Ufficiale (24h) | Quotidiano (12h) |\n|---|---|---|\n| 08:00 | Es ist acht Uhr. | Es ist acht (Uhr). |\n| 08:15 | Es ist acht Uhr fünfzehn. | Es ist **Viertel nach acht**. |\n| 08:30 | Es ist acht Uhr dreißig. | Es ist **halb neun**. |\n| 08:45 | Es ist acht Uhr fünfundvierzig. | Es ist **Viertel vor neun**. |\n| 14:00 | Es ist vierzehn Uhr. | Es ist zwei (Uhr nachmittags). |\n\n- **Ora attuale:** *Wie spät ist es?* — *Es ist fünf Uhr.*\n- **Appuntamento:** *Wann beginnt der Kurs?* — ***Um** neun Uhr.*\n\n[!WARNING] Trappola classica con **`halb`**: in tedesco si guarda sempre **l’ora successiva**! **`halb neun`** vuol dire **8:30** (*mezz’ora prima delle nove*), **non** 9:30.\n\n## Fonti\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Chiedere e dire l’ora e fissare appuntamenti A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Orario ufficiale (24h) e quotidiano (halb, Viertel nach/vor)\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Uso della preposizione um per orari precisi',
    richEn: '| Time | Official (24h) | Everyday (12h) |\n|---|---|---|\n| 08:00 | Es ist acht Uhr. | Es ist acht (Uhr). |\n| 08:15 | Es ist acht Uhr fünfzehn. | Es ist **Viertel nach acht**. |\n| 08:30 | Es ist acht Uhr dreißig. | Es ist **halb neun**. |\n| 08:45 | Es ist acht Uhr fünfundvierzig. | Es ist **Viertel vor neun**. |\n| 14:00 | Es ist vierzehn Uhr. | Es ist zwei (Uhr nachmittags). |\n\n- **Current time:** *Wie spät ist es?* — *Es ist fünf Uhr.*\n- **Scheduled time:** *Wann beginnt der Kurs?* — ***Um** neun Uhr.*\n\n[!WARNING] Classic **`halb`** trap: German counts **toward the next hour**! **`halb neun`** means **8:30** (*half to nine*), **not** 9:30.\n\n## Sources\n\n- [Council of Europe — CEFR Companion Volume (A1)](https://www.coe.int/en/web/common-european-framework-reference-languages) — Asking and telling the time and scheduling at A1\n- [Deutsche Welle — Nicos Weg (A1)](https://learngerman.dw.com/en/nicos-weg/c-36519789) — Official (24h) vs everyday time expressions (halb, Viertel nach/vor)\n- [Goethe-Institut — Start Deutsch 1 / A1 Wortliste](https://www.goethe.de/en/spr/kup/prf/prf/sd1/inf.html) — Using the preposition um for exact times',
    exampleDe: 'Es ist halb neun. Der Unterricht beginnt um neun Uhr.',
    exampleEn: 'It is half past eight. Class starts at nine o’clock.',
    exampleIt: 'Sono le otto e mezza. La lezione inizia alle nove.',
    question: 'Es ist 8:30. Wie sagt man das im Alltag? — Es ist ___.',
    options: ['halb acht', 'halb neun', 'Viertel nach acht'],
    answer: 1,
    practice: [
      {
        prompt: 'Es ist 9:15. — Es ist ___.',
        options: ['Viertel vor neun', 'Viertel nach neun', 'halb neun'],
        answer: 1,
        explanationIt: 'nach significa «dopo»: quindici minuti dopo le nove si dice Viertel nach neun.',
        explanationEn: 'nach means "past/after": fifteen minutes past nine is Viertel nach neun.',
      },
      {
        prompt: 'Der Film beginnt ___ 20 Uhr.',
        options: ['am', 'im', 'um'],
        answer: 2,
        explanationIt: 'Per indicare un orario preciso si usa sempre la preposizione um: um 20 Uhr.',
        explanationEn: 'For exact clock times, German always uses the preposition um: um 20 Uhr.',
      },
    ],
    examItems: [
      {
        prompt: 'Es ist 10:45. — Es ist ___.',
        options: ['Viertel vor elf', 'Viertel nach elf', 'halb elf'],
        answer: 0,
      },
      {
        prompt: 'Es ist 7:30. — Es ist ___.',
        options: ['halb acht', 'halb sieben', 'Viertel vor acht'],
        answer: 0,
      },
    ],
  },
]

const CHAPTER_IT = {
  Pronouns: 'Pronomi',
  Verbs: 'Verbi',
  'Nouns & Articles': 'Nomi e articoli',
  'Word Order': 'Ordine delle parole',
  Negation: 'Negazione',
  Cases: 'Casi',
  'Numbers & Time': 'Numeri e ora',
}

export function buildGermanCourses(ui, allLocales, rules, germanRecords, fingerprint) {
  const courseMeta = getCourseMeta('de')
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
      const practice = l.practice || []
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
          ...practice.map((item, idx) => ({
            id: `${l.id}-p${idx + 1}`,
            type: 'mcq',
            prompt: item.prompt,
            options: item.options,
            answer: item.answer,
            explanation: item.explanationIt || l.bodyIt,
            family: l.id,
          })),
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
          ...practice.map((item, idx) => ({
            id: `${l.id}-p${idx + 1}`,
            type: 'mcq',
            prompt: item.prompt,
            options: item.options,
            answer: item.answer,
            explanation: item.explanationEn || l.bodyEn,
            family: l.id,
          })),
        ],
      }
      const examSource = l.examItems?.length
        ? l.examItems
        : [{ prompt: l.question, options: l.options, answer: l.answer }]
      exam[l.id] = examSource.map((item) => [
        item.prompt,
        item.options[item.answer],
        ...item.options.filter((_, i) => i !== item.answer),
      ])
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
