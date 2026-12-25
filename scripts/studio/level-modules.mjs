// Shared level hub modules. Static vocabulary and listening data live in sources/{en,de}/level-modules.json.
import { readFileSync } from 'node:fs'

/** @typedef {{ id: string, title: string, provider: string, url: string, type: string, category?: string, it: string, en: string, license: string }} ListeningItem */
/** @typedef {{ id: string, word: string, pos: string, it: string, en: string, example: string }} VocabItem */
/** @typedef {{ vocabulary: Record<string, VocabItem[]>, listening: Record<string, ListeningItem[]> }} LevelModulesData */

/** @type {(relPath: string) => LevelModulesData} */
const loadJson = (relPath) => JSON.parse(readFileSync(new URL(relPath, import.meta.url), 'utf8'))

const EN_DATA = loadJson('../../sources/en/level-modules.json')
const DE_DATA = loadJson('../../sources/de/level-modules.json')

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/** @type {Record<string, ListeningItem[]>} */
export const EN_LISTENING = EN_DATA.listening

export function getCourseVocabularyIndex(courseCode) {
  const data = courseCode === 'de' ? DE_DATA : EN_DATA
  const out = []
  for (const lvl of LEVELS) {
    for (const v of data.vocabulary[lvl] || []) {
      out.push({
        id: v.id,
        level: lvl,
        word: v.word,
        pos: v.pos,
        it: v.it,
        en: v.en,
        example: v.example,
      })
    }
  }
  return out
}

export function getLevelModules(courseCode, level) {
  const lvl = String(level || 'A1').toUpperCase()
  const isDe = courseCode === 'de'
  const data = isDe ? DE_DATA : EN_DATA
  const listening = data.listening[lvl] || []
  const hasListening = listening.length > 0
  const sourcesUrl = `https://github.com/vesta-learning/poliglotta/blob/main/sources/${isDe ? 'de' : 'en'}/SOURCES.md`
  return {
    vocabulary: data.vocabulary[lvl] || [],
    listening,
    attribution: {
      vocabIt: isDe
        ? 'Selezione ispirata a Goethe-Institut A1 Wortliste e FrequencyWords (OpenSubtitles, CC BY-SA 4.0). Definizioni ed esempi originali Poliglotta (CC BY 4.0).'
        : 'Selezione ispirata a NGSL 1.2 (Browne, Culligan & Phillips) e FrequencyWords (OpenSubtitles, CC BY-SA 4.0). Definizioni ed esempi originali Poliglotta (CC BY 4.0).',
      vocabEn: isDe
        ? 'Selected with reference to Goethe-Institut A1 Wortliste and FrequencyWords (OpenSubtitles, CC BY-SA 4.0). Original Poliglotta glosses and examples (CC BY 4.0).'
        : 'Selected with reference to NGSL 1.2 (Browne, Culligan & Phillips) and FrequencyWords (OpenSubtitles, CC BY-SA 4.0). Original Poliglotta glosses and examples (CC BY 4.0).',
      listeningIt: hasListening
        ? 'Raccolta curata di link esterni gratuiti verso risorse pubbliche (nessun testo o audio copiato su Poliglotta).'
        : 'Sezione in divenire: ospiterà una raccolta curata di risorse di ascolto esterne gratuite.',
      listeningEn: hasListening
        ? 'Curated directory of free external links to public educational resources (no text or audio copied onto Poliglotta).'
        : 'Work in progress: will host a curated directory of free external listening resources.',
      sourcesUrl,
    },
  }
}
