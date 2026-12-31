export function parseTranslationDraft(md, fallbackLocale) {
  const normalized = String(md || '').replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized)
  const meta = {}
  let corpo = normalized.trim()
  if (match) {
    corpo = match[2].trim()
    for (const line of match[1].split('\n')) {
      const idx = line.indexOf(':')
      if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
    }
  }
  if (!corpo) return null
  return {
    title: meta.title || '',
    status: meta.status || 'draft',
    dir: meta.dir === 'rtl' || fallbackLocale === 'ar' ? 'rtl' : 'ltr',
    corpo,
  }
}

// Only the target-language examples are shared. Never import English commentary.
export function assembleExplanation(md, locale, level, source) {
  const entry = parseTranslationDraft(md, locale)
  if (entry && level !== 'A1' && !/^> /m.test(entry.corpo)) {
    const examples = source.match(/^> .+$/gm) || []
    if (examples.length) entry.corpo = examples.join('\n\n') + '\n\n' + entry.corpo
  }
  return entry
}
