// An alias helps compare independent offline reviews; it does not certify identity.
export function votes(rows, alias) {
  if (typeof alias !== 'string' || !/^[a-z0-9_-]{1,48}$/i.test(alias)) throw Error()
  const items = rows
    .filter((x) => x.support === 1 || x.support === -1)
    .map(({ uid, id, text, revision, vote, support }) => ({ uid, id, text, revision, vote, support }))
  if (!items.length) throw Error()
  return { format: 'polyglotta-ballot-1', alias, items }
}

export function importVotes(rows, doc, byId) {
  if (doc?.format !== 'polyglotta-ballot-1' || !Array.isArray(doc.items) || doc.items.length > 5000)
    throw Error()
  const { alias, items } = votes(doc.items, doc.alias)
  const pending = new Map(items.map((item) => [item.uid, item]))
  if (items.length !== doc.items.length || items.length !== pending.size) throw Error()
  const result = rows.map((x) => {
    const incoming = pending.get(x.uid)
    if (!incoming) return x
    pending.delete(x.uid)
    if (
      byId.get(x.id)?.revision !== x.revision ||
      ['id', 'text', 'revision', 'vote'].some((k) => x[k] !== incoming[k])
    )
      throw Error()
    const others = x.ballots || []
    const prev = others.find((b) => b.alias.toLowerCase() === alias.toLowerCase())
    if (prev && prev.support !== incoming.support) throw Error()
    if (prev) return x
    return { ...x, ballots: [...others, { alias, support: incoming.support }] }
  })
  if (pending.size) throw Error()
  return result
}
