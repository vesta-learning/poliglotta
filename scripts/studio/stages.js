export function chapterStages(chapters, lessons, meta = {}) {
  const chapterList = [...chapters.keys()]
  const slugToChapter = new Map([...chapters].flatMap(([name, items]) => items.map((r) => [r.slug, name])))
  const deps = new Map()
  for (const ch of chapterList) {
    const set = new Set()
    for (const item of chapters.get(ch)) {
      const info = lessons[item.slug]
      for (const p of info.prerequisites || []) {
        const pc = slugToChapter.get(p)
        if (pc && pc !== ch) set.add(pc)
      }
    }
    deps.set(ch, [...set])
  }
  const tierOf = new Map()
  const visiting = new Set()
  function compute(ch) {
    if (tierOf.has(ch)) return tierOf.get(ch)
    if (visiting.has(ch)) return 0
    visiting.add(ch)
    let tier = 0
    for (const d of deps.get(ch)) tier = Math.max(tier, compute(d) + 1)
    visiting.delete(ch)
    tierOf.set(ch, tier)
    return tier
  }
  for (const ch of chapterList) compute(ch)
  const grouped = new Map()
  for (const ch of chapterList) {
    const tNum = tierOf.get(ch)
    if (!grouped.has(tNum)) grouped.set(tNum, [])
    grouped.get(tNum).push({ chapter: ch, deps: deps.get(ch) })
  }
  for (const entries of grouped.values()) {
    entries.sort((a, b) => {
      const pa = meta[a.chapter]?.priority ?? meta[a.chapter]?.order
      const pb = meta[b.chapter]?.priority ?? meta[b.chapter]?.order
      if (typeof pa === 'number' && typeof pb === 'number' && pa !== pb) return pa - pb
      return chapters.get(b.chapter).length - chapters.get(a.chapter).length
    })
  }
  return [...grouped.entries()].sort((a, b) => a[0] - b[0])
}
