import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'

const compress = spawnSync('lame', ['--version']).status === 0
const available = spawnSync('espeak-ng', ['--version']).status === 0
if (!available) console.warn('Install espeak-ng to build local pronunciation clips. Browser speech remains available.')

function speakableText(raw) {
  return String(raw ?? '')
    .replace(/_{3,}/g, ', ')
    .replace(/…+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildClips(data) {
  const language = data.course || 'en'
  if (!available || !['en', 'de'].includes(language)) return {}

  const texts = new Set()
  const addText = (val) => {
    const clean = String(val ?? '').trim()
    if (clean) texts.add(clean)
  }

  // Vocabulary words & examples
  for (const v of data.levelModules?.vocabulary || []) {
    addText(v.word)
    addText(v.example)
  }
  // Lesson example quotes (both languages; examples are in the target language)
  for (const lang of ['it', 'en']) {
    for (const lesson of Object.values(data[lang] || {})) {
      const body = lesson?.corpo || ''
      for (const block of body.split(/\n\n+/)) {
        if (/^> (?!\[!)/.test(block)) addText(block.replace(/^> ?/gm, '').trim())
      }
    }
  }
  // Scenario prompts (matches createAudioButton(prompt.replace(/___/g, '…')))
  for (const scenario of Object.values(data.scenarios || {})) {
    if (scenario?.prompt) addText(String(scenario.prompt).replace(/___/g, '…'))
  }
  // Application prompts
  for (const app of Object.values(data.applications || {})) {
    if (app?.prompt) addText(String(app.prompt).replace(/___/g, '…'))
  }

  mkdirSync('dist/audio', { recursive: true })
  const clips = {}
  const voice = language === 'en' ? 'en-gb' : 'de'
  for (const text of texts) {
    const spoken = speakableText(text)
    if (!spoken) continue
    const id = createHash('sha256').update(language + '-155-' + text).digest('hex').slice(0, 24)
    const file = 'dist/audio/' + id + (compress ? '.mp3' : '.wav')
    if (!existsSync(file)) {
      const result = spawnSync('espeak-ng', ['-v', voice, '-s', '155', '--stdin', '--stdout'], {
        input: spoken,
        maxBuffer: 8000000,
      })
      const wav = result.stdout
      if (result.status || !wav || wav.length <= 44 || wav.toString('ascii', 0, 4) !== 'RIFF') {
        continue
      }
      // Streaming output uses placeholder lengths. Give browsers a seekable WAV.
      wav.writeUInt32LE(wav.length - 8, 4)
      wav.writeUInt32LE(wav.length - 44, 40)
      const temp = file + '.' + process.pid + '.tmp'
      if (compress) {
        const mp3 = spawnSync('lame', ['--silent', '-b', '48', '-', '-'], { input: wav })
        if (mp3.status || !mp3.stdout.length) continue
        writeFileSync(temp, mp3.stdout)
      } else {
        writeFileSync(temp, wav)
      }
      renameSync(temp, file)
    }
    clips[text] = '../../' + file.slice(5)
  }
  return clips
}
