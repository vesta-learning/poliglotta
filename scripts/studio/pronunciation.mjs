import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, renameSync, writeFileSync} from 'node:fs'

const compress = spawnSync('lame',['--version']).status === 0
const available = spawnSync('espeak-ng', ['--version']).status === 0
if (!available) console.warn('Install espeak-ng to build local pronunciation clips. Browser speech remains available.')

export function buildClips(data) {
  const language = data.course || 'en'
  if (!available || !['en','de'].includes(language)) return {}
  const texts = new Set(data.levelModules.vocabulary.flatMap(v => [v.word, v.example]))
  for (const lesson of Object.values(data.it)) {
    for (const block of lesson.corpo.split(/\n\n+/)) {
      if (/^> (?!\[!)/.test(block)) texts.add(block.replace(/^> ?/gm,'').trim())
    }
  }
  mkdirSync('dist/audio',{recursive:true})
  const clips = {}
  for (const text of texts) {
    if (!text) continue
    const id = createHash('sha256').update(language+'-155-'+text).digest('hex').slice(0,24)
    const file = 'dist/audio/'+id+(compress ? '.mp3' : '.wav')
    if (!existsSync(file)) {
      const result = spawnSync('espeak-ng',['-v',language === 'en' ? 'en-gb' : 'de','-s','155','--stdin','--stdout'],{input:text,maxBuffer:8000000})
      const wav = result.stdout
      if (result.status || wav.length <= 44 || wav.toString('ascii',0,4)!=='RIFF') throw Error('Could not generate '+file)
      // Streaming output uses placeholder lengths. Give browsers a seekable WAV.
      wav.writeUInt32LE(wav.length-8,4)
      wav.writeUInt32LE(wav.length-44,40)
      const temp = file+'.'+process.pid+'.tmp'
      if (compress) {
        const mp3 = spawnSync('lame',['--silent','-b','48','-','-'],{input:wav})
        if (mp3.status || !mp3.stdout.length) throw Error('Could not encode '+file)
        writeFileSync(temp,mp3.stdout)
      } else writeFileSync(temp,wav)
      renameSync(temp,file)
    }
    clips[text] = '../../'+file.slice(5)
  }
  return clips
}
