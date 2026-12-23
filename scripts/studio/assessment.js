export const finalSize = (lessons) => Math.max(100, lessons * 2)

// Preserve both dedicated exam items for every objective. Rotate the extra
// questions across objectives and families, without padding with duplicates.
export function finalQueue(path, lessons, shuffle) {
  const queue = []
  const pools = []
  for (const { slug } of shuffle(path)) {
    for (const index of [2, 3]) queue.push({ slug, index, flip: Math.random() < 0.5 })
    const groups = Map.groupBy(shuffle(lessons[slug].questions), (q) => q.family || q.id)
    pools.push({ slug, groups: [...groups.values()] })
  }
  const size = finalSize(path.length)
  while (queue.length < size) {
    const before = queue.length
    for (const { slug, groups } of pools) {
      if (!groups.length) continue
      const group = groups.shift()
      const { id } = group.pop()
      if (group.length) groups.push(group)
      queue.push({ slug, id })
      if (queue.length === size) break
    }
    if (before === queue.length) throw Error('Insufficient questions for final')
  }
  return queue
}

export function sample(bank, size, shuffle, written = 0) {
  const selected = []
  for (const [level, items] of Object.entries(bank)) {
    const seen = new Set()
    const counts = new Map()
    for (const [typed, count] of [
      [true, written],
      [false, size - written],
    ]) {
      const pool = shuffle(items.filter((q) => Boolean(q.accept) === typed))
      const topics = shuffle([...Map.groupBy(pool, (q) => q.slug).values()])
      for (let n = 0; n < count; n++) {
        // Stable ties retain the random order. Cover smaller chapters too.
        topics.sort(([a],[b]) => Number(seen.has(a.slug))-Number(seen.has(b.slug)) ||
          (counts.get(a.chapter)||0)-(counts.get(b.chapter)||0))
        const group = topics.shift()
        if (!group) throw Error('Insufficient placement questions for ' + level)
        const q = group.pop()
        counts.set(q.chapter,(counts.get(q.chapter)||0)+1)
        seen.add(q.slug)
        selected.push({ ...q, level, options: shuffle((q.options || []).map((_, i) => i)) })
        if (group.length) topics.push(group)
      }
    }
  }
  return shuffle(selected)
}

export function assess(levels, questions, answers) {
  if (questions.length !== answers.length) throw Error('Incomplete assessment')
  const results = levels.map((level) => {
    const rows = questions.flatMap((q, i) =>
      q.level === level ? [{ slug: q.slug, chapter:q.chapter, typed:!!q.accept, ok: q.answer === answers[i] }] : [],
    )
    if (!rows.length) throw Error('Missing level')
    const correct = rows.filter((q) => q.ok).length
    const breakdown = [false,true].map(typed=>{
      const part=rows.filter(q=>q.typed===typed)
      return {total:part.length,correct:part.filter(q=>q.ok).length}
    })
    const credited=[]
    for(const [chapter,group] of Map.groupBy(rows,q=>q.chapter)){
      if(chapter && group.length>=3 && group.every(q=>q.ok) && group.some(q=>q.typed))
        credited.push(...new Set(group.map(q=>q.slug)))
    }
    return {
      breakdown, credited,
      level,
      correct,
      total: rows.length,
      passed: correct >= Math.ceil(rows.length * (breakdown[1].total ? 0.85 : 0.8)) && breakdown.every(r=>r.correct>=Math.ceil(r.total*0.8)),
      review: [...new Set(rows.filter((q) => !q.ok).map((q) => q.slug))],
    }
  })
  return { results, next: results.find((row) => !row.passed)?.level ?? null }
}
