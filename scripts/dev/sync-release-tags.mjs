#!/usr/bin/env node
// Keeps semantic-release v* tags aligned with HEAD after Git history rewrites
// (rebase, squash, or trailer removal). Zero external dependencies.

import { execFileSync } from 'node:child_process'

function git(args, { allowFail = false } = {}) {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trimEnd()
  } catch (err) {
    if (allowFail) return null
    const stderr = err?.stderr ? String(err.stderr).trim() : ''
    throw new Error(`git ${args.join(' ')} failed${stderr ? `: ${stderr}` : ''}`)
  }
}

function parseArgs(argv) {
  let dryRun = false
  let apply = false
  let push = false
  let help = false

  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true
    else if (arg === '--apply') apply = true
    else if (arg === '--push') push = true
    else if (arg === '-h' || arg === '--help') help = true
    else {
      console.error(`Unknown option: ${arg}`)
      printUsage()
      process.exit(1)
    }
  }

  if (help) {
    printUsage()
    process.exit(0)
  }

  // Default to read-only dry-run unless --apply or --push is given; explicit --dry-run always wins.
  const effectiveApply = !dryRun && (apply || push)
  const effectivePush = !dryRun && push
  return { dryRun: !effectiveApply, apply: effectiveApply, push: effectivePush }
}

function printUsage() {
  console.log(
    [
      'Usage: node scripts/dev/sync-release-tags.mjs [--dry-run] [--apply] [--push]',
      '',
      'Options:',
      '  --dry-run   Preview tag alignment without modifying local or remote tags (default)',
      '  --apply     Re-point mismatched local annotated v* tags to matching HEAD commits',
      '  --push      Re-point mismatched local tags and force-push updated tags to origin',
      '  -h, --help  Show this help text',
    ].join('\n'),
  )
}

function pad(str, width) {
  const s = String(str)
  return s.length >= width ? s : s + ' '.repeat(width - s.length)
}

function shortSha(sha) {
  return sha ? sha.slice(0, 7) : '-'
}

function main() {
  const opts = parseArgs(process.argv.slice(2))

  const tagOutput = git(['tag', '-l', 'v*', '--sort=version:refname'])
  const tags = tagOutput
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)

  if (tags.length === 0) {
    console.log('No v* tags found.')
    return
  }

  // Index commits reachable from HEAD for matching rewritten tags.
  const logOutput = git(['log', 'HEAD', '--format=%H\t%at\t%s'])
  const headCommits = logOutput
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const firstTab = line.indexOf('\t')
      const secondTab = line.indexOf('\t', firstTab + 1)
      return {
        sha: line.slice(0, firstTab),
        authorDate: line.slice(firstTab + 1, secondTab),
        subject: line.slice(secondTab + 1),
      }
    })

  const claimed = new Set()
  const records = []

  // First pass: identify tags already reachable from HEAD and claim their commits.
  for (const tag of tags) {
    const oldSha = git(['rev-list', '-n', '1', tag])
    const meta = git(['log', '-1', '--format=%at\t%s', oldSha])
    const tabIdx = meta.indexOf('\t')
    const authorDate = tabIdx >= 0 ? meta.slice(0, tabIdx) : ''
    const subject = tabIdx >= 0 ? meta.slice(tabIdx + 1) : ''
    const isAncestor = git(['merge-base', '--is-ancestor', oldSha, 'HEAD'], { allowFail: true }) !== null

    if (isAncestor) {
      claimed.add(oldSha)
      records.push({ tag, status: 'OK', oldSha, newSha: oldSha, authorDate, subject })
    } else {
      records.push({ tag, status: 'PENDING', oldSha, newSha: null, authorDate, subject })
    }
  }

  // Second pass: match orphaned tags by exact (authorDate, subject), then exact subject.
  for (const rec of records) {
    if (rec.status !== 'PENDING') continue

    let match = headCommits.find(
      (c) => !claimed.has(c.sha) && c.authorDate === rec.authorDate && c.subject === rec.subject,
    )
    if (!match) {
      match = headCommits.find((c) => !claimed.has(c.sha) && c.subject === rec.subject)
    }

    if (match) {
      claimed.add(match.sha)
      rec.newSha = match.sha
      rec.status = 'REPOINT'
    } else {
      rec.status = 'UNMATCHED'
    }
  }

  // Apply local tag updates if requested.
  const repointedTags = []
  if (opts.apply) {
    for (const rec of records) {
      if (rec.status !== 'REPOINT') continue
      git(['tag', '-fa', rec.tag, '-m', rec.tag, rec.newSha])
      rec.status = 'UPDATED'
      repointedTags.push(rec.tag)
    }
    if (opts.push && repointedTags.length > 0) {
      git(['push', '--force', 'origin', ...repointedTags])
    }
  }

  // Render table: TAG | STATUS | OLD | NEW | SUBJECT
  const rows = records.map((rec) => ({
    tag: rec.tag,
    status: rec.status,
    old: shortSha(rec.oldSha),
    next: rec.status === 'OK' ? '-' : rec.newSha ? shortSha(rec.newSha) : '-',
    subject: rec.subject.length > 64 ? rec.subject.slice(0, 61) + '...' : rec.subject,
  }))

  const wTag = Math.max('TAG'.length, ...rows.map((r) => r.tag.length))
  const wStatus = Math.max('STATUS'.length, ...rows.map((r) => r.status.length))
  const wOld = Math.max('OLD'.length, ...rows.map((r) => r.old.length))
  const wNew = Math.max('NEW'.length, ...rows.map((r) => r.next.length))

  console.log(
    `${pad('TAG', wTag)} | ${pad('STATUS', wStatus)} | ${pad('OLD', wOld)} | ${pad('NEW', wNew)} | SUBJECT`,
  )
  console.log(
    `${'-'.repeat(wTag)}-+-${'-'.repeat(wStatus)}-+-${'-'.repeat(wOld)}-+-${'-'.repeat(wNew)}-+-${'-'.repeat(24)}`,
  )
  for (const r of rows) {
    console.log(
      `${pad(r.tag, wTag)} | ${pad(r.status, wStatus)} | ${pad(r.old, wOld)} | ${pad(r.next, wNew)} | ${r.subject}`,
    )
  }

  const okCount = records.filter((r) => r.status === 'OK').length
  const changedCount = records.filter((r) => r.status === 'REPOINT' || r.status === 'UPDATED').length
  const unmatchedCount = records.filter((r) => r.status === 'UNMATCHED').length
  const modeLabel = opts.dryRun ? 'dry-run' : opts.push ? 'apply+push' : 'apply'

  console.log('')
  console.log(
    `Summary (${modeLabel}): ${records.length} tag(s) — ${okCount} ok, ${changedCount} ${opts.dryRun ? 'to repoint' : 'repointed'}, ${unmatchedCount} unmatched.`,
  )
  if (opts.push && repointedTags.length > 0) {
    console.log(`Force-pushed ${repointedTags.length} tag(s) to origin: ${repointedTags.join(', ')}`)
  }

  if (!opts.dryRun && unmatchedCount > 0) {
    console.error(`Error: ${unmatchedCount} tag(s) could not be matched to a commit in HEAD.`)
    process.exit(1)
  }
}

main()
