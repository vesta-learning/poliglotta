(function () {
  if (window.__poliglottaAccountInit) return
  window.__poliglottaAccountInit = true

  var SESSION_KEY = 'polyglotta.session.v1'
  var API_ORIGIN_KEY = 'polyglotta.apiOrigin'
  var DEFAULT_API_ORIGIN = 'https://staff.poliglotta.org'
  function isProgressKey(key) {
    return /^polyglotta\.(?:(?:studio|vocab|listening|placement|last)\.[a-z0-9.]+|placement|ui|reading\.v1|explain\.en\.v1|votes\.v1|de\.done\.v1)$/.test(key)
  }
  var EXCLUDED_SYNC_KEYS = {
    'polyglotta.session.v1': true,
    'polyglotta.apiOrigin': true,
    'polyglotta.lastSyncAt': true,
  }
  var LAST_SYNC_KEY = 'polyglotta.lastSyncAt'
  var autoSyncTimer = null

  function recordLastSync() {
    try { localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString()) } catch (e) {}
  }

  function readLastSync() {
    try {
      var raw = localStorage.getItem(LAST_SYNC_KEY)
      if (!raw) return ''
      var d = new Date(raw)
      if (!Number.isFinite(d.getTime())) return ''
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch (e) {
      return ''
    }
  }

  function cloudProgressMap(payload) {
    function object(value) {
      if (typeof value === 'string') {
        try { value = JSON.parse(value) } catch (e) { return null }
      }
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null
    }
    var map = object(payload)
    if (!map) return null
    if (Object.prototype.hasOwnProperty.call(map, 'payload')) map = object(map.payload)
    if (!map) return null
    if (Object.prototype.hasOwnProperty.call(map, 'progress')) map = object(map.progress)
    return map
  }

  function mergeMissingCloudKeys(payload) {
    var map = cloudProgressMap(payload)
    if (!map) return 0
    var count = 0
    for (var k of Object.keys(map)) {
      if (!isProgressKey(k) || EXCLUDED_SYNC_KEYS[k]) continue
      try {
        if (localStorage.getItem(k) !== null) continue
        var v = map[k]
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
        count++
      } catch (e) {}
    }
    return count
  }

  function isPlainObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v)
  }

  function parseScoreRank(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return [v, v]
    if (typeof v === 'string') {
      var m = v.match(/^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/)
      if (m) {
        var got = Number(m[1]), total = Number(m[2])
        if (total > 0) return [got / total, got]
      }
      var pct = v.match(/^\s*(\d+(?:\.\d+)?)\s*%?\s*$/)
      if (pct) return [Number(pct[1]), Number(pct[1])]
    }
    return null
  }

  function mergeProgressValue(localVal, remoteVal, keyName) {
    if (localVal === undefined || localVal === null) return remoteVal
    if (remoteVal === undefined || remoteVal === null) return localVal
    if (Array.isArray(localVal) && Array.isArray(remoteVal)) {
      var out = localVal.slice()
      var seen = new Set(out.map(function (item) { return JSON.stringify(item) }))
      for (var i = 0; i < remoteVal.length; i++) {
        var sig = JSON.stringify(remoteVal[i])
        if (!seen.has(sig)) {
          seen.add(sig)
          out.push(remoteVal[i])
        }
      }
      return out
    }
    if (isPlainObj(localVal) && isPlainObj(remoteVal)) {
      var merged = {}
      var keys = Object.keys(localVal).concat(Object.keys(remoteVal).filter(function (k) {
        return !Object.prototype.hasOwnProperty.call(localVal, k)
      }))
      var isScores = keyName === 'scores' || (typeof keyName === 'string' && /\.scores$/.test(keyName))
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j]
        var lv = localVal[k]
        var rv = remoteVal[k]
        if (typeof lv === 'boolean' && typeof rv === 'boolean') {
          merged[k] = lv || rv
        } else if (isScores && lv !== undefined && rv !== undefined) {
          var lr = parseScoreRank(lv)
          var rr = parseScoreRank(rv)
          if (lr && rr && (rr[0] > lr[0] || (rr[0] === lr[0] && rr[1] > lr[1]))) merged[k] = rv
          else merged[k] = lv
        } else {
          merged[k] = mergeProgressValue(lv, rv, k)
        }
      }
      return merged
    }
    return localVal
  }

  function mergeCloudAndLocal(payload) {
    var map = cloudProgressMap(payload)
    if (!map) return 0
    var count = 0
    for (var k of Object.keys(map)) {
      if (!isProgressKey(k) || EXCLUDED_SYNC_KEYS[k]) continue
      try {
        var rv = map[k]
        var localRaw = localStorage.getItem(k)
        if (localRaw === null) {
          localStorage.setItem(k, typeof rv === 'string' ? rv : JSON.stringify(rv))
          count++
          continue
        }
        var parsedLocal = localRaw
        var parsedRemote = rv
        if (typeof localRaw === 'string') {
          try { parsedLocal = JSON.parse(localRaw) } catch (e) {}
        }
        if (typeof rv === 'string') {
          try { parsedRemote = JSON.parse(rv) } catch (e) {}
        }
        if ((isPlainObj(parsedLocal) && isPlainObj(parsedRemote)) || (Array.isArray(parsedLocal) && Array.isArray(parsedRemote))) {
          var merged = mergeProgressValue(parsedLocal, parsedRemote, k)
          var nextRaw = JSON.stringify(merged)
          if (nextRaw !== localRaw) {
            localStorage.setItem(k, nextRaw)
            count++
          }
        }
      } catch (e) {}
    }
    return count
  }

  var revisionKey = 'polyglotta.cloudRevision'
  var syncFailure = ''
  var syncInFlight = false

  function setSyncFailure(message) {
    syncFailure = message
    updateTrigger()
    var status = dialog.querySelector('[data-cloud-sync-status]')
    if (status) setStatus(status, message, message ? 'error' : '')
  }

  function conflictMessage() {
    return msg('syncConflict')
  }

  function rememberRevision(token, data) {
    if (!data || !Object.prototype.hasOwnProperty.call(data, 'updated_at')) return
    try {
      sessionStorage.setItem(revisionKey, JSON.stringify({ token: token, updated_at: data.updated_at }))
    } catch (e) {}
  }

  function readRevision(token) {
    try {
      var revision = JSON.parse(sessionStorage.getItem(revisionKey))
      if (revision && revision.token === token) return revision
    } catch (e) {}
    return null
  }

  function cloudMatchesLocal(payload) {
    var remote = cloudProgressMap(payload)
    if (!remote) return payload && payload.payload === null
    var local = collectProgressKeys()
    return Object.keys(remote).every(function (key) {
      return !isProgressKey(key) || EXCLUDED_SYNC_KEYS[key] ||
        JSON.stringify(remote[key]) === JSON.stringify(local[key])
    })
  }

  async function sendProgress() {
    if (syncInFlight) return null
    var token = (readSession() || {}).token
    if (!token) return null
    syncInFlight = true
    try {
      var revision = readRevision(token)
      if (!revision) {
        var current = await apiFetch('/api/me/progress', { method: 'GET' })
        if ((readSession() || {}).token !== token) return null
        if (!current.res.ok) return current
        mergeCloudAndLocal(current.data)
        rememberRevision(token, current.data)
        revision = readRevision(token)
      }
      var progress = collectProgressKeys()
      var out = await apiFetch('/api/me/progress', {
        method: 'PUT',
        body: { payload: { progress: progress }, updated_at: revision ? revision.updated_at : null },
      })
      if ((readSession() || {}).token !== token) return null
      if (out.res.status === 409) {
        var fresh = await apiFetch('/api/me/progress', { method: 'GET' })
        if ((readSession() || {}).token !== token) return null
        var prevUpdated = revision ? revision.updated_at : undefined
        if (fresh.res.ok && fresh.data && fresh.data.updated_at !== prevUpdated) {
          mergeCloudAndLocal(fresh.data)
          rememberRevision(token, fresh.data)
          revision = readRevision(token)
          progress = collectProgressKeys()
          out = await apiFetch('/api/me/progress', {
            method: 'PUT',
            body: { payload: { progress: progress }, updated_at: revision ? revision.updated_at : null },
          })
          if ((readSession() || {}).token !== token) return null
        }
      }
      if (out.res.ok) {
        rememberRevision(token, out.data)
        recordLastSync()
        setSyncFailure('')
      } else if (out.res.status === 409) {
        try { sessionStorage.removeItem(revisionKey) } catch (e) {}
      }
      return out
    } finally {
      syncInFlight = false
    }
  }

  function scheduleAutoSync() {
    if (!readSession()) return
    if (autoSyncTimer) clearTimeout(autoSyncTimer)
    autoSyncTimer = setTimeout(async function () {
      autoSyncTimer = null
      if (!readSession()) return
      if (syncInFlight) {
        scheduleAutoSync()
        return
      }
      var token = (readSession() || {}).token
      try {
        var out = await sendProgress()
        if (!out || (readSession() || {}).token !== token) return
        if (out.res.status === 401) {
          clearSession()
          return
        }
        if (!out.res.ok) setSyncFailure(out.res.status === 409 ? conflictMessage() : unreachableMessage())
      } catch (e) {
        if ((readSession() || {}).token === token) setSyncFailure(unreachableMessage())
      }
    }, 2500)
  }

  function isIt() {
    return uiLangCode() === 'it'
  }

  function t(itText, enText) {
    return isIt() ? itText : enText
  }

  function getApiBase() {
    try {
      var custom = (localStorage.getItem(API_ORIGIN_KEY) || '').trim()
      if (custom && /^https?:\/\//i.test(custom)) return custom.replace(/\/+$/, '')
    } catch (e) {}
    if (typeof location !== 'undefined' && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      return 'http://127.0.0.1:8791'
    }
    return DEFAULT_API_ORIGIN
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY)
      if (!raw) return null
      var parsed = JSON.parse(raw)
      if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null
      var exp = parsed.expiresAt || parsed.expires_at
      if (exp && Number.isFinite(Date.parse(exp)) && Date.parse(exp) <= Date.now()) {
        localStorage.removeItem(SESSION_KEY)
        return null
      }
      return parsed
    } catch (e) {
      return null
    }
  }

  function writeSession(data) {
    if (!data || typeof data.token !== 'string' || !data.token) return null
    var exp = data.expiresAt || data.expires_at || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()
    var session = {
      token: data.token,
      expiresAt: exp,
      user: data.user || {},
    }
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    } catch (e) {}
    updateTrigger()
    window.dispatchEvent(new Event('poliglotta:session'))
    return session
  }

  var LEVEL_TIERS = [
    { level: 1, ring: 'ring-slate', key: 'tier1' },
    { level: 2, ring: 'ring-copper', key: 'tier2' },
    { level: 3, ring: 'ring-emerald', key: 'tier3' },
    { level: 4, ring: 'ring-gold', key: 'tier4' },
    { level: 5, ring: 'ring-royal', key: 'tier5' },
  ]
  var cachedRep = null
  var cachedRepKey = ''

  function getTier(lvl) {
    var n = Math.max(1, Math.min(5, Math.floor(Number(lvl) || 1)))
    return LEVEL_TIERS[n - 1]
  }

  function defaultReputation() {
    var tier = getTier(1)
    return {
      level: 1,
      ring: tier.ring,
      badge: msg(tier.key),
      xp: 0,
      levelStartXp: 0,
      nextLevelXp: 100,
      multiplier: 1,
      votesAligned: 0,
    }
  }

  function normalizeReputation(raw) {
    if (!raw || typeof raw !== 'object') return defaultReputation()
    var lvl = Math.max(1, Math.min(5, Math.floor(Number(raw.level) || 1)))
    var tier = getTier(lvl)
    var badge = (typeof raw.badge === 'string' && raw.badge.trim())
      || (typeof raw.badge_name === 'string' && raw.badge_name.trim())
      || msg(tier.key)
    var xpRaw = raw.xp !== undefined ? raw.xp : raw.total_xp
    var xp = Math.max(0, Number(xpRaw) || 0)
    var startRaw = raw.level_start_xp !== undefined ? raw.level_start_xp : raw.current_level_xp
    var levelStartXp = Math.max(0, Number(startRaw) || 0)
    var nextRaw = raw.next_level_xp !== undefined ? raw.next_level_xp : raw.nextLevelXp
    var nextLevelXp = Math.max(levelStartXp + 1, Number(nextRaw !== undefined ? nextRaw : 100) || 100)
    var multSource = raw.credibility_multiplier !== undefined
      ? raw.credibility_multiplier
      : (raw.multiplier !== undefined ? raw.multiplier : raw.weight)
    var multRaw = Number(multSource !== undefined ? multSource : 1)
    var multiplier = Number.isFinite(multRaw) && multRaw > 0 ? multRaw : 1
    var votesRaw = raw.votes_aligned !== undefined ? raw.votes_aligned : raw.aligned_votes
    var votesAligned = Math.max(0, Math.floor(Number(votesRaw) || 0))
    return {
      level: lvl,
      ring: tier.ring,
      badge: badge,
      xp: xp,
      levelStartXp: levelStartXp,
      nextLevelXp: nextLevelXp,
      multiplier: multiplier,
      votesAligned: votesAligned,
    }
  }

  function userInitial(session) {
    var handle = userHandle(session).replace(/^@+/, '')
    var match = handle.match(/[A-Za-z0-9À-ÖØ-öø-ÿ]/)
    return match ? match[0].toUpperCase() : 'P'
  }

  function hasAdminRole(user) {
    return (user?.ruoli || [user?.ruolo || user?.role]).some(function (r) {
      return String(r || '').toLowerCase() === 'admin'
    })
  }

  function hasStaffRole(user) {
    return (user?.ruoli || [user?.ruolo || user?.role]).some(isStaffRole)
  }

  function isStaffRole(role) {
    var r = String(role || '').toLowerCase()
    return r === 'editor' || r === 'teacher' || r === 'moderator' || r === 'admin'
  }

  function clearSession() {
    cachedRep = null
    cachedRepKey = ''
    syncFailure = ''
    try { sessionStorage.removeItem(revisionKey) } catch (e) {}
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch (e) {}
    updateTrigger()
    window.dispatchEvent(new Event('poliglotta:session'))
  }

  function clearLocalStudyProgress() {
    var remove = []
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!k) continue
        if (
          /^polyglotta\.(studio|vocab|listening|placement|last)\./.test(k) ||
          k === 'polyglotta.placement' ||
          k === 'polyglotta.de.done.v1' ||
          k === 'polyglotta.votes.v1' ||
          k === 'polyglotta.lastSyncAt' ||
          k === 'polyglotta.cloudRevision'
        ) {
          remove.push(k)
        }
      }
      for (var j = 0; j < remove.length; j++) {
        localStorage.removeItem(remove[j])
      }
    } catch (e) {}
    window.dispatchEvent(new Event('poliglotta:progress'))
  }

  function el(parent, tag, text, cls) {
    var node = document.createElement(tag)
    if (text) node.textContent = text
    if (cls) node.className = cls
    if (parent) parent.append(node)
    return node
  }

  function collectProgressKeys() {
    var out = {}
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!k || !isProgressKey(k) || EXCLUDED_SYNC_KEYS[k]) continue
        var raw = localStorage.getItem(k)
        if (raw === null) continue
        try {
          out[k] = JSON.parse(raw)
        } catch (e) {
          out[k] = raw
        }
      }
    } catch (e) {}
    return out
  }

  function isPlainObj(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
  }

  function isSafeSyncKey(k) {
    return typeof k === 'string' && k.length > 0 && k !== '__proto__' && k !== 'constructor' && k !== 'prototype'
  }

  function parseScoreRatio(value) {
    if (typeof value !== 'string') return null
    var m = /^(0|[1-9][0-9]*)\s*\/\s*([1-9][0-9]*)$/.exec(value.trim())
    if (!m) return null
    var ok = Number(m[1])
    var total = Number(m[2])
    if (!Number.isSafeInteger(ok) || !Number.isSafeInteger(total) || total <= 0 || ok > total) return null
    return ok / total
  }

  function pickBetterScore(localScore, remoteScore) {
    if (localScore === undefined) return remoteScore
    if (remoteScore === undefined) return localScore
    var lr = parseScoreRatio(localScore)
    var rr = parseScoreRatio(remoteScore)
    if (lr === null) return remoteScore
    if (rr === null) return localScore
    return rr > lr ? remoteScore : localScore
  }

  function mergeVocabEntry(localVal, remoteVal) {
    if (localVal === undefined) return remoteVal
    if (remoteVal === undefined) return localVal
    if (isPlainObj(localVal) && isPlainObj(remoteVal)) {
      var lDue = Number.isFinite(localVal.dueAt) ? localVal.dueAt : -1
      var rDue = Number.isFinite(remoteVal.dueAt) ? remoteVal.dueAt : -1
      if (rDue > lDue) return Object.assign({}, remoteVal)
      if (rDue < lDue) return Object.assign({}, localVal)
      return {
        known: Boolean(localVal.known || remoteVal.known),
        dueAt: Math.max(lDue, rDue, 0),
        intervalDays: Math.max(
          Number.isFinite(localVal.intervalDays) ? localVal.intervalDays : 0,
          Number.isFinite(remoteVal.intervalDays) ? remoteVal.intervalDays : 0
        ),
      }
    }
    return localVal
  }

  function mergeStudySnapshot(localState, remoteState) {
    var local = isPlainObj(localState) ? localState : {}
    var remote = isPlainObj(remoteState) ? remoteState : {}
    var out = Object.assign({}, local)
    var k

    if (isPlainObj(local.scores) || isPlainObj(remote.scores)) {
      var scores = isPlainObj(local.scores) ? Object.assign({}, local.scores) : {}
      if (isPlainObj(remote.scores)) {
        for (k of Object.keys(remote.scores)) {
          if (!isSafeSyncKey(k)) continue
          scores[k] = pickBetterScore(scores[k], remote.scores[k])
        }
      }
      out.scores = scores
    }

    if (isPlainObj(local.tests) || isPlainObj(remote.tests)) {
      var tests = isPlainObj(local.tests) ? Object.assign({}, local.tests) : {}
      if (isPlainObj(remote.tests)) {
        for (k of Object.keys(remote.tests)) {
          if (!isSafeSyncKey(k)) continue
          tests[k] = pickBetterScore(tests[k], remote.tests[k])
        }
      }
      out.tests = tests
    }

    if (isPlainObj(local.attempts) || isPlainObj(remote.attempts)) {
      var attempts = isPlainObj(local.attempts) ? Object.assign({}, local.attempts) : {}
      if (isPlainObj(remote.attempts)) {
        for (k of Object.keys(remote.attempts)) {
          if (!isSafeSyncKey(k)) continue
          var n = remote.attempts[k]
          if (!Number.isSafeInteger(n) || n < 0) continue
          attempts[k] = Math.max(Number.isSafeInteger(attempts[k]) ? attempts[k] : 0, n)
        }
      }
      out.attempts = attempts
    }

    if (isPlainObj(local.first) || isPlainObj(remote.first)) {
      var first = isPlainObj(local.first) ? Object.assign({}, local.first) : {}
      if (isPlainObj(remote.first)) {
        for (k of Object.keys(remote.first)) {
          if (!isSafeSyncKey(k)) continue
          var rf = remote.first[k]
          if (!isPlainObj(rf) || !Number.isFinite(rf.at)) continue
          if (!first[k] || !Number.isFinite(first[k].at) || rf.at < first[k].at) {
            first[k] = { at: rf.at, ok: Boolean(rf.ok) }
          }
        }
      }
      out.first = first
    }

    if (isPlainObj(local.applications) || isPlainObj(remote.applications)) {
      var apps = isPlainObj(local.applications) ? Object.assign({}, local.applications) : {}
      if (isPlainObj(remote.applications)) {
        for (k of Object.keys(remote.applications)) {
          if (!isSafeSyncKey(k) || !isPlainObj(remote.applications[k])) continue
          if (!Object.prototype.hasOwnProperty.call(apps, k)) apps[k] = Object.assign({}, remote.applications[k])
        }
      }
      out.applications = apps
    }

    if (isPlainObj(local.schedule) || isPlainObj(remote.schedule)) {
      var sched = isPlainObj(local.schedule) ? Object.assign({}, local.schedule) : {}
      if (isPlainObj(remote.schedule)) {
        for (k of Object.keys(remote.schedule)) {
          if (!isSafeSyncKey(k)) continue
          var rs = remote.schedule[k]
          if (!isPlainObj(rs) || !Number.isFinite(rs.at)) continue
          if (!sched[k] || !Number.isFinite(sched[k].at) || rs.at > sched[k].at) {
            sched[k] = Object.assign({}, rs)
          }
        }
      }
      out.schedule = sched
    }

    if (isPlainObj(local.vocab) || isPlainObj(remote.vocab)) {
      var vocab = isPlainObj(local.vocab) ? Object.assign({}, local.vocab) : {}
      if (isPlainObj(remote.vocab)) {
        for (k of Object.keys(remote.vocab)) {
          if (!isSafeSyncKey(k)) continue
          vocab[k] = mergeVocabEntry(vocab[k], remote.vocab[k])
        }
      }
      out.vocab = vocab
    }

    if (isPlainObj(local.bookmarks) || isPlainObj(remote.bookmarks)) {
      var bms = isPlainObj(local.bookmarks) ? Object.assign({}, local.bookmarks) : {}
      if (isPlainObj(remote.bookmarks)) {
        for (k of Object.keys(remote.bookmarks)) {
          if (!isSafeSyncKey(k) || typeof remote.bookmarks[k] !== 'string') continue
          if (!Object.prototype.hasOwnProperty.call(bms, k)) bms[k] = remote.bookmarks[k]
        }
      }
      out.bookmarks = bms
    }

    if (isPlainObj(local.testHistory) || isPlainObj(remote.testHistory)) {
      var th = {}
      var lh = isPlainObj(local.testHistory) ? local.testHistory : {}
      var rh = isPlainObj(remote.testHistory) ? remote.testHistory : {}
      var scopes = new Set(Object.keys(lh).concat(Object.keys(rh)))
      scopes.forEach(function (scope) {
        if (!isSafeSyncKey(scope)) return
        var seen = {}
        var list = []
        var combined = (Array.isArray(rh[scope]) ? rh[scope] : []).concat(Array.isArray(lh[scope]) ? lh[scope] : [])
        for (var i = 0; i < combined.length; i++) {
          var item = combined[i]
          if (!isPlainObj(item)) continue
          var dk = item.at + '|' + item.score
          if (seen[dk]) continue
          seen[dk] = true
          list.push(Object.assign({}, item))
        }
        list.sort(function (a, b) { return (Number(a.at) || 0) - (Number(b.at) || 0) })
        if (list.length) th[scope] = list.slice(-20)
      })
      out.testHistory = th
    }

    if (Array.isArray(local.readiness) || Array.isArray(remote.readiness)) {
      var rSeen = {}
      var rList = []
      var rAll = (Array.isArray(remote.readiness) ? remote.readiness : []).concat(Array.isArray(local.readiness) ? local.readiness : [])
      for (var ri = 0; ri < rAll.length; ri++) {
        var re = rAll[ri]
        if (!isPlainObj(re)) continue
        var rk = re.at + '|' + re.mode + '|' + re.form
        if (rSeen[rk]) continue
        rSeen[rk] = true
        rList.push(Object.assign({}, re))
      }
      rList.sort(function (a, b) { return (Number(a.at) || 0) - (Number(b.at) || 0) })
      if (rList.length) out.readiness = rList.slice(-30)
    }

    if (Array.isArray(local.pending) || Array.isArray(remote.pending)) {
      out.pending = [...new Set(
        (Array.isArray(local.pending) ? local.pending : []).concat(Array.isArray(remote.pending) ? remote.pending : [])
      )]
    }

    return out
  }

  function mergeGenericCloudObj(localObj, remoteObj) {
    var out = Object.assign({}, localObj)
    for (var k of Object.keys(remoteObj)) {
      if (!isSafeSyncKey(k)) continue
      if (!Object.prototype.hasOwnProperty.call(out, k)) {
        out[k] = remoteObj[k]
        continue
      }
      var lv = out[k]
      var rv = remoteObj[k]
      if (typeof lv === 'boolean' && typeof rv === 'boolean') {
        out[k] = lv || rv
      } else if (typeof lv === 'number' && typeof rv === 'number' && Number.isFinite(lv) && Number.isFinite(rv)) {
        out[k] = Math.max(lv, rv)
      } else if (Array.isArray(lv) && Array.isArray(rv)) {
        out[k] = [...new Set(lv.concat(rv))]
      } else if (isPlainObj(lv) && isPlainObj(rv)) {
        var lat = Number.isFinite(lv.updatedAt) ? lv.updatedAt : (Number.isFinite(lv.at) ? lv.at : -1)
        var rat = Number.isFinite(rv.updatedAt) ? rv.updatedAt : (Number.isFinite(rv.at) ? rv.at : -1)
        out[k] = rat > lat ? Object.assign({}, lv, rv) : Object.assign({}, rv, lv)
      }
    }
    return out
  }

  function mergeCloudValue(key, localRaw, remoteVal) {
    var lParsed = localRaw
    if (typeof lParsed === 'string') {
      try { lParsed = JSON.parse(lParsed) } catch (e) { return null }
    }
    var rParsed = remoteVal
    if (typeof rParsed === 'string') {
      try { rParsed = JSON.parse(rParsed) } catch (e) { return null }
    }
    if (key.startsWith('polyglotta.studio.') && isPlainObj(lParsed) && isPlainObj(rParsed)) {
      return mergeStudySnapshot(lParsed, rParsed)
    }
    if (key.startsWith('polyglotta.vocab.') && isPlainObj(lParsed) && isPlainObj(rParsed)) {
      var vOut = Object.assign({}, lParsed)
      for (var vk of Object.keys(rParsed)) {
        if (!isSafeSyncKey(vk)) continue
        vOut[vk] = mergeVocabEntry(vOut[vk], rParsed[vk])
      }
      return vOut
    }
    if (key.startsWith('polyglotta.listening.') && isPlainObj(lParsed) && isPlainObj(rParsed)) {
      return mergeGenericCloudObj(lParsed, rParsed)
    }
    if (Array.isArray(lParsed) && Array.isArray(rParsed)) {
      return [...new Set(lParsed.concat(rParsed))]
    }
    return null
  }

  function restoreProgressKeys(payload) {
    var map = cloudProgressMap(payload)
    if (!map) return 0
    var count = 0
    for (var k of Object.keys(map)) {
      if (!isSafeSyncKey(k) || !isProgressKey(k) || EXCLUDED_SYNC_KEYS[k]) continue
      var v = map[k]
      try {
        var existingRaw = localStorage.getItem(k)
        if (existingRaw === null) {
          localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
          count++
          continue
        }
        var merged = mergeCloudValue(k, existingRaw, v)
        if (merged === null) continue
        var nextRaw = JSON.stringify(merged)
        if (nextRaw !== existingRaw) {
          localStorage.setItem(k, nextRaw)
          count++
        }
      } catch (e) {}
    }
    return count
  }

  function userHandle(session) {
    var u = session && session.user ? session.user : {}
    var raw = u.username || (typeof u.email === 'string' ? u.email.split('@')[0] : '') || 'account'
    return '@' + String(raw).replace(/^@+/, '')
  }

  function userRole(session) {
    var u = session && session.user ? session.user : {}
    return String(u.role || u.ruolo || 'learner')
  }

  function isValidHttpsOrEmpty(value) {
    if (!value) return true
    try {
      var u = new URL(value)
      return u.protocol === 'https:'
    } catch (e) {
      return false
    }
  }

  function setStatus(node, msg, kind) {
    if (!node) return
    node.textContent = msg || ''
    node.className = 'account-status' + (kind ? ' is-' + kind : '')
    if (node.closest('.account-auth')) {
      clearTimeout(node.dismissTimer)
      node.hidden = !msg
      if (!msg) return
      el(node, 'span', '', 'account-countdown')
      node.dismissTimer = setTimeout(function () {
        node.hidden = true
        node.replaceChildren()
      }, 6000)
    }
  }

  function unreachableMessage() {
    return msg('syncUnreachable')
  }

  async function apiFetch(path, options) {
    var opts = options || {}
    var headers = Object.assign({ Accept: 'application/json' }, opts.headers || {})
    if (opts.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }
    var session = readSession()
    if (opts.auth !== false && session && session.token) {
      headers.Authorization = 'Bearer ' + session.token
    }
    var res = await fetch(getApiBase() + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    var data = null
    try {
      data = await res.json()
    } catch (e) {}
    return { res: res, data: data }
  }

  var controls = document.getElementById('dash-header-end') || document.querySelector('.header-controls') || document.querySelector('header')
  var trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'account-btn'
  trigger.dataset.accountTrigger = 'true'
  if (controls) {
    controls.append(trigger)
  }

  function siteRootPrefix() {
    var icon = document.querySelector('link[rel="icon"]')
    var href = icon ? icon.getAttribute('href') || '' : ''
    if (href.endsWith('favicon.svg')) return href.slice(0, href.length - 'favicon.svg'.length)
    return '/'
  }

  var dashboard = document.createElement('button')
  dashboard.type = 'button'
  dashboard.className = 'account-btn account-console-link'
  dashboard.hidden = true
  if (controls) controls.insertBefore(dashboard, trigger)
  dashboard.onclick = function () {
    location.assign(siteRootPrefix() + 'dashboard/index.html')
  }

  function createSyncIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;['M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5', 'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16', 'M16 16h5v5'].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      svg.append(p)
    })
    return svg
  }

  function createDownloadIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;['M12 3v12', 'm7 10 5 5 5-5', 'M4 19h16'].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      svg.append(p)
    })
    return svg
  }

  function createResetIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      svg.append(p)
    })
    return svg
  }

  function createTrophyIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;['M6 9H4.5a2.5 2.5 0 0 1 0-5H6', 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18', 'M4 22h16', 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22', 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22', 'M18 2H6v7a6 6 0 0 0 12 0V2Z'].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      svg.append(p)
    })
    return svg
  }

  function createCrownIcon(cls) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'currentColor')
    svg.setAttribute('aria-hidden', 'true')
    if (cls) svg.setAttribute('class', cls)
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', 'M3 18h18l-2-10-4.5 4L12 5l-2.5 7L5 8l-2 10z')
    svg.append(p)
    return svg
  }

  function createDashboardIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;[
      ['3', '3', '7', '7', '1.2'],
      ['14', '3', '7', '7', '1.2'],
      ['14', '14', '7', '7', '1.2'],
      ['3', '14', '7', '7', '1.2'],
    ].forEach(function (d) {
      var rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      rect.setAttribute('x', d[0])
      rect.setAttribute('y', d[1])
      rect.setAttribute('width', d[2])
      rect.setAttribute('height', d[3])
      rect.setAttribute('rx', d[4])
      svg.append(rect)
    })
    return svg
  }

  function createShieldUserIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z')
    svg.append(p)
    var p2 = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p2.setAttribute('d', 'm9 12 2 2 4-4')
    svg.append(p2)
    return svg
  }

  var dialog = document.createElement('dialog')
  dialog.className = 'account-dialog'
  dialog.setAttribute('aria-labelledby', 'account-dialog-title')
  document.body.append(dialog)

  var lastOpener = null
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', function () {
    var opener = lastOpener
    lastOpener = null
    if (opener && opener.isConnected && typeof opener.focus === 'function') {
      opener.focus()
    }
  })

  var activeTab = 'login'
  var pendingRecovery = null

  function createUserIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    c.setAttribute('cx', '12')
    c.setAttribute('cy', '8')
    c.setAttribute('r', '4')
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', 'M4 20c0-4 3.6-7 8-7s8 3 8 7')
    svg.append(c, p)
    return svg
  }

  var SIGNIN_I18N = {
    ar: 'تسجيل الدخول',
    de: 'Anmelden',
    en: 'Sign in',
    es: 'Iniciar sesión',
    fr: 'Connexion',
    hi: 'साइन इन',
    it: 'Accedi',
    ja: 'ログイン',
    ko: '로그인',
    nl: 'Inloggen',
    pl: 'Zaloguj się',
    pt: 'Entrar',
    ru: 'Войти',
    tr: 'Giriş yap',
    zh: '登录',
  }

  var ACCOUNT_I18N = {
    en: {
      suggest: "Suggest password",
      show: "Show",
      hide: "Hide",
      chars: "characters",
      upper: "Uppercase",
      lower: "Lowercase",
      digit: "Number",
      special: "Special",
      mismatch: "Passwords do not match.",
      taken: "Username taken.",
      capacity: "Registration temporarily closed.",
      retry: "Try again later.",
      invalid: "Invalid username.",
      lastUsed: "Last used",
      never: "Never",
      titleGuest: 'Poliglotta Account',
      titleProfile: 'Account profile',
      close: 'Close',
      tabLogin: 'Login',
      tabRegister: 'Register',
      username: 'Username',
      password: 'Password',
      confirmPassword: 'Confirm password',
      newPassword: 'New password',
      forgotPassword: 'Forgot your password?',
      submitLogin: 'Sign in',
      submitRegister: 'Create account',
      submitRecover: 'Recover account',
      recoveryHeading: 'Save your recovery code',
      recoveryCode: 'Recovery code',
      copy: 'Copy',
      copied: 'Copied!',
      recoveryDone: 'I saved it, continue',
      syncHeading: 'Cloud sync',
      syncNow: 'Sync',
      syncRestore: 'Restore',
      crowdHeading: 'Community votes',
      crowdRefresh: 'Refresh',
      crowdApprove: '+1 Approve',
      crowdReject: '-1 Reject',
      crowdEmpty: 'No pending contributions.',
      signOut: 'Sign out',
      signedOutToast: 'Account signed out',
      signedInToast: 'Signed in',
      clearLocalOnSignOut: 'Clear local progress on this browser',
      dashboard: 'Dashboard',
      accountFor: 'Account for ',
      guestTooltip: 'Sign in or sync progress (optional)',
      recoveryPrivacyNote: 'We do not collect email addresses. This code is shown once and is the only way to recover your password.',
      totpLabel: '2FA code (if enabled, 6 digits)',
      sessionHint: '30-day session stored in this browser.',
      signingIn: 'Signing in…',
      tooManyRequests: 'Too many requests. Please try again shortly.',
      invalidCredentials: 'Invalid credentials.',
      loginFailed: 'Unable to sign in.',
      verifying: 'Verifying…',
      invalidCode: 'Invalid code.',
      accountCreated: 'Account created. You can sign in now.',
      leagueHeading: 'Learning league',
      metalCopper: 'Copper',
      metalBronze: 'Bronze',
      metalSilver: 'Silver',
      metalGold: 'Gold',
      metalPlatinum: 'Platinum',
      metalEmerald: 'Emerald',
      pts: 'pts',
      leagueHint: 'Next grade every 25 pts (lessons & tests ≥ 95%).',
      levels: 'levels',
      autoSyncActive: 'Auto-sync active',
      resetSyncAdmin: 'Reset sync (Admin)',
      syncSaving: 'Syncing…',
      syncSaved: 'Progress saved to cloud.',
      syncRestoring: 'Restoring…',
      syncRestored: 'Progress restored from cloud. Reload the page.',
      syncConflict: 'Cloud progress changed. Sync paused. Local progress is preserved.',
      syncUnreachable: 'Sync server is currently unreachable. Guest local mode and JSON backup remain fully available.',
      resetSyncConfirm: 'Clear all cloud-synced and local progress on this browser?',
      syncResetting: 'Resetting…',
      syncResetDone: 'Cloud and local progress cleared.',
      privateAccount: 'Private account',
      leaderboards: 'Leaderboards',
      tier1: 'Apprentice',
      tier2: 'Explorer',
      tier3: 'Reviewer',
      tier4: 'Mentor',
      tier5: 'Master',
    },
    it: {
      suggest: "Suggerisci password",
      show: "Mostra",
      hide: "Nascondi",
      chars: "caratteri",
      upper: "Maiuscola",
      lower: "Minuscola",
      digit: "Numero",
      special: "Speciale",
      mismatch: "Le password non coincidono.",
      taken: "Nome utente già in uso.",
      capacity: "Registrazioni temporaneamente chiuse.",
      retry: "Riprova tra poco.",
      invalid: "Nome utente non valido.",
      lastUsed: "Ultimo utilizzo",
      never: "Mai",
      titleGuest: 'Account Poliglotta',
      titleProfile: 'Profilo account',
      close: 'Chiudi',
      tabLogin: 'Accedi',
      tabRegister: 'Registrati',
      username: 'Nome utente',
      password: 'Password',
      confirmPassword: 'Conferma password',
      newPassword: 'Nuova password',
      forgotPassword: 'Password dimenticata?',
      submitLogin: 'Accedi',
      submitRegister: 'Crea account',
      submitRecover: 'Ripristina accesso',
      recoveryHeading: 'Salva il tuo codice di recupero',
      recoveryCode: 'Codice di recupero',
      copy: 'Copia',
      copied: 'Copiato!',
      recoveryDone: 'L’ho salvato, continua',
      syncHeading: 'Sincronizzazione cloud',
      syncNow: 'Sincronizza',
      syncRestore: 'Ripristina',
      crowdHeading: 'Voti comunità',
      crowdRefresh: 'Aggiorna',
      crowdApprove: '+1 Approva',
      crowdReject: '-1 Rifiuta',
      crowdEmpty: 'Nessun contributo in attesa.',
      signOut: 'Esci',
      signedOutToast: 'Account scollegato',
      signedInToast: 'Login effettuato',
      clearLocalOnSignOut: 'Cancella progressi locali su questo browser',
      dashboard: 'Dashboard',
      accountFor: 'Account di ',
      guestTooltip: 'Accedi o sincronizza i progressi (opzionale)',
      recoveryPrivacyNote: 'Non raccogliamo email per la tua privacy. Questo codice viene mostrato una sola volta: è l’unico modo per ripristinare la password.',
      totpLabel: 'Codice 2FA (se attivo, 6 cifre)',
      sessionHint: 'Sessione locale di 30 giorni salvata su questo dispositivo.',
      signingIn: 'Accesso in corso…',
      tooManyRequests: 'Troppe richieste. Riprova tra poco.',
      invalidCredentials: 'Credenziali non valide.',
      loginFailed: 'Impossibile accedere.',
      verifying: 'Verifica in corso…',
      invalidCode: 'Codice non valido.',
      accountCreated: 'Account creato. Ora puoi accedere.',
      leagueHeading: 'Lega di apprendimento',
      metalCopper: 'Rame',
      metalBronze: 'Bronzo',
      metalSilver: 'Argento',
      metalGold: 'Oro',
      metalPlatinum: 'Platino',
      metalEmerald: 'Smeraldo',
      pts: 'pt',
      leagueHint: 'Avanzi ogni 25 pt (lezioni e test ≥ 95%).',
      levels: 'livelli',
      autoSyncActive: 'Sync automatico attivo',
      resetSyncAdmin: 'Azzera sync (Admin)',
      syncSaving: 'Salvataggio…',
      syncSaved: 'Progressi salvati nel cloud.',
      syncRestoring: 'Ripristino…',
      syncRestored: 'Progressi ripristinati dal cloud. Ricarica la pagina.',
      syncConflict: 'I progressi cloud sono cambiati. Sincronizzazione sospesa. I progressi locali sono conservati.',
      syncUnreachable: 'Server di sincronizzazione non raggiungibile. La modalità ospite locale e il backup JSON restano pienamente disponibili.',
      resetSyncConfirm: 'Azzerare tutti i progressi sincronizzati nel cloud e locali su questo browser?',
      syncResetting: 'Azzeramento…',
      syncResetDone: 'Progressi cloud e locali azzerati.',
      privateAccount: 'Area privata',
      leaderboards: 'Classifiche',
      tier1: 'Apprendista',
      tier2: 'Esploratore',
      tier3: 'Revisore',
      tier4: 'Mentore',
      tier5: 'Maestro',
    },
    fr: {
      suggest: "Suggérer un mot de passe",
      show: "Afficher",
      hide: "Masquer",
      chars: "caractères",
      upper: "Majuscule",
      lower: "Minuscule",
      digit: "Chiffre",
      special: "Symbole",
      mismatch: "Les mots de passe diffèrent.",
      taken: "Nom déjà utilisé.",
      capacity: "Inscriptions temporairement fermées.",
      retry: "Réessayez plus tard.",
      invalid: "Nom invalide.",
      lastUsed: "Dernière utilisation",
      never: "Jamais",
      titleGuest: 'Compte Poliglotta',
      titleProfile: 'Profil du compte',
      close: 'Fermer',
      tabLogin: 'Connexion',
      tabRegister: 'Inscription',
      username: 'Nom d’utilisateur',
      password: 'Mot de passe',
      confirmPassword: 'Confirmer le mot de passe',
      newPassword: 'Nouveau mot de passe',
      forgotPassword: 'Mot de passe oublié ?',
      submitLogin: 'Se connecter',
      submitRegister: 'Créer un compte',
      submitRecover: 'Récupérer le compte',
      recoveryHeading: 'Enregistrez votre code de récupération',
      recoveryCode: 'Code de récupération',
      copy: 'Copier',
      copied: 'Copié !',
      recoveryDone: 'Je l’ai sauvegardé, continuer',
      syncHeading: 'Synchronisation cloud',
      syncNow: 'Synchroniser',
      syncRestore: 'Restaurer depuis le cloud',
      crowdHeading: 'Votes de la communauté',
      crowdRefresh: 'Actualiser',
      crowdApprove: '+1 Approuver',
      crowdReject: '-1 Rejeter',
      crowdEmpty: 'Aucune contribution en attente.',
      signOut: 'Déconnexion',
      signedOutToast: 'Compte déconnecté',
      signedInToast: 'Connexion réussie',
      clearLocalOnSignOut: 'Effacer les progrès locaux sur ce navigateur',
      dashboard: 'Tableau de bord',
      accountFor: 'Compte de ',
      guestTooltip: 'Se connecter ou synchroniser les progrès (facultatif)',
      recoveryPrivacyNote: 'Nous ne collectons pas d’adresse e-mail. Ce code est affiché une seule fois : c’est le seul moyen de réinitialiser votre mot de passe.',
      totpLabel: 'Code 2FA (si activé, 6 chiffres)',
      sessionHint: 'Session de 30 jours enregistrée dans ce navigateur.',
      signingIn: 'Connexion…',
      tooManyRequests: 'Trop de requêtes. Réessayez bientôt.',
      invalidCredentials: 'Identifiants invalides.',
      loginFailed: 'Impossible de se connecter.',
      verifying: 'Vérification…',
      invalidCode: 'Code invalide.',
      accountCreated: 'Compte créé. Vous pouvez maintenant vous connecter.',
      leagueHeading: 'Ligue d’apprentissage',
      metalCopper: 'Cuivre',
      metalBronze: 'Bronze',
      metalSilver: 'Argent',
      metalGold: 'Or',
      metalPlatinum: 'Platine',
      metalEmerald: 'Émeraude',
      pts: 'pts',
      leagueHint: 'Palier suivant tous les 25 pts (leçons et tests ≥ 95 %).',
      levels: 'niveaux',
      autoSyncActive: 'Synchro auto active',
      resetSyncAdmin: 'Réinit. synchro (Admin)',
      syncSaving: 'Synchronisation…',
      syncSaved: 'Progrès enregistrés dans le cloud.',
      syncRestoring: 'Restauration…',
      syncRestored: 'Progrès restaurés depuis le cloud. Rechargez la page.',
      syncConflict: 'Les progrès cloud ont changé. Synchro en pause. Les progrès locaux sont conservés.',
      syncUnreachable: 'Serveur de synchronisation inaccessible. Le mode invité local et la sauvegarde JSON restent disponibles.',
      resetSyncConfirm: 'Effacer tous les progrès synchronisés dans le cloud et locaux sur ce navigateur ?',
      syncResetting: 'Réinitialisation…',
      syncResetDone: 'Progrès cloud et locaux effacés.',
      privateAccount: 'Espace privé',
      leaderboards: 'Classements',
      tier1: 'Apprenti',
      tier2: 'Explorateur',
      tier3: 'Relecteur',
      tier4: 'Mentor',
      tier5: 'Maître',
    },
    es: {
      suggest: "Sugerir contraseña",
      show: "Mostrar",
      hide: "Ocultar",
      chars: "caracteres",
      upper: "Mayúscula",
      lower: "Minúscula",
      digit: "Número",
      special: "Símbolo",
      mismatch: "Las contraseñas no coinciden.",
      taken: "Usuario en uso.",
      capacity: "Registro cerrado temporalmente.",
      retry: "Inténtalo más tarde.",
      invalid: "Usuario no válido.",
      lastUsed: "Último uso",
      never: "Nunca",
      titleGuest: 'Cuenta de Poliglotta',
      titleProfile: 'Perfil de cuenta',
      close: 'Cerrar',
      tabLogin: 'Acceder',
      tabRegister: 'Registrarse',
      username: 'Usuario',
      password: 'Contraseña',
      confirmPassword: 'Confirmar contraseña',
      newPassword: 'Nueva contraseña',
      forgotPassword: '¿Olvidaste tu contraseña?',
      submitLogin: 'Iniciar sesión',
      submitRegister: 'Crear cuenta',
      submitRecover: 'Recuperar cuenta',
      recoveryHeading: 'Guarda tu código de recuperación',
      recoveryCode: 'Código de recuperación',
      copy: 'Copiar',
      copied: '¡Copiado!',
      recoveryDone: 'Lo guardé, continuar',
      syncHeading: 'Sincronización en la nube',
      syncNow: 'Sincronizar ahora',
      syncRestore: 'Restaurar desde la nube',
      crowdHeading: 'Votos de la comunidad',
      crowdRefresh: 'Actualizar',
      crowdApprove: '+1 Aprobar',
      crowdReject: '-1 Rechazar',
      crowdEmpty: 'No hay contribuciones pendientes.',
      signOut: 'Cerrar sesión',
      signedOutToast: 'Sesión cerrada',
      signedInToast: 'Sesión iniciada',
      clearLocalOnSignOut: 'Borrar el progreso local en este navegador',
      dashboard: 'Panel',
      accountFor: 'Cuenta de ',
      guestTooltip: 'Inicia sesión o sincroniza el progreso (opcional)',
      recoveryPrivacyNote: 'No recopilamos correos electrónicos. Este código se muestra una sola vez y es la única forma de recuperar tu contraseña.',
      totpLabel: 'Código 2FA (si está activo, 6 dígitos)',
      sessionHint: 'Sesión de 30 días guardada en este navegador.',
      signingIn: 'Iniciando sesión…',
      tooManyRequests: 'Demasiadas solicitudes. Inténtalo de nuevo en breve.',
      invalidCredentials: 'Credenciales no válidas.',
      loginFailed: 'No se pudo iniciar sesión.',
      verifying: 'Verificando…',
      invalidCode: 'Código no válido.',
      accountCreated: 'Cuenta creada. Ya puedes iniciar sesión.',
      leagueHeading: 'Liga de aprendizaje',
      metalCopper: 'Cobre',
      metalBronze: 'Bronce',
      metalSilver: 'Plata',
      metalGold: 'Oro',
      metalPlatinum: 'Platino',
      metalEmerald: 'Esmeralda',
      pts: 'pts',
      leagueHint: 'Siguiente nivel cada 25 pts (lecciones y pruebas ≥ 95 %).',
      levels: 'niveles',
      autoSyncActive: 'Sincronización auto activa',
      resetSyncAdmin: 'Reiniciar sync (Admin)',
      syncSaving: 'Sincronizando…',
      syncSaved: 'Progreso guardado en la nube.',
      syncRestoring: 'Restaurando…',
      syncRestored: 'Progreso restaurado desde la nube. Recarga la página.',
      syncConflict: 'El progreso en la nube cambió. Sincronización en pausa. Se conserva el progreso local.',
      syncUnreachable: 'Servidor de sincronización no disponible. El modo invitado local y la copia JSON siguen disponibles.',
      resetSyncConfirm: '¿Borrar todo el progreso sincronizado en la nube y local en este navegador?',
      syncResetting: 'Restableciendo…',
      syncResetDone: 'Progreso en la nube y local borrado.',
      privateAccount: 'Área privada',
      leaderboards: 'Clasificaciones',
      tier1: 'Aprendiz',
      tier2: 'Explorador',
      tier3: 'Revisor',
      tier4: 'Mentor',
      tier5: 'Maestro',
    },
    de: {
      suggest: "Passwort vorschlagen",
      show: "Anzeigen",
      hide: "Verbergen",
      chars: "Zeichen",
      upper: "Großbuchstabe",
      lower: "Kleinbuchstabe",
      digit: "Zahl",
      special: "Sonderzeichen",
      mismatch: "Passwörter stimmen nicht überein.",
      taken: "Benutzername vergeben.",
      capacity: "Registrierung vorübergehend geschlossen.",
      retry: "Später erneut versuchen.",
      invalid: "Ungültiger Benutzername.",
      lastUsed: "Zuletzt verwendet",
      never: "Nie",
      titleGuest: 'Poliglotta-Konto',
      titleProfile: 'Kontoprofil',
      close: 'Schließen',
      tabLogin: 'Anmelden',
      tabRegister: 'Registrieren',
      username: 'Benutzername',
      password: 'Passwort',
      confirmPassword: 'Passwort bestätigen',
      newPassword: 'Neues Passwort',
      forgotPassword: 'Passwort vergessen?',
      submitLogin: 'Anmelden',
      submitRegister: 'Konto erstellen',
      submitRecover: 'Konto wiederherstellen',
      recoveryHeading: 'Wiederherstellungscode speichern',
      recoveryCode: 'Wiederherstellungscode',
      copy: 'Kopieren',
      copied: 'Kopiert!',
      recoveryDone: 'Gespeichert, weiter',
      syncHeading: 'Cloud-Synchronisierung',
      syncNow: 'Jetzt synchronisieren',
      syncRestore: 'Aus Cloud wiederherstellen',
      crowdHeading: 'Community-Abstimmungen',
      crowdRefresh: 'Aktualisieren',
      crowdApprove: '+1 Zustimmen',
      crowdReject: '-1 Ablehnen',
      crowdEmpty: 'Keine ausstehenden Beiträge.',
      signOut: 'Abmelden',
      signedOutToast: 'Konto abgemeldet',
      signedInToast: 'Angemeldet',
      clearLocalOnSignOut: 'Lokalen Fortschritt in diesem Browser löschen',
      dashboard: 'Dashboard',
      accountFor: 'Konto von ',
      guestTooltip: 'Anmelden oder Fortschritt synchronisieren (optional)',
      recoveryPrivacyNote: 'Wir erfassen keine E-Mail-Adressen. Dieser Code wird nur einmal angezeigt und ist die einzige Möglichkeit, dein Passwort wiederherzustellen.',
      totpLabel: '2FA-Code (falls aktiv, 6 Ziffern)',
      sessionHint: '30-Tage-Sitzung in diesem Browser gespeichert.',
      signingIn: 'Anmeldung…',
      tooManyRequests: 'Zu viele Anfragen. Bitte versuche es gleich noch einmal.',
      invalidCredentials: 'Ungültige Zugangsdaten.',
      loginFailed: 'Anmeldung fehlgeschlagen.',
      verifying: 'Überprüfung…',
      invalidCode: 'Ungültiger Code.',
      accountCreated: 'Konto erstellt. Du kannst dich jetzt anmelden.',
      leagueHeading: 'Lernliga',
      metalCopper: 'Kupfer',
      metalBronze: 'Bronze',
      metalSilver: 'Silber',
      metalGold: 'Gold',
      metalPlatinum: 'Platin',
      metalEmerald: 'Smaragd',
      pts: 'Pkt',
      leagueHint: 'Nächste Stufe alle 25 Pkt (Lektionen & Tests ≥ 95 %).',
      levels: 'Stufen',
      autoSyncActive: 'Auto-Sync aktiv',
      resetSyncAdmin: 'Sync zurücksetzen (Admin)',
      syncSaving: 'Synchronisierung…',
      syncSaved: 'Fortschritt in der Cloud gespeichert.',
      syncRestoring: 'Wiederherstellung…',
      syncRestored: 'Fortschritt aus der Cloud wiederhergestellt. Seite neu laden.',
      syncConflict: 'Cloud-Fortschritt wurde geändert. Sync pausiert. Lokaler Fortschritt bleibt erhalten.',
      syncUnreachable: 'Sync-Server derzeit nicht erreichbar. Lokaler Gastmodus und JSON-Backup bleiben verfügbar.',
      resetSyncConfirm: 'Alle in der Cloud synchronisierten und lokalen Fortschritte in diesem Browser löschen?',
      syncResetting: 'Zurücksetzen…',
      syncResetDone: 'Cloud- und lokaler Fortschritt gelöscht.',
      privateAccount: 'Privater Bereich',
      leaderboards: 'Ranglisten',
      tier1: 'Lehrling',
      tier2: 'Entdecker',
      tier3: 'Prüfer',
      tier4: 'Mentor',
      tier5: 'Meister',
    },
    pt: {
      suggest: "Sugerir senha",
      show: "Mostrar",
      hide: "Ocultar",
      chars: "caracteres",
      upper: "Maiúscula",
      lower: "Minúscula",
      digit: "Número",
      special: "Símbolo",
      mismatch: "As senhas não coincidem.",
      taken: "Nome em uso.",
      capacity: "Registos temporariamente encerrados.",
      retry: "Tente mais tarde.",
      invalid: "Nome inválido.",
      lastUsed: "Última utilização",
      never: "Nunca",
      titleGuest: 'Conta Poliglotta',
      titleProfile: 'Perfil da conta',
      close: 'Fechar',
      tabLogin: 'Entrar',
      tabRegister: 'Registrar',
      username: 'Usuário',
      password: 'Senha',
      confirmPassword: 'Confirmar senha',
      newPassword: 'Nova senha',
      forgotPassword: 'Esqueceu sua senha?',
      submitLogin: 'Entrar',
      submitRegister: 'Criar conta',
      submitRecover: 'Recuperar conta',
      recoveryHeading: 'Salve seu código de recuperação',
      recoveryCode: 'Código de recuperação',
      copy: 'Copiar',
      copied: 'Copiado!',
      recoveryDone: 'Salvei, continuar',
      syncHeading: 'Sincronização na nuvem',
      syncNow: 'Sincronizar agora',
      syncRestore: 'Restaurar da nuvem',
      crowdHeading: 'Votos da comunidade',
      crowdRefresh: 'Atualizar',
      crowdApprove: '+1 Aprovar',
      crowdReject: '-1 Rejeitar',
      crowdEmpty: 'Nenhuma contribuição pendente.',
      signOut: 'Sair',
      signedOutToast: 'Conta desconectada',
      signedInToast: 'Sessão iniciada',
      clearLocalOnSignOut: 'Limpar progresso local neste navegador',
      dashboard: 'Painel',
      accountFor: 'Conta de ',
      guestTooltip: 'Entrar ou sincronizar progresso (opcional)',
      recoveryPrivacyNote: 'Não recolhemos endereços de e-mail. Este código é mostrado apenas uma vez e é a única forma de recuperar a senha.',
      totpLabel: 'Código 2FA (se ativo, 6 dígitos)',
      sessionHint: 'Sessão de 30 dias guardada neste navegador.',
      signingIn: 'A entrar…',
      tooManyRequests: 'Demasiados pedidos. Tente novamente em breve.',
      invalidCredentials: 'Credenciais inválidas.',
      loginFailed: 'Não foi possível entrar.',
      verifying: 'A verificar…',
      invalidCode: 'Código inválido.',
      accountCreated: 'Conta criada. Já pode entrar.',
      leagueHeading: 'Liga de aprendizagem',
      metalCopper: 'Cobre',
      metalBronze: 'Bronze',
      metalSilver: 'Prata',
      metalGold: 'Ouro',
      metalPlatinum: 'Platina',
      metalEmerald: 'Esmeralda',
      pts: 'pts',
      leagueHint: 'Próximo grau a cada 25 pts (lições e testes ≥ 95%).',
      levels: 'níveis',
      autoSyncActive: 'Sincronização auto ativa',
      resetSyncAdmin: 'Repor sync (Admin)',
      syncSaving: 'A sincronizar…',
      syncSaved: 'Progresso guardado na nuvem.',
      syncRestoring: 'A restaurar…',
      syncRestored: 'Progresso restaurado da nuvem. Recarregue a página.',
      syncConflict: 'O progresso na nuvem mudou. Sincronização em pausa. O progresso local foi preservado.',
      syncUnreachable: 'Servidor de sincronização indisponível. O modo convidado local e a cópia JSON continuam disponíveis.',
      resetSyncConfirm: 'Limpar todo o progresso sincronizado na nuvem e local neste navegador?',
      syncResetting: 'A limpar…',
      syncResetDone: 'Progresso na nuvem e local limpo.',
      privateAccount: 'Área privada',
      leaderboards: 'Classificações',
      tier1: 'Aprendiz',
      tier2: 'Explorador',
      tier3: 'Revisor',
      tier4: 'Mentor',
      tier5: 'Mestre',
    },
    nl: {
      suggest: "Wachtwoord voorstellen",
      show: "Tonen",
      hide: "Verbergen",
      chars: "tekens",
      upper: "Hoofdletter",
      lower: "Kleine letter",
      digit: "Cijfer",
      special: "Symbool",
      mismatch: "Wachtwoorden verschillen.",
      taken: "Naam in gebruik.",
      capacity: "Registratie tijdelijk gesloten.",
      retry: "Probeer het later opnieuw.",
      invalid: "Ongeldige gebruikersnaam.",
      lastUsed: "Laatst gebruikt",
      never: "Nooit",
      titleGuest: 'Poliglotta-account',
      titleProfile: 'Accountprofiel',
      close: 'Sluiten',
      tabLogin: 'Inloggen',
      tabRegister: 'Registreren',
      username: 'Gebruikersnaam',
      password: 'Wachtwoord',
      confirmPassword: 'Wachtwoord bevestigen',
      newPassword: 'Nieuw wachtwoord',
      forgotPassword: 'Wachtwoord vergeten?',
      submitLogin: 'Inloggen',
      submitRegister: 'Account aanmaken',
      submitRecover: 'Account herstellen',
      recoveryHeading: 'Bewaar je herstelcode',
      recoveryCode: 'Herstelcode',
      copy: 'Kopiëren',
      copied: 'Gekopieerd!',
      recoveryDone: 'Opgeslagen, doorgaan',
      syncHeading: 'Cloudsynchronisatie',
      syncNow: 'Nu synchroniseren',
      syncRestore: 'Herstellen uit cloud',
      crowdHeading: 'Communitystemmen',
      crowdRefresh: 'Vernieuwen',
      crowdApprove: '+1 Goedkeuren',
      crowdReject: '-1 Afwijzen',
      crowdEmpty: 'Geen openstaande bijdragen.',
      signOut: 'Uitloggen',
      signedOutToast: 'Account uitgelogd',
      signedInToast: 'Ingelogd',
      clearLocalOnSignOut: 'Lokale voortgang in deze browser wissen',
      dashboard: 'Dashboard',
      accountFor: 'Account voor ',
      guestTooltip: 'Inloggen of voortgang synchroniseren (optioneel)',
      recoveryPrivacyNote: 'We verzamelen geen e-mailadressen. Deze code wordt één keer getoond en is de enige manier om je wachtwoord te herstellen.',
      totpLabel: '2FA-code (indien actief, 6 cijfers)',
      sessionHint: 'Sessie van 30 dagen opgeslagen in deze browser.',
      signingIn: 'Inloggen…',
      tooManyRequests: 'Te veel verzoeken. Probeer het zo opnieuw.',
      invalidCredentials: 'Ongeldige inloggegevens.',
      loginFailed: 'Kan niet inloggen.',
      verifying: 'Controleren…',
      invalidCode: 'Ongeldige code.',
      accountCreated: 'Account aangemaakt. Je kunt nu inloggen.',
      leagueHeading: 'Leercompetitie',
      metalCopper: 'Koper',
      metalBronze: 'Brons',
      metalSilver: 'Zilver',
      metalGold: 'Goud',
      metalPlatinum: 'Platina',
      metalEmerald: 'Smaragd',
      pts: 'ptn',
      leagueHint: 'Volgende graad elke 25 ptn (lessen en toetsen ≥ 95%).',
      levels: 'niveaus',
      autoSyncActive: 'Auto-sync actief',
      resetSyncAdmin: 'Sync resetten (Admin)',
      syncSaving: 'Synchroniseren…',
      syncSaved: 'Voortgang opgeslagen in cloud.',
      syncRestoring: 'Herstellen…',
      syncRestored: 'Voortgang hersteld uit cloud. Herlaad de pagina.',
      syncConflict: 'Cloudvoortgang gewijzigd. Sync gepauzeerd. Lokale voortgang blijft behouden.',
      syncUnreachable: 'Sync-server momenteel onbereikbaar. Gastmodus en JSON-back-up blijven beschikbaar.',
      resetSyncConfirm: 'Alle in de cloud gesynchroniseerde en lokale voortgang in deze browser wissen?',
      syncResetting: 'Wissen…',
      syncResetDone: 'Cloud- en lokale voortgang gewist.',
      privateAccount: 'Privéomgeving',
      leaderboards: 'Ranglijsten',
      tier1: 'Leerling',
      tier2: 'Ontdekker',
      tier3: 'Beoordelaar',
      tier4: 'Mentor',
      tier5: 'Meester',
    },
    pl: {
      suggest: "Zaproponuj hasło",
      show: "Pokaż",
      hide: "Ukryj",
      chars: "znaków",
      upper: "Wielka litera",
      lower: "Mała litera",
      digit: "Cyfra",
      special: "Symbol",
      mismatch: "Hasła się różnią.",
      taken: "Nazwa zajęta.",
      capacity: "Rejestracja tymczasowo zamknięta.",
      retry: "Spróbuj później.",
      invalid: "Nieprawidłowa nazwa.",
      lastUsed: "Ostatnie użycie",
      never: "Nigdy",
      titleGuest: 'Konto Poliglotta',
      titleProfile: 'Profil konta',
      close: 'Zamknij',
      tabLogin: 'Logowanie',
      tabRegister: 'Rejestracja',
      username: 'Nazwa użytkownika',
      password: 'Hasło',
      confirmPassword: 'Potwierdź hasło',
      newPassword: 'Nowe hasło',
      forgotPassword: 'Nie pamiętasz hasła?',
      submitLogin: 'Zaloguj się',
      submitRegister: 'Utwórz konto',
      submitRecover: 'Odzyskaj konto',
      recoveryHeading: 'Zapisz swój kod odzyskiwania',
      recoveryCode: 'Kod odzyskiwania',
      copy: 'Kopiuj',
      copied: 'Skopiowano!',
      recoveryDone: 'Zapisano, dalej',
      syncHeading: 'Synchronizacja w chmurze',
      syncNow: 'Synchronizuj teraz',
      syncRestore: 'Przywróć z chmury',
      crowdHeading: 'Głosy społeczności',
      crowdRefresh: 'Odśwież',
      crowdApprove: '+1 Zatwierdź',
      crowdReject: '-1 Odrzuć',
      crowdEmpty: 'Brak oczekujących zgłoszeń.',
      signOut: 'Wyloguj się',
      signedOutToast: 'Wylogowano z konta',
      signedInToast: 'Zalogowano',
      clearLocalOnSignOut: 'Wyczyść lokalne postępy w tej przeglądarce',
      dashboard: 'Panel',
      accountFor: 'Konto użytkownika ',
      guestTooltip: 'Zaloguj się lub zsynchronizuj postępy (opcjonalnie)',
      recoveryPrivacyNote: 'Nie zbieramy adresów e-mail. Ten kod jest wyświetlany tylko raz i jest jedynym sposobem na odzyskanie hasła.',
      totpLabel: 'Kod 2FA (jeśli aktywny, 6 cyfr)',
      sessionHint: '30-dniowa sesja zapisana w tej przeglądarce.',
      signingIn: 'Logowanie…',
      tooManyRequests: 'Zbyt wiele żądań. Spróbuj ponownie za chwilę.',
      invalidCredentials: 'Nieprawidłowe dane logowania.',
      loginFailed: 'Nie można się zalogować.',
      verifying: 'Weryfikacja…',
      invalidCode: 'Nieprawidłowy kod.',
      accountCreated: 'Konto utworzone. Możesz się teraz zalogować.',
      leagueHeading: 'Liga nauki',
      metalCopper: 'Miedź',
      metalBronze: 'Brąz',
      metalSilver: 'Srebro',
      metalGold: 'Złoto',
      metalPlatinum: 'Platyna',
      metalEmerald: 'Szmaragd',
      pts: 'pkt',
      leagueHint: 'Kolejny stopień co 25 pkt (lekcje i testy ≥ 95%).',
      levels: 'poziomy',
      autoSyncActive: 'Auto-sync aktywny',
      resetSyncAdmin: 'Resetuj sync (Admin)',
      syncSaving: 'Synchronizacja…',
      syncSaved: 'Postępy zapisane w chmurze.',
      syncRestoring: 'Przywracanie…',
      syncRestored: 'Postępy przywrócone z chmury. Odśwież stronę.',
      syncConflict: 'Postępy w chmurze zmieniły się. Synchronizacja wstrzymana. Lokalne postępy zachowano.',
      syncUnreachable: 'Serwer synchronizacji jest niedostępny. Tryb gościa i kopia JSON pozostają dostępne.',
      resetSyncConfirm: 'Wyczyścić wszystkie postępy z chmury i lokalne w tej przeglądarce?',
      syncResetting: 'Czyszczenie…',
      syncResetDone: 'Postępy w chmurze i lokalne wyczyszczone.',
      privateAccount: 'Strefa prywatna',
      leaderboards: 'Rankingi',
      tier1: 'Uczeń',
      tier2: 'Odkrywca',
      tier3: 'Recenzent',
      tier4: 'Mentor',
      tier5: 'Mistrz',
    },
    ru: {
      suggest: "Предложить пароль",
      show: "Показать",
      hide: "Скрыть",
      chars: "символов",
      upper: "Заглавная",
      lower: "Строчная",
      digit: "Цифра",
      special: "Спецсимвол",
      mismatch: "Пароли не совпадают.",
      taken: "Имя занято.",
      capacity: "Регистрация временно закрыта.",
      retry: "Попробуйте позже.",
      invalid: "Недопустимое имя.",
      lastUsed: "Последнее использование",
      never: "Никогда",
      titleGuest: 'Аккаунт Poliglotta',
      titleProfile: 'Профиль аккаунта',
      close: 'Закрыть',
      tabLogin: 'Вход',
      tabRegister: 'Регистрация',
      username: 'Имя пользователя',
      password: 'Пароль',
      confirmPassword: 'Подтвердите пароль',
      newPassword: 'Новый пароль',
      forgotPassword: 'Забыли пароль?',
      submitLogin: 'Войти',
      submitRegister: 'Создать аккаунт',
      submitRecover: 'Восстановить аккаунт',
      recoveryHeading: 'Сохраните код восстановления',
      recoveryCode: 'Код восстановления',
      copy: 'Копировать',
      copied: 'Скопировано!',
      recoveryDone: 'Сохранено, продолжить',
      syncHeading: 'Облачная синхронизация',
      syncNow: 'Синхронизировать',
      syncRestore: 'Восстановить из облака',
      crowdHeading: 'Голоса сообщества',
      crowdRefresh: 'Обновить',
      crowdApprove: '+1 Одобрить',
      crowdReject: '-1 Отклонить',
      crowdEmpty: 'Нет ожидающих материалов.',
      signOut: 'Выйти',
      signedOutToast: 'Вы вышли из аккаунта',
      signedInToast: 'Вход выполнен',
      clearLocalOnSignOut: 'Очистить локальный прогресс в этом браузере',
      dashboard: 'Панель',
      accountFor: 'Аккаунт ',
      guestTooltip: 'Войти или синхронизировать прогресс (необязательно)',
      recoveryPrivacyNote: 'Мы не собираем адреса электронной почты. Этот код показывается один раз и является единственным способом восстановить пароль.',
      totpLabel: 'Код 2FA (если включен, 6 цифр)',
      sessionHint: 'Сеанс на 30 дней сохраняется в этом браузере.',
      signingIn: 'Вход…',
      tooManyRequests: 'Слишком много запросов. Повторите попытку позже.',
      invalidCredentials: 'Неверные учетные данные.',
      loginFailed: 'Не удалось войти.',
      verifying: 'Проверка…',
      invalidCode: 'Неверный код.',
      accountCreated: 'Аккаунт создан. Теперь можно войти.',
      leagueHeading: 'Лига обучения',
      metalCopper: 'Медь',
      metalBronze: 'Бронза',
      metalSilver: 'Серебро',
      metalGold: 'Золото',
      metalPlatinum: 'Платина',
      metalEmerald: 'Изумруд',
      pts: 'баллов',
      leagueHint: 'Новый ранг каждые 25 баллов (уроки и тесты ≥ 95%).',
      levels: 'уровней',
      autoSyncActive: 'Автосинхронизация активна',
      resetSyncAdmin: 'Сброс sync (Admin)',
      syncSaving: 'Синхронизация…',
      syncSaved: 'Прогресс сохранен в облаке.',
      syncRestoring: 'Восстановление…',
      syncRestored: 'Прогресс восстановлен из облака. Перезагрузите страницу.',
      syncConflict: 'Прогресс в облаке изменился. Синхронизация приостановлена. Локальный прогресс сохранен.',
      syncUnreachable: 'Сервер синхронизации недоступен. Гостевой режим и резервная копия JSON доступны.',
      resetSyncConfirm: 'Очистить весь облачный и локальный прогресс в этом браузере?',
      syncResetting: 'Сброс…',
      syncResetDone: 'Облачный и локальный прогресс очищен.',
      privateAccount: 'Личный кабинет',
      leaderboards: 'Рейтинги',
      tier1: 'Ученик',
      tier2: 'Исследователь',
      tier3: 'Рецензент',
      tier4: 'Наставник',
      tier5: 'Мастер',
    },
    tr: {
      suggest: "Şifre öner",
      show: "Göster",
      hide: "Gizle",
      chars: "karakter",
      upper: "Büyük harf",
      lower: "Küçük harf",
      digit: "Sayı",
      special: "Simge",
      mismatch: "Şifreler uyuşmuyor.",
      taken: "Kullanıcı adı alınmış.",
      capacity: "Kayıt geçici olarak kapalı.",
      retry: "Daha sonra tekrar deneyin.",
      invalid: "Geçersiz kullanıcı adı.",
      lastUsed: "Son kullanım",
      never: "Hiç",
      titleGuest: 'Poliglotta Hesabı',
      titleProfile: 'Hesap profili',
      close: 'Kapat',
      tabLogin: 'Giriş',
      tabRegister: 'Kayıt ol',
      username: 'Kullanıcı adı',
      password: 'Şifre',
      confirmPassword: 'Şifreyi onayla',
      newPassword: 'Yeni şifre',
      forgotPassword: 'Şifreni mi unuttun?',
      submitLogin: 'Giriş yap',
      submitRegister: 'Hesap oluştur',
      submitRecover: 'Hesabı kurtar',
      recoveryHeading: 'Kurtarma kodunu kaydet',
      recoveryCode: 'Kurtarma kodu',
      copy: 'Kopyala',
      copied: 'Kopyalandı!',
      recoveryDone: 'Kaydettim, devam et',
      syncHeading: 'Bulut senkronizasyonu',
      syncNow: 'Şimdi eşitle',
      syncRestore: 'Buluttan geri yükle',
      crowdHeading: 'Topluluk oyları',
      crowdRefresh: 'Yenile',
      crowdApprove: '+1 Onayla',
      crowdReject: '-1 Reddet',
      crowdEmpty: 'Bekleyen katkı yok.',
      signOut: 'Çıkış yap',
      signedOutToast: 'Oturum kapatıldı',
      signedInToast: 'Giriş yapıldı',
      clearLocalOnSignOut: 'Bu tarayıcıdaki yerel ilerlemeyi temizle',
      dashboard: 'Panel',
      accountFor: 'Hesap: ',
      guestTooltip: 'Giriş yapın veya ilerlemeyi eşitleyin (isteğe bağlı)',
      recoveryPrivacyNote: 'E-posta adresi toplamıyoruz. Bu kod yalnızca bir kez gösterilir ve şifrenizi kurtarmanın tek yoludur.',
      totpLabel: '2FA kodu (etkinse, 6 hane)',
      sessionHint: 'Bu tarayıcıda 30 günlük oturum saklanır.',
      signingIn: 'Giriş yapılıyor…',
      tooManyRequests: 'Çok fazla istek. Lütfen biraz sonra tekrar deneyin.',
      invalidCredentials: 'Geçersiz kimlik bilgileri.',
      loginFailed: 'Giriş yapılamadı.',
      verifying: 'Doğrulanıyor…',
      invalidCode: 'Geçersiz kod.',
      accountCreated: 'Hesap oluşturuldu. Şimdi giriş yapabilirsiniz.',
      leagueHeading: 'Öğrenme ligi',
      metalCopper: 'Bakır',
      metalBronze: 'Bronz',
      metalSilver: 'Gümüş',
      metalGold: 'Altın',
      metalPlatinum: 'Platin',
      metalEmerald: 'Zümrüt',
      pts: 'puan',
      leagueHint: 'Her 25 puanda bir sonraki derece (dersler ve testler ≥ %95).',
      levels: 'seviye',
      autoSyncActive: 'Otomatik eşitleme etkin',
      resetSyncAdmin: 'Sync sıfırla (Admin)',
      syncSaving: 'Eşitleniyor…',
      syncSaved: 'İlerleme buluta kaydedildi.',
      syncRestoring: 'Geri yükleniyor…',
      syncRestored: 'İlerleme buluttan geri yüklendi. Sayfayı yenileyin.',
      syncConflict: 'Bulut ilerlemesi değişti. Eşitleme duraklatıldı. Yerel ilerleme korundu.',
      syncUnreachable: 'Eşitleme sunucusuna ulaşılamıyor. Yerel misafir modu ve JSON yedekleme kullanılabilir.',
      resetSyncConfirm: 'Bu tarayıcıdaki tüm bulut ve yerel ilerlemeler temizlensin mi?',
      syncResetting: 'Sıfırlanıyor…',
      syncResetDone: 'Bulut ve yerel ilerleme temizlendi.',
      privateAccount: 'Özel hesap',
      leaderboards: 'Sıralamalar',
      tier1: 'Çırak',
      tier2: 'Kâşif',
      tier3: 'İnceleyici',
      tier4: 'Mentor',
      tier5: 'Usta',
    },
    ar: {
      suggest: "اقتراح كلمة مرور",
      show: "إظهار",
      hide: "إخفاء",
      chars: "حرفًا",
      upper: "حرف كبير",
      lower: "حرف صغير",
      digit: "رقم",
      special: "رمز",
      mismatch: "كلمتا المرور غير متطابقتين.",
      taken: "اسم المستخدم محجوز.",
      capacity: "التسجيل مغلق مؤقتًا.",
      retry: "حاول لاحقًا.",
      invalid: "اسم المستخدم غير صالح.",
      lastUsed: "آخر استخدام",
      never: "أبدًا",
      titleGuest: 'حساب Poliglotta',
      titleProfile: 'ملف الحساب',
      close: 'إغلاق',
      tabLogin: 'تسجيل الدخول',
      tabRegister: 'إنشاء حساب',
      username: 'اسم المستخدم',
      password: 'كلمة المرور',
      confirmPassword: 'تأكيد كلمة المرور',
      newPassword: 'كلمة مرور جديدة',
      forgotPassword: 'هل نسيت كلمة المرور؟',
      submitLogin: 'تسجيل الدخول',
      submitRegister: 'إنشاء حساب',
      submitRecover: 'استعادة الحساب',
      recoveryHeading: 'احفظ رمز الاسترداد الخاص بك',
      recoveryCode: 'رمز الاسترداد',
      copy: 'نسخ',
      copied: 'تم النسخ!',
      recoveryDone: 'تم الحفظ، متابعة',
      syncHeading: 'المزامنة السحابية',
      syncNow: 'مزامنة الآن',
      syncRestore: 'استعادة من السحابة',
      crowdHeading: 'تصويت المجتمع',
      crowdRefresh: 'تحديث',
      crowdApprove: '+1 موافقة',
      crowdReject: '-1 رفض',
      crowdEmpty: 'لا توجد مساهمات معلّقة.',
      signOut: 'تسجيل الخروج',
      signedOutToast: 'تم تسجيل الخروج',
      signedInToast: 'تم تسجيل الدخول',
      clearLocalOnSignOut: 'مسح التقدم المحلي في هذا المتصفح',
      dashboard: 'لوحة التحكم',
      accountFor: 'حساب ',
      guestTooltip: 'سجّل الدخول أو زامن التقدم (اختياري)',
      recoveryPrivacyNote: 'نحن لا نجمع عناوين البريد الإلكتروني. يظهر هذا الرمز مرة واحدة فقط وهو الطريقة الوحيدة لاستعادة كلمة المرور.',
      totpLabel: 'رمز 2FA (إذا كان مفعّلًا، 6 أرقام)',
      sessionHint: 'جلسة لمدة 30 يومًا محفوظة في هذا المتصفح.',
      signingIn: 'جارٍ تسجيل الدخول…',
      tooManyRequests: 'طلبات كثيرة جدًا. حاول مرة أخرى قريبًا.',
      invalidCredentials: 'بيانات الدخول غير صالحة.',
      loginFailed: 'تعذر تسجيل الدخول.',
      verifying: 'جارٍ التحقق…',
      invalidCode: 'رمز غير صالح.',
      accountCreated: 'تم إنشاء الحساب. يمكنك تسجيل الدخول الآن.',
      leagueHeading: 'دوري التعلم',
      metalCopper: 'نحاس',
      metalBronze: 'برونز',
      metalSilver: 'فضة',
      metalGold: 'ذهب',
      metalPlatinum: 'بلاتين',
      metalEmerald: 'زمرد',
      pts: 'نقطة',
      leagueHint: 'الدرجة التالية كل 25 نقطة (الدروس والاختبارات ≥ 95%).',
      levels: 'مستويات',
      autoSyncActive: 'المزامنة التلقائية نشطة',
      resetSyncAdmin: 'إعادة ضبط المزامنة (Admin)',
      syncSaving: 'جارٍ المزامنة…',
      syncSaved: 'تم حفظ التقدم في السحابة.',
      syncRestoring: 'جارٍ الاستعادة…',
      syncRestored: 'تمت استعادة التقدم من السحابة. أعد تحميل الصفحة.',
      syncConflict: 'تغيّر التقدم السحابي. توقفت المزامنة مؤقتًا مع الاحتفاظ بالتقدم المحلي.',
      syncUnreachable: 'خادم المزامنة غير متاح حاليًا. يظل وضع الضيف المحلي والنسخ الاحتياطي JSON متاحَين.',
      resetSyncConfirm: 'هل تريد مسح جميع بيانات التقدم السحابية والمحلية على هذا المتصفح؟',
      syncResetting: 'جارٍ المسح…',
      syncResetDone: 'تم مسح التقدم السحابي والمحلي.',
      privateAccount: 'الحساب الخاص',
      leaderboards: 'لوحات المتصدرين',
      tier1: 'متدرب',
      tier2: 'مستكشف',
      tier3: 'مراجع',
      tier4: 'مرشد',
      tier5: 'خبير',
    },
    hi: {
      suggest: "पासवर्ड सुझाएँ",
      show: "दिखाएँ",
      hide: "छिपाएँ",
      chars: "अक्षर",
      upper: "बड़ा अक्षर",
      lower: "छोटा अक्षर",
      digit: "अंक",
      special: "चिह्न",
      mismatch: "पासवर्ड मेल नहीं खाते।",
      taken: "नाम पहले से उपयोग में है।",
      capacity: "पंजीकरण अस्थायी रूप से बंद है।",
      retry: "बाद में प्रयास करें।",
      invalid: "अमान्य नाम।",
      lastUsed: "अंतिम उपयोग",
      never: "कभी नहीं",
      titleGuest: 'Poliglotta खाता',
      titleProfile: 'खाता प्रोफ़ाइल',
      close: 'बंद करें',
      tabLogin: 'लॉगिन',
      tabRegister: 'पंजीकरण',
      username: 'उपयोगकर्ता नाम',
      password: 'पासवर्ड',
      confirmPassword: 'पासवर्ड की पुष्टि करें',
      newPassword: 'नया पासवर्ड',
      forgotPassword: 'पासवर्ड भूल गए?',
      submitLogin: 'साइन इन',
      submitRegister: 'खाता बनाएँ',
      submitRecover: 'खाता पुनर्प्राप्त करें',
      recoveryHeading: 'अपना रिकवरी कोड सहेजें',
      recoveryCode: 'रिकवरी कोड',
      copy: 'कॉपी करें',
      copied: 'कॉपी हो गया!',
      recoveryDone: 'सहेज लिया, जारी रखें',
      syncHeading: 'क्लाउड सिंक',
      syncNow: 'अभी सिंक करें',
      syncRestore: 'क्लाउड से पुनर्स्थापित करें',
      crowdHeading: 'समुदाय के वोट',
      crowdRefresh: 'ताज़ा करें',
      crowdApprove: '+1 स्वीकृत करें',
      crowdReject: '-1 अस्वीकार करें',
      crowdEmpty: 'कोई लंबित योगदान नहीं।',
      signOut: 'साइन आउट',
      signedOutToast: 'खाता लॉग आउट हुआ',
      signedInToast: 'लॉग इन सफल',
      clearLocalOnSignOut: 'इस ब्राउज़र की स्थानीय प्रगति हटाएँ',
      dashboard: 'डैशबोर्ड',
      accountFor: 'खाता: ',
      guestTooltip: 'साइन इन करें या प्रगति सिंक करें (वैकल्पिक)',
      recoveryPrivacyNote: 'हम ईमेल पते एकत्र नहीं करते हैं। यह कोड केवल एक बार दिखाया जाता है और पासवर्ड पुनर्प्राप्त करने का एकमात्र तरीका है।',
      totpLabel: '2FA कोड (यदि सक्षम है, 6 अंक)',
      sessionHint: 'इस ब्राउज़र में 30 दिनों का सत्र सहेजा जाता है।',
      signingIn: 'साइन इन हो रहा है…',
      tooManyRequests: 'बहुत अधिक अनुरोध। कृपया थोड़ी देर बाद प्रयास करें।',
      invalidCredentials: 'अमान्य क्रेडेंशियल।',
      loginFailed: 'साइन इन करने में असमर्थ।',
      verifying: 'सत्यापन हो रहा है…',
      invalidCode: 'अमान्य कोड।',
      accountCreated: 'खाता बन गया। अब आप साइन इन कर सकते हैं।',
      leagueHeading: 'सीखने की लीग',
      metalCopper: 'ताँबा',
      metalBronze: 'कांस्य',
      metalSilver: 'चाँदी',
      metalGold: 'स्वर्ण',
      metalPlatinum: 'प्लैटिनम',
      metalEmerald: 'पन्ना',
      pts: 'अंक',
      leagueHint: 'हर 25 अंक पर अगला स्तर (पाठ और परीक्षाएँ ≥ 95%)।',
      levels: 'स्तर',
      autoSyncActive: 'ऑटो-सिंक सक्रिय',
      resetSyncAdmin: 'सिंक रीसेट करें (Admin)',
      syncSaving: 'सिंक हो रहा है…',
      syncSaved: 'प्रगति क्लाउड में सहेजी गई।',
      syncRestoring: 'पुनर्स्थापित हो रहा है…',
      syncRestored: 'क्लाउड से प्रगति पुनर्स्थापित हुई। पृष्ठ पुनः लोड करें।',
      syncConflict: 'क्लाउड प्रगति बदल गई है। सिंक रुका है। स्थानीय प्रगति सुरक्षित है।',
      syncUnreachable: 'सिंक सर्वर उपलब्ध नहीं है। स्थानीय अतिथि मोड और JSON बैकअप उपलब्ध हैं।',
      resetSyncConfirm: 'क्या इस ब्राउज़र की सभी क्लाउड-सिंक और स्थानीय प्रगति हटाएँ?',
      syncResetting: 'रीसेट हो रहा है…',
      syncResetDone: 'क्लाउड और स्थानीय प्रगति साफ़ हो गई।',
      privateAccount: 'निजी खाता',
      leaderboards: 'लीडरबोर्ड',
      tier1: 'प्रशिक्षु',
      tier2: 'खोजकर्ता',
      tier3: 'समीक्षक',
      tier4: 'मार्गदर्शक',
      tier5: 'विशेषज्ञ',
    },
    ja: {
      suggest: "パスワードを提案",
      show: "表示",
      hide: "隠す",
      chars: "文字",
      upper: "大文字",
      lower: "小文字",
      digit: "数字",
      special: "記号",
      mismatch: "パスワードが一致しません。",
      taken: "使用済みのユーザー名です。",
      capacity: "登録は一時停止中です。",
      retry: "後でもう一度お試しください。",
      invalid: "ユーザー名が無効です。",
      lastUsed: "最終使用",
      never: "未使用",
      titleGuest: 'Poliglotta アカウント',
      titleProfile: 'アカウントプロフィール',
      close: '閉じる',
      tabLogin: 'ログイン',
      tabRegister: '新規登録',
      username: 'ユーザー名',
      password: 'パスワード',
      confirmPassword: 'パスワード確認',
      newPassword: '新しいパスワード',
      forgotPassword: 'パスワードをお忘れですか？',
      submitLogin: 'ログイン',
      submitRegister: 'アカウント作成',
      submitRecover: 'アカウントを復元',
      recoveryHeading: '復旧コードを保存してください',
      recoveryCode: '復旧コード',
      copy: 'コピー',
      copied: 'コピーしました！',
      recoveryDone: '保存しました、続行',
      syncHeading: 'クラウド同期',
      syncNow: '今すぐ同期',
      syncRestore: 'クラウドから復元',
      crowdHeading: 'コミュニティ投票',
      crowdRefresh: '更新',
      crowdApprove: '+1 承認',
      crowdReject: '-1 却下',
      crowdEmpty: '保留中の投稿はありません。',
      signOut: 'ログアウト',
      signedOutToast: 'ログアウトしました',
      signedInToast: 'ログインしました',
      clearLocalOnSignOut: 'このブラウザのローカル進捗を消去',
      dashboard: 'ダッシュボード',
      accountFor: 'アカウント: ',
      guestTooltip: 'ログインまたは進捗を同期（任意）',
      recoveryPrivacyNote: 'メールアドレスは収集しません。このコードは一度だけ表示され、パスワード復旧の唯一の手段です。',
      totpLabel: '2FAコード（有効時、6桁）',
      sessionHint: 'このブラウザに30日間のセッションを保存します。',
      signingIn: 'ログイン中…',
      tooManyRequests: 'リクエストが多すぎます。しばらくしてから再試行してください。',
      invalidCredentials: '認証情報が無効です。',
      loginFailed: 'ログインできません。',
      verifying: '確認中…',
      invalidCode: '無効なコードです。',
      accountCreated: 'アカウントを作成しました。ログインできます。',
      leagueHeading: '学習リーグ',
      metalCopper: '銅',
      metalBronze: 'ブロンズ',
      metalSilver: 'シルバー',
      metalGold: 'ゴールド',
      metalPlatinum: 'プラチナ',
      metalEmerald: 'エメラルド',
      pts: 'pt',
      leagueHint: '25ptごとに次のランク（レッスンとテスト ≥ 95%）。',
      levels: 'レベル',
      autoSyncActive: '自動同期が有効',
      resetSyncAdmin: '同期をリセット (Admin)',
      syncSaving: '同期中…',
      syncSaved: '進捗をクラウドに保存しました。',
      syncRestoring: '復元中…',
      syncRestored: 'クラウドから進捗を復元しました。ページを再読み込みしてください。',
      syncConflict: 'クラウドの進捗が変更されました。同期を一時停止し、ローカル進捗を保持します。',
      syncUnreachable: '同期サーバーに接続できません。ローカルゲストモードとJSONバックアップは利用できます。',
      resetSyncConfirm: 'このブラウザのクラウド同期済みおよびローカル進捗をすべて消去しますか？',
      syncResetting: 'リセット中…',
      syncResetDone: 'クラウドとローカルの進捗を消去しました。',
      privateAccount: 'マイページ',
      leaderboards: 'ランキング',
      tier1: '見習い',
      tier2: '探検家',
      tier3: 'レビュアー',
      tier4: 'メンター',
      tier5: 'マスター',
    },
    ko: {
      suggest: "비밀번호 추천",
      show: "보기",
      hide: "숨기기",
      chars: "자",
      upper: "대문자",
      lower: "소문자",
      digit: "숫자",
      special: "기호",
      mismatch: "비밀번호가 다릅니다.",
      taken: "이미 사용 중인 이름입니다.",
      capacity: "가입이 일시 중단되었습니다.",
      retry: "나중에 다시 시도하세요.",
      invalid: "잘못된 이름입니다.",
      lastUsed: "마지막 사용",
      never: "사용 안 함",
      titleGuest: 'Poliglotta 계정',
      titleProfile: '계정 프로필',
      close: '닫기',
      tabLogin: '로그인',
      tabRegister: '회원가입',
      username: '사용자 이름',
      password: '비밀번호',
      confirmPassword: '비밀번호 확인',
      newPassword: '새 비밀번호',
      forgotPassword: '비밀번호를 잊으셨나요?',
      submitLogin: '로그인',
      submitRegister: '계정 만들기',
      submitRecover: '계정 복구',
      recoveryHeading: '복구 코드를 저장하세요',
      recoveryCode: '복구 코드',
      copy: '복사',
      copied: '복사됨!',
      recoveryDone: '저장했습니다, 계속',
      syncHeading: '클라우드 동기화',
      syncNow: '지금 동기화',
      syncRestore: '클라우드에서 복원',
      crowdHeading: '커뮤니티 투표',
      crowdRefresh: '새로고침',
      crowdApprove: '+1 승인',
      crowdReject: '-1 거절',
      crowdEmpty: '대기 중인 기여가 없습니다.',
      signOut: '로그아웃',
      signedOutToast: '로그아웃되었습니다',
      signedInToast: '로그인되었습니다',
      clearLocalOnSignOut: '이 브라우저의 로컬 진행률 삭제',
      dashboard: '대시보드',
      accountFor: '계정: ',
      guestTooltip: '로그인 또는 진행률 동기화(선택)',
      recoveryPrivacyNote: '이메일 주소는 수집하지 않습니다. 이 코드는 한 번만 표시되며 비밀번호를 복구하는 유일한 방법입니다.',
      totpLabel: '2FA 코드(활성화 시 6자리)',
      sessionHint: '이 브라우저에 30일 세션이 저장됩니다.',
      signingIn: '로그인 중…',
      tooManyRequests: '요청이 너무 많습니다. 잠시 후 다시 시도하세요.',
      invalidCredentials: '자격 증명이 올바르지 않습니다.',
      loginFailed: '로그인할 수 없습니다.',
      verifying: '확인 중…',
      invalidCode: '유효하지 않은 코드입니다.',
      accountCreated: '계정이 생성되었습니다. 이제 로그인할 수 있습니다.',
      leagueHeading: '학습 리그',
      metalCopper: '구리',
      metalBronze: '브론즈',
      metalSilver: '실버',
      metalGold: '골드',
      metalPlatinum: '플래티넘',
      metalEmerald: '에메랄드',
      pts: '점',
      leagueHint: '25점마다 다음 등급(레슨 및 테스트 ≥ 95%).',
      levels: '레벨',
      autoSyncActive: '자동 동기화 활성',
      resetSyncAdmin: '동기화 초기화(Admin)',
      syncSaving: '동기화 중…',
      syncSaved: '진행률이 클라우드에 저장되었습니다.',
      syncRestoring: '복원 중…',
      syncRestored: '클라우드에서 진행률을 복원했습니다. 페이지를 새로고침하세요.',
      syncConflict: '클라우드 진행률이 변경되었습니다. 동기화가 일시 중지되었으며 로컬 진행률은 유지됩니다.',
      syncUnreachable: '동기화 서버에 연결할 수 없습니다. 로컬 게스트 모드와 JSON 백업을 계속 사용할 수 있습니다.',
      resetSyncConfirm: '이 브라우저의 모든 클라우드 및 로컬 진행률을 삭제하시겠습니까?',
      syncResetting: '초기화 중…',
      syncResetDone: '클라우드 및 로컬 진행률이 삭제되었습니다.',
      privateAccount: '개인 계정',
      leaderboards: '리더보드',
      tier1: '견습생',
      tier2: '탐험가',
      tier3: '리뷰어',
      tier4: '멘토',
      tier5: '마스터',
    },
    zh: {
      suggest: "建议密码",
      show: "显示",
      hide: "隐藏",
      chars: "个字符",
      upper: "大写字母",
      lower: "小写字母",
      digit: "数字",
      special: "符号",
      mismatch: "两次密码不一致。",
      taken: "用户名已被使用。",
      capacity: "暂时关闭注册。",
      retry: "请稍后再试。",
      invalid: "用户名无效。",
      lastUsed: "上次使用",
      never: "从未使用",
      titleGuest: 'Poliglotta 账户',
      titleProfile: '账户资料',
      close: '关闭',
      tabLogin: '登录',
      tabRegister: '注册',
      username: '用户名',
      password: '密码',
      confirmPassword: '确认密码',
      newPassword: '新密码',
      forgotPassword: '忘记密码？',
      submitLogin: '登录',
      submitRegister: '创建账户',
      submitRecover: '恢复账户',
      recoveryHeading: '请保存您的恢复码',
      recoveryCode: '恢复码',
      copy: '复制',
      copied: '已复制！',
      recoveryDone: '已保存，继续',
      syncHeading: '云端同步',
      syncNow: '立即同步',
      syncRestore: '从云端恢复',
      crowdHeading: '社区投票',
      crowdRefresh: '刷新',
      crowdApprove: '+1 批准',
      crowdReject: '-1 拒绝',
      crowdEmpty: '暂无待审贡献。',
      signOut: '退出登录',
      signedOutToast: '已退出账户',
      signedInToast: '已登录',
      clearLocalOnSignOut: '清除此浏览器中的本地进度',
      dashboard: '仪表盘',
      accountFor: '账户：',
      guestTooltip: '登录或同步进度（可选）',
      recoveryPrivacyNote: '我们不收集电子邮箱。此恢复码仅显示一次，是找回密码的唯一方式。',
      totpLabel: '2FA 验证码（如已启用，6 位数字）',
      sessionHint: '30 天会话将保存在此浏览器中。',
      signingIn: '正在登录…',
      tooManyRequests: '请求过于频繁，请稍后再试。',
      invalidCredentials: '凭据无效。',
      loginFailed: '无法登录。',
      verifying: '正在验证…',
      invalidCode: '验证码无效。',
      accountCreated: '账户已创建，现在可以登录。',
      leagueHeading: '学习联赛',
      metalCopper: '青铜',
      metalBronze: '古铜',
      metalSilver: '白银',
      metalGold: '黄金',
      metalPlatinum: '铂金',
      metalEmerald: '翡翠',
      pts: '分',
      leagueHint: '每 25 分晋级一次（课程与测验 ≥ 95%）。',
      levels: '级别',
      autoSyncActive: '自动同步已开启',
      resetSyncAdmin: '重置同步 (Admin)',
      syncSaving: '正在同步…',
      syncSaved: '进度已保存到云端。',
      syncRestoring: '正在恢复…',
      syncRestored: '已从云端恢复进度，请刷新页面。',
      syncConflict: '云端进度已更改，同步已暂停，本地进度已保留。',
      syncUnreachable: '同步服务器暂时不可用，本地访客模式和 JSON 备份仍可正常使用。',
      resetSyncConfirm: '确定清除此浏览器上的所有云端同步和本地进度吗？',
      syncResetting: '正在重置…',
      syncResetDone: '云端和本地进度已清除。',
      privateAccount: '个人中心',
      leaderboards: '排行榜',
      tier1: '学徒',
      tier2: '探索者',
      tier3: '审校员',
      tier4: '导师',
      tier5: '大师',
    },
  }

  function msg(key) {
    var code = uiLangCode()
    var table = ACCOUNT_I18N[code]
    if (table && table[key]) return table[key]
    return (ACCOUNT_I18N.en && ACCOUNT_I18N.en[key]) || ''
  }

  function uiLangCode(overrideCode) {
    if (overrideCode && typeof overrideCode === 'string') return overrideCode.toLowerCase().slice(0, 2)
    var ds = document.documentElement.dataset && document.documentElement.dataset.uiLang
    if (ds) return ds.toLowerCase().slice(0, 2)
    try {
      var stored = localStorage.getItem('polyglotta.ui')
      if (stored) return stored.toLowerCase().slice(0, 2)
    } catch (e) {}
    return (document.documentElement.lang || 'it').toLowerCase().slice(0, 2)
  }

  function renderPixelArtSvg(px) {
    if (typeof px !== 'string' || !/^PX1:[0-9a-f]{6}(?:[0-9a-f]{6}){0,15}:[0-9a-f]{256}$/.test(px)) return null
    var parts = px.split(':')
    var palHex = parts[1]
    var data = parts[2]
    var palette = []
    for (var i = 0; i < palHex.length; i += 6) palette.push('#' + palHex.slice(i, i + 6))
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 16 16')
    svg.setAttribute('shape-rendering', 'crispEdges')
    svg.setAttribute('class', 'avatar-px-svg')
    svg.setAttribute('aria-hidden', 'true')
    for (var idx = 0; idx < 256; idx++) {
      var ci = parseInt(data[idx], 16)
      var color = palette[ci] || palette[0]
      var r = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      r.setAttribute('x', String(idx % 16))
      r.setAttribute('y', String(Math.floor(idx / 16)))
      r.setAttribute('width', '1')
      r.setAttribute('height', '1')
      r.setAttribute('fill', color)
      svg.append(r)
    }
    return svg
  }

  function createLogoutIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      svg.append(p)
    })
    return svg
  }

  function updateTrigger(evt) {
    var session = readSession()
    var locPath = (typeof location !== 'undefined' && location.pathname) || ''
    var onDashboard = /\/(?:dashboard|staff)(?:\/|$)/i.test(locPath)
    var onAccount = /\/account(?:\/|$)/i.test(locPath)
    trigger.replaceChildren()
    dashboard.replaceChildren()
    dashboard.append(createDashboardIcon())
    el(dashboard, 'span', msg('dashboard'))
    dashboard.hidden = !session || onDashboard || onAccount
    if (session) {
      var handle = userHandle(session)
      var rep = cachedRep && cachedRepKey === handle ? cachedRep : defaultReputation()
      var pxSvg = renderPixelArtSvg(session.user && session.user.avatar_px)
      var ring = el(trigger, 'span', '', 'avatar-ring ' + rep.ring)
      if (pxSvg) ring.append(pxSvg)
      else {
        var sil = createUserIcon()
        sil.setAttribute('class', 'avatar-silhouette-svg')
        ring.append(sil)
      }
      ring.setAttribute('aria-hidden', 'true')
      trigger.classList.add('signed-in')
      var label = msg('accountFor') + handle
      trigger.setAttribute('aria-label', label)
      trigger.title = syncFailure ? label + ' · ' + syncFailure : label
      if (syncFailure) {
        el(trigger, 'span', '⚠')
        trigger.setAttribute('aria-label', trigger.title)
      }
    } else {
      var code = uiLangCode(evt && evt.detail)
      var signinLabel = SIGNIN_I18N[code] || msg('submitLogin')
      try {
        var trEl = document.getElementById('translations')
        if (trEl) {
          var trObj = JSON.parse(trEl.textContent || 'null')
          if (trObj && trObj[code] && trObj[code].signin) signinLabel = trObj[code].signin
        }
      } catch (e) {}
      trigger.append(createUserIcon())
      el(trigger, 'span', signinLabel)
      trigger.classList.remove('signed-in')
      var guestTip = msg('guestTooltip')
      trigger.setAttribute('aria-label', guestTip)
      trigger.title = guestTip
    }
  }

  function renderDialog() {
    var uiLang = uiLangCode()
    dialog.dir = uiLang === 'ar' ? 'rtl' : 'ltr'
    dialog.lang = uiLang
    dialog.replaceChildren()
    var session = readSession()
    dialog.classList.toggle('is-menu', Boolean(session && !pendingRecovery))

    var shell = el(dialog, 'div', '', 'account-shell')
    var head = el(shell, 'div', '', 'account-head')
    var title = el(head, 'h2', '', 'account-title')
    title.id = 'account-dialog-title'
    title.textContent = session
      ? msg('titleProfile')
      : msg('titleGuest')

    var closeBtn = el(head, 'button', '×', 'account-close')
    closeBtn.type = 'button'
    closeBtn.setAttribute('aria-label', msg('close'))
    closeBtn.onclick = function () { dialog.close() }

    if (session && pendingRecovery) {
      renderRecoveryBox(shell, pendingRecovery)
    } else if (session) {
      renderAccountView(shell, session)
    } else {
      renderAuthView(shell)
    }
    if (dialog.open) {
      positionMenuDropdown()
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(positionMenuDropdown)
    }
  }

  function renderRecoveryBox(shell, code) {
    var box = el(shell, 'div', '', 'account-recovery-box')
    el(box, 'strong', msg('recoveryHeading'))
    el(
      box,
      'p',
      msg('recoveryPrivacyNote'),
      'account-note'
    )
    var codeRow = el(box, 'div', '', 'account-recovery-row')
    el(codeRow, 'code', code, 'account-recovery-code')
    var copyBtn = el(codeRow, 'button', msg('copy'))
    copyBtn.type = 'button'
    copyBtn.onclick = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(function () {
          copyBtn.textContent = msg('copied')
        }).catch(function () {})
      }
    }
    var doneBtn = el(box, 'button', msg('recoveryDone'), 'primary account-submit')
    doneBtn.type = 'button'
    doneBtn.onclick = function () {
      pendingRecovery = null
      renderDialog()
    }
  }

  function renderAuthView(shell) {
    shell.classList.add('account-auth')
    var tabs = el(shell, 'div', '', 'account-tabs')
    tabs.setAttribute('role', 'tablist')

    var loginTab = el(tabs, 'button', msg('tabLogin'), 'account-tab')
    loginTab.type = 'button'
    loginTab.setAttribute('role', 'tab')
    loginTab.setAttribute('aria-selected', String(activeTab === 'login'))
    if (activeTab === 'login') loginTab.classList.add('is-active')
    loginTab.onclick = function () {
      activeTab = 'login'
      renderDialog()
    }

    var regTab = el(tabs, 'button', msg('tabRegister'), 'account-tab')
    regTab.type = 'button'
    regTab.setAttribute('role', 'tab')
    regTab.setAttribute('aria-selected', String(activeTab === 'register'))
    if (activeTab === 'register') regTab.classList.add('is-active')
    regTab.onclick = function () {
      activeTab = 'register'
      renderDialog()
    }

    var form = el(shell, 'form', '', 'account-form')
    form.method = 'post'
    form.action = '#auth'
    form.autocomplete = 'on'
    var status = el(shell, 'p', '', 'account-status')
    status.setAttribute('role', 'status')
    status.hidden = true

    var generateStrongPassword = function () {
      var upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
      var lower = 'abcdefghijkmnopqrstuvwxyz'
      var digits = '23456789'
      var symbols = '!@#$%^&*-_=+'
      var all = upper + lower + digits + symbols
      var buf = new Uint32Array(16)
      crypto.getRandomValues(buf)
      var chars = [
        upper[buf[0] % upper.length],
        lower[buf[1] % lower.length],
        digits[buf[2] % digits.length],
        symbols[buf[3] % symbols.length],
      ]
      for (var i = 4; i < 16; i++) chars.push(all[buf[i] % all.length])
      for (var j = chars.length - 1; j > 0; j--) {
        var swap = buf[j] % (j + 1)
        var tmp = chars[j]
        chars[j] = chars[swap]
        chars[swap] = tmp
      }
      return chars.join('')
    }
    var eyeSvg = function (shown) {
      var ns = 'http://www.w3.org/2000/svg'
      var svg = document.createElementNS(ns, 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '2')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      var p1 = document.createElementNS(ns, 'path')
      p1.setAttribute('d', 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z')
      svg.appendChild(p1)
      var c = document.createElementNS(ns, 'circle')
      c.setAttribute('cx', '12')
      c.setAttribute('cy', '12')
      c.setAttribute('r', '3')
      svg.appendChild(c)
      if (shown) {
        var slash = document.createElementNS(ns, 'path')
        slash.setAttribute('d', 'M3 3l18 18')
        svg.appendChild(slash)
      }
      return svg
    }
    var makeFieldIcon = function (kind) {
      var ns = 'http://www.w3.org/2000/svg'
      var svg = document.createElementNS(ns, 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '1.9')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      var paths = kind === 'lock'
        ? ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z']
        : kind === 'key'
          ? ['M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4']
          : ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z']
      paths.forEach(function (d) {
        var p = document.createElementNS(ns, 'path')
        p.setAttribute('d', d)
        svg.appendChild(p)
      })
      return svg
    }
    var makePasswordField = function (parent, opts) {
      var group = el(parent, 'div', '', 'account-pw-group')
      var head = el(group, 'div', '', 'account-pw-head')
      var lbl = el(head, 'label', '')
      lbl.append(makeFieldIcon('lock'))
      el(lbl, 'span', opts.labelText)
      var inpId = 'account-pw-' + opts.name
      lbl.htmlFor = inpId
      var wrap = el(group, 'div', '', 'account-pw-wrap')
      var inp = el(wrap, 'input')
      inp.id = inpId
      inp.type = 'password'
      inp.name = opts.name
      inp.required = true
      inp.autocomplete = opts.autocomplete
      inp.placeholder = '••••••••'
      if (opts.minLength) inp.minLength = opts.minLength
      if (opts.maxLength) inp.maxLength = opts.maxLength
      var eye = el(wrap, 'button', '', 'account-pw-eye')
      eye.type = 'button'
      var setShown = function (shown) {
        inp.type = shown ? 'text' : 'password'
        eye.setAttribute('aria-pressed', String(shown))
        var txt = shown ? msg('hide') : msg('show')
        eye.setAttribute('aria-label', txt + ' · ' + opts.labelText)
        eye.title = txt
        eye.replaceChildren(eyeSvg(shown))
      }
      setShown(false)
      eye.onclick = function () { setShown(inp.type === 'password') }
      if (opts.withSuggest) {
        var sug = el(head, 'button', msg('suggest'), 'account-pw-suggest')
        sug.type = 'button'
        sug.title = msg('suggest')
        sug.onclick = function () {
          var pw = generateStrongPassword()
          inp.value = pw
          setShown(true)
          inp.dispatchEvent(new Event('input'))
          if (typeof opts.onSuggest === 'function') opts.onSuggest(pw)
        }
      }
      return inp
    }

    if (activeTab === 'login') {
      var idWrap = el(form, 'div', '', 'account-field')
      var idLabel = el(idWrap, 'label', '')
      idLabel.append(makeFieldIcon('user'))
      el(idLabel, 'span', msg('username'))
      var idInput = el(idWrap, 'input')
      idInput.id = 'account-login-username'
      idLabel.htmlFor = idInput.id
      idInput.type = 'text'
      idInput.name = 'username'
      idInput.required = true
      idInput.autocomplete = 'username'
      idInput.autocapitalize = 'none'
      idInput.spellcheck = false
      idInput.inputMode = 'text'
      idInput.placeholder = 'username'

      var pwInput = makePasswordField(form, {
        labelText: msg('password'),
        name: 'password',
        autocomplete: 'current-password',
      })

      var totpWrap = el(form, 'div', '', 'account-field')
      totpWrap.hidden = true
      var totpLabel = el(totpWrap, 'label', '')
      totpLabel.append(makeFieldIcon('key'))
      el(totpLabel, 'span', msg('totpLabel'))
      var totpInput = el(totpWrap, 'input')
      totpInput.id = 'account-login-totp'
      totpLabel.htmlFor = totpInput.id
      totpInput.type = 'text'
      totpInput.name = 'totp_code'
      totpInput.inputMode = 'numeric'
      totpInput.pattern = '[0-9]{6}'
      totpInput.maxLength = 6
      totpInput.autocomplete = 'one-time-code'
      totpInput.placeholder = '000000'
      totpInput.disabled = true

      var forgotBtn = el(form, 'button', msg('forgotPassword'), 'account-link')
      forgotBtn.type = 'button'
      forgotBtn.onclick = function () {
        activeTab = 'recover'
        renderDialog()
      }

      el(
        form,
        'small',
        msg('sessionHint'),
        'account-hint'
      )

      var submitLogin = el(form, 'button', msg('submitLogin'), 'primary account-submit')
      submitLogin.type = 'submit'

      var updateLoginValid = function () {
        var identifier = idInput.value.trim()
        var password = pwInput.value
        var totpCode = totpInput.value.trim()
        var totpOk = !totpCode || /^[0-9]{6}$/.test(totpCode)
        submitLogin.disabled = !(identifier.length > 0 && password.length > 0 && totpOk)
      }
      idInput.addEventListener('input', updateLoginValid)
      idInput.addEventListener('change', updateLoginValid)
      pwInput.addEventListener('input', updateLoginValid)
      pwInput.addEventListener('change', updateLoginValid)
      totpInput.addEventListener('input', updateLoginValid)
      totpInput.addEventListener('change', updateLoginValid)
      form.addEventListener('animationstart', function (ev) {
        if (ev && ev.animationName === 'pg-autofill-start') updateLoginValid()
      })
      updateLoginValid()
      setTimeout(updateLoginValid, 250)

      form.onsubmit = async function (e) {
        e.preventDefault()
        var identifier = idInput.value.trim()
        var password = pwInput.value
        var totpCode = totpInput.value.trim()
        if (!identifier || !password) return
        if (totpCode && !/^[0-9]{6}$/.test(totpCode)) return
        submitLogin.disabled = true
        setStatus(status, msg('signingIn'), '')
        try {
          var loginPayload = { identifier: identifier, email: identifier, password: password }
          if (totpCode) loginPayload.totp_code = totpCode
          var out = await apiFetch('/api/auth/login', {
            method: 'POST',
            auth: false,
            body: loginPayload,
          })
          if (!out.res.ok) {
            if (out.data && out.data.totp_required) {
              totpWrap.hidden = false
              totpInput.disabled = false
              totpInput.required = true
              totpInput.focus()
            }
            var errMsg = (out.data && out.data.error) || (
              out.res.status === 429
                ? msg('tooManyRequests')
                : out.res.status === 401
                  ? msg('invalidCredentials')
                  : out.res.status >= 500 || out.res.status === 404
                    ? unreachableMessage()
                    : msg('loginFailed')
            )
            setStatus(status, errMsg, 'error')
            return
          }
          if (!out.data || !out.data.token) {
            setStatus(status, unreachableMessage(), 'error')
            return
          }
          writeSession(out.data)
          hydrateProfileIfMissing()
          showToast(msg('signedInToast'))
          apiFetch('/api/me/progress', { method: 'GET' })
            .then(function (pOut) {
              if ((readSession() || {}).token === out.data.token && pOut && pOut.res && pOut.res.ok && pOut.data) {
                mergeMissingCloudKeys(pOut.data)
                if (cloudMatchesLocal(pOut.data)) rememberRevision(out.data.token, pOut.data)
                else setSyncFailure(conflictMessage())
                recordLastSync()
              }
            })
            .catch(function () {
              if ((readSession() || {}).token === out.data.token) setSyncFailure(unreachableMessage())
            })
          renderDialog()
        } catch (err) {
          setStatus(status, unreachableMessage(), 'error')
        } finally {
          updateLoginValid()
        }
      }
    } else if (activeTab === 'recover') {
      var recUserWrap = el(form, 'div', '', 'account-field')
      var recUserLabel = el(recUserWrap, 'label', '')
      recUserLabel.append(makeFieldIcon('user'))
      el(recUserLabel, 'span', msg('username'))
      var recUserInput = el(recUserWrap, 'input')
      recUserInput.id = 'account-rec-username'
      recUserLabel.htmlFor = recUserInput.id
      recUserInput.type = 'text'
      recUserInput.name = 'username'
      recUserInput.required = true
      recUserInput.autocomplete = 'username'
      recUserInput.placeholder = 'username'

      var recCodeWrap = el(form, 'div', '', 'account-field')
      var recCodeLabel = el(recCodeWrap, 'label', '')
      recCodeLabel.append(makeFieldIcon('key'))
      el(recCodeLabel, 'span', msg('recoveryCode'))
      var recCodeInput = el(recCodeWrap, 'input')
      recCodeInput.id = 'account-rec-code'
      recCodeLabel.htmlFor = recCodeInput.id
      recCodeInput.type = 'text'
      recCodeInput.required = true
      recCodeInput.placeholder = 'PG-XXXX-XXXX-XXXX-XXXX'
      recCodeInput.autocomplete = 'off'

      var recPw2Input = null
      var recPwInput = makePasswordField(form, {
        labelText: msg('newPassword'),
        name: 'new_password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
        withSuggest: true,
        onSuggest: function (pw) {
          if (recPw2Input) {
            recPw2Input.value = pw
            recPw2Input.dispatchEvent(new Event('input'))
          }
        },
      })

      recPw2Input = makePasswordField(form, {
        labelText: msg('confirmPassword'),
        name: 'confirm_password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
      })

      var submitRec = el(form, 'button', msg('submitRecover'), 'primary account-submit')
      submitRec.type = 'submit'

      var updateRecoverValid = function () {
        var username = recUserInput.value.trim().replace(/^@+/, '')
        var code = recCodeInput.value.trim()
        var pw = recPwInput.value
        var pw2 = recPw2Input.value
        var valid = username.length > 0 && code.length > 0 && pw.length >= 8 && pw.length <= 64 && pw === pw2
        submitRec.disabled = !valid
      }
      recUserInput.addEventListener('input', updateRecoverValid)
      recUserInput.addEventListener('change', updateRecoverValid)
      recCodeInput.addEventListener('input', updateRecoverValid)
      recCodeInput.addEventListener('change', updateRecoverValid)
      recPwInput.addEventListener('input', updateRecoverValid)
      recPwInput.addEventListener('change', updateRecoverValid)
      recPw2Input.addEventListener('input', updateRecoverValid)
      recPw2Input.addEventListener('change', updateRecoverValid)
      updateRecoverValid()

      form.onsubmit = async function (e) {
        e.preventDefault()
        if (recPwInput.value !== recPw2Input.value) {
          setStatus(status, msg('mismatch'), 'error')
          return
        }
        submitRec.disabled = true
        setStatus(status, msg('verifying'), '')
        try {
          var out = await apiFetch('/api/auth/recover', {
            method: 'POST',
            auth: false,
            body: {
              username: recUserInput.value.trim(),
              recovery_code: recCodeInput.value.trim(),
              new_password: recPwInput.value,
            },
          })
          if (!out.res.ok) {
            setStatus(status, (out.data && out.data.error) || msg('invalidCode'), 'error')
            return
          }
          if (out.data && out.data.token) {
            pendingRecovery = out.data.recovery_code || null
            writeSession(out.data)
            renderDialog()
          }
        } catch (err) {
          setStatus(status, unreachableMessage(), 'error')
        } finally {
          updateRecoverValid()
        }
      }
    } else {
      var userWrap = el(form, 'div', '', 'account-field')
      var userLabel = el(userWrap, 'label', '')
      userLabel.append(makeFieldIcon('user'))
      el(userLabel, 'span', msg('username'))
      var userInput = el(userWrap, 'input')
      userInput.id = 'account-reg-username'
      userLabel.htmlFor = userInput.id
      userInput.type = 'text'
      userInput.name = 'username'
      userInput.required = true
      userInput.minLength = 3
      userInput.maxLength = 30
      userInput.autocomplete = 'username'
      userInput.autocapitalize = 'none'
      userInput.spellcheck = false
      userInput.placeholder = 'username'

      var regPw2Input = null
      var regPwInput = makePasswordField(form, {
        labelText: msg('password'),
        name: 'password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
        withSuggest: true,
        onSuggest: function (pw) {
          if (regPw2Input) {
            regPw2Input.value = pw
            regPw2Input.dispatchEvent(new Event('input'))
          }
        },
      })

      var rulesBar = el(form, 'div', '', 'account-pw-rules')
      var ruleSpecs = [
        ['8–64 ' + msg('chars'), function (v) { return v.length >= 8 && v.length <= 64 }],
        [msg('upper'), function (v) { return /[A-Z]/.test(v) }],
        [msg('lower'), function (v) { return /[a-z]/.test(v) }],
        [msg('digit'), function (v) { return /\d/.test(v) }],
        [msg('special'), function (v) { return /[^A-Za-z0-9]/.test(v) }],
      ]
      var ruleEls = ruleSpecs.map(function (spec) {
        return el(rulesBar, 'span', '○ ' + spec[0], 'account-pw-rule')
      })
      var updateRules = function () {
        var val = regPwInput.value
        ruleSpecs.forEach(function (spec, idx) {
          var ok = spec[1](val)
          ruleEls[idx].classList.toggle('is-met', ok)
          ruleEls[idx].textContent = (ok ? '✓ ' : '○ ') + spec[0]
        })
      }
      regPwInput.addEventListener('input', updateRules)

      regPw2Input = makePasswordField(form, {
        labelText: msg('confirmPassword'),
        name: 'confirm_password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
      })

      var submitReg = el(form, 'button', msg('submitRegister'), 'primary account-submit')
      submitReg.type = 'submit'

      var updateRegValid = function () {
        var username = userInput.value.trim().replace(/^@+/, '')
        var password = regPwInput.value
        var confirmPassword = regPw2Input.value
        var userOk = /^[a-zA-Z0-9_-]{3,30}$/.test(username)
        var pwOk = password.length >= 8 && password.length <= 64
        var matchOk = confirmPassword === password
        submitReg.disabled = !(userOk && pwOk && matchOk)
      }
      userInput.addEventListener('input', updateRegValid)
      userInput.addEventListener('change', updateRegValid)
      regPwInput.addEventListener('input', updateRegValid)
      regPwInput.addEventListener('change', updateRegValid)
      regPw2Input.addEventListener('input', updateRegValid)
      regPw2Input.addEventListener('change', updateRegValid)
      updateRegValid()

      form.onsubmit = async function (e) {
        e.preventDefault()
        var username = userInput.value.trim().replace(/^@+/, '')
        var password = regPwInput.value
        var confirmPassword = regPw2Input.value
        if (!username || !password) return
        if (password.length < 8 || password.length > 64 || !/\d/.test(password)) {
          setStatus(status, '8–64 ' + msg('chars') + ' · 1 ' + msg('digit'), 'error')
          return
        }
        if (password !== confirmPassword) {
          setStatus(status, msg('mismatch'), 'error')
          return
        }
        submitReg.disabled = true
        setStatus(status, msg('submitRegister') + '…', '')
        try {
          var out = await apiFetch('/api/auth/register', {
            method: 'POST',
            auth: false,
            body: { username: username, password: password },
          })
          if (!out.res.ok) {
            var reason = {400:'invalid',409:'taken',503:'capacity'}[out.res.status] || 'retry'
            setStatus(status, msg(reason), 'error')
            return
          }
          if (out.data && out.data.token) {
            pendingRecovery = out.data.recovery_code || null
            writeSession(out.data)
            renderDialog()
          } else {
            activeTab = 'login'
            renderDialog()
            var afterStatus = dialog.querySelector('.account-status')
            setStatus(
              afterStatus,
              msg('accountCreated'),
              'ok'
            )
          }
        } catch (err) {
          setStatus(status, unreachableMessage(), 'error')
        } finally {
          updateRegValid()
        }
      }
    }
  }

  function learningProgress(progress) {
    var levels = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']
    var courses = new Map()
    var points = 0
    function qualifies(score) {
      var parts = String(score || '').match(/^(\d+)\s*\/\s*(\d+)$/)
      return Boolean(parts && Number(parts[2]) > 0 && Number(parts[1]) <= Number(parts[2]) && Number(parts[1]) / Number(parts[2]) >= 0.95)
    }
    for (var [key, state] of Object.entries(progress)) {
      var match = key.match(/^polyglotta\.studio\.(?:([a-z]{2})\.)?(a1|a2|b1|b2|c1|c2)\.v1$/)
      if (!match || !state) continue
      var path
      try { path = JSON.parse(state.version) } catch (e) { continue }
      if (!Array.isArray(path) || !path.length) continue
      var lessons = [...new Set(path.map(function (row) { return row.slug }).filter(Boolean))]
      var chapters = [...new Set(path.map(function (row) { return row.chapter }).filter(Boolean))]
      if (!lessons.length || !chapters.length) continue
      var passedLessons = lessons.filter(function (slug) { return qualifies(state.scores?.[slug]) }).length
      function passedTest(scope) {
        return qualifies(state.tests?.[scope]) || (Array.isArray(state.testHistory?.[scope]) && state.testHistory[scope].some(function (entry) { return qualifies(entry.score) }))
      }
      var passedChapters = chapters.filter(passedTest).length
      var finalPassed = passedTest('final')
      points += passedLessons + 5 * passedChapters + 10 * Number(finalPassed)
      var course = match[1] || 'en'
      if (!courses.has(course)) courses.set(course, new Set())
      if (passedLessons === lessons.length && passedChapters === chapters.length && finalPassed) courses.get(course).add(match[2])
    }
    return { points: points, courses: [...courses].map(function ([code, complete]) {
      return {code: code, completed: complete.size, badge: levels.every(function (level) { return complete.has(level) })}
    }) }
  }

  function renderLearningProfile(shell, progress) {
    var card = el(shell, 'a', '', 'account-rep-card is-link')
    card.href = siteRootPrefix() + 'leagues/index.html'
    el(card, 'h3', msg('leagueHeading'))
    var metals = [
      [msg('metalBronze'), 'ring-bronze'],
      [msg('metalSilver'), 'ring-silver'],
      [msg('metalGold'), 'ring-gold'],
      [msg('metalPlatinum'), 'ring-platinum'],
      [msg('metalEmerald'), 'ring-emerald']
    ]
    var rank = Math.min(24, Math.floor(progress.points / 25))
    var metal = metals[Math.floor(rank / 5)]
    var row = el(card, 'div', '', 'account-rep-top')
    el(row, 'span', String(rank % 5 + 1), 'avatar-ring ' + metal[1])
    el(row, 'strong', metal[0] + ' ' + (rank % 5 + 1) + ' · ' + progress.points + ' ' + msg('pts'))
    el(card, 'small', msg('leagueHint'), 'account-hint')
  }

  function renderFlagCrownRow(parent, progress, user) {
    var progressByCode = new Map()
    ;(progress.courses || []).forEach(function (c) {
      progressByCode.set(c.code, c)
    })
    var studying = user && user.languages && Array.isArray(user.languages.studying) ? user.languages.studying : []
    var merged = new Map()
    if (studying.length) {
      studying.forEach(function (code) {
        if (code && !merged.has(code)) {
          merged.set(code, progressByCode.get(code) || { code: code, completed: 0, badge: false })
        }
      })
      ;(progress.courses || []).forEach(function (c) {
        if (c.completed > 0 && !merged.has(c.code)) merged.set(c.code, c)
      })
    } else {
      ;(progress.courses || []).forEach(function (c) { merged.set(c.code, c) })
    }
    var courses = [...merged.values()]
    if (!courses.length) return
    var flags = { en: '🇬🇧', de: '🇩🇪', it: '🇮🇹', es: '🇪🇸', fr: '🇫🇷', pt: '🇵🇹', nl: '🇳🇱', pl: '🇵🇱', ru: '🇷🇺', tr: '🇹🇷', ar: '🇸🇦', hi: '🇮🇳', ja: '🇯🇵', ko: '🇰🇷', zh: '🇨🇳' }
    var tierNames = ['copper', 'bronze', 'silver', 'gold', 'platinum']
    var names = null
    try { names = new Intl.DisplayNames([uiLangCode()], { type: 'language' }) } catch (e) {}
    var row = el(parent, 'div', '', 'account-lang-badges-row')
    for (var i = 0; i < courses.length; i++) {
      var c = courses[i]
      var tier = c.completed >= 6 ? 'platinum' : tierNames[Math.max(0, Math.min(4, c.completed))]
      var badge = el(row, 'span', flags[c.code] || c.code.toUpperCase(), 'account-flag-badge tier-' + tier)
      var label = (names ? names.of(c.code) : c.code.toUpperCase()) + ' · ' + c.completed + '/6 ' + msg('levels')
      badge.title = label
      badge.setAttribute('aria-label', label)
      if (c.completed > 0) badge.append(createCrownIcon('account-flag-crown tier-' + tier))
    }
  }

  function renderAccountView(shell, session) {
    var user = session.user || {}
    var handle = userHandle(session)
    var role = userRole(session)
    var initialRep = cachedRep && cachedRepKey === handle ? cachedRep : defaultReputation()
    var progress = learningProgress(collectProgressKeys())

    // Sleek dropdown header (avatar silhouette or pixel art + @handle + role + XP — NO email, NO duplicate links)
    var menuHead = el(shell, 'div', '', 'account-menu-head')
    var pxSvg = renderPixelArtSvg(user.avatar_px)
    var avatar = el(menuHead, 'span', '', 'avatar-ring is-lg ' + initialRep.ring)
    if (pxSvg) avatar.append(pxSvg)
    else {
      var silLg = createUserIcon()
      silLg.setAttribute('class', 'avatar-silhouette-svg')
      avatar.append(silLg)
    }
    avatar.setAttribute('aria-hidden', 'true')
    var repMeta = el(menuHead, 'div', '', 'account-menu-meta')
    el(repMeta, 'strong', handle)
    var badges = el(repMeta, 'div', '', 'account-rep-badges')
    el(badges, 'span', role, 'account-role-badge')
    renderFlagCrownRow(repMeta, progress, user)

    // Quietly refresh avatar ring tier
    function applyReputation(rep) {
      avatar.className = 'avatar-ring is-lg ' + rep.ring
    }
    applyReputation(initialRep)

    apiFetch('/api/reputation/me', { method: 'GET' })
      .then(function (out) {
        if (!out || !out.res || !out.res.ok || !out.data) return
        var current = readSession()
        if (!current || userHandle(current) !== handle) return
        var rep = normalizeReputation(out.data)
        cachedRep = rep
        cachedRepKey = handle
        applyReputation(rep)
        updateTrigger()
      })
      .catch(function () {})

    renderLearningProfile(shell, progress)

    // Compact cloud sync controls
    var syncSec = el(shell, 'div', '', 'account-section')
    el(syncSec, 'h3', msg('syncHeading'))
    var lastSync = readLastSync()
    var syncNoteText = msg('autoSyncActive') + (lastSync ? ' · ' + lastSync : '')
    el(syncSec, 'p', syncNoteText, 'account-note')
    var syncActions = el(syncSec, 'div', '', 'account-actions')
    var pushBtn = el(syncActions, 'button', '', 'primary')
    pushBtn.type = 'button'
    pushBtn.append(createSyncIcon())
    el(pushBtn, 'span', msg('syncNow'))
    var pullBtn = el(syncActions, 'button', '', '')
    pullBtn.type = 'button'
    pullBtn.append(createDownloadIcon())
    el(pullBtn, 'span', msg('syncRestore'))
    var resetSyncBtn = null
    if (hasAdminRole(user)) {
      resetSyncBtn = el(syncActions, 'button', '', 'account-sync-reset')
      resetSyncBtn.type = 'button'
      resetSyncBtn.append(createResetIcon())
      el(resetSyncBtn, 'span', msg('resetSyncAdmin'))
    }
    var syncStatus = el(syncSec, 'p', '', 'account-status')
    syncStatus.setAttribute('role', 'status')
    syncStatus.dataset.cloudSyncStatus = 'true'
    if (syncFailure) setStatus(syncStatus, syncFailure, 'error')

    pushBtn.onclick = async function () {
      pushBtn.disabled = true
      pullBtn.disabled = true
      if (resetSyncBtn) resetSyncBtn.disabled = true
      setStatus(syncStatus, msg('syncSaving'), '')
      try {
        var out = await sendProgress()
        if (!out) return
        if (!out.res.ok) {
          if (out.res.status === 401) {
            clearSession()
            renderDialog()
            return
          }
          setStatus(
            syncStatus,
            out.res.status === 409 ? conflictMessage() : (out.data && out.data.error) || unreachableMessage(),
            'error'
          )
          return
        }
        setStatus(
          syncStatus,
          msg('syncSaved'),
          'ok'
        )
      } catch (err) {
        setStatus(syncStatus, unreachableMessage(), 'error')
      } finally {
        pushBtn.disabled = false
        pullBtn.disabled = false
        if (resetSyncBtn) resetSyncBtn.disabled = false
      }
    }

    pullBtn.onclick = async function () {
      pushBtn.disabled = true
      pullBtn.disabled = true
      if (resetSyncBtn) resetSyncBtn.disabled = true
      setStatus(syncStatus, msg('syncRestoring'), '')
      var restoreToken = (readSession() || {}).token
      try {
        var out = await apiFetch('/api/me/progress', { method: 'GET' })
        if ((readSession() || {}).token !== restoreToken) return
        if (!out.res.ok) {
          if (out.res.status === 401) {
            clearSession()
            renderDialog()
            return
          }
          setStatus(
            syncStatus,
            (out.data && out.data.error) || unreachableMessage(),
            'error'
          )
          return
        }
        restoreProgressKeys(out.data)
        if (!cloudMatchesLocal(out.data) && out.data && Object.prototype.hasOwnProperty.call(out.data, 'updated_at')) {
          setSyncFailure(conflictMessage())
          return
        }
        rememberRevision(restoreToken, out.data)
        setSyncFailure('')
        recordLastSync()
        setStatus(
          syncStatus,
          msg('syncRestored'),
          'ok'
        )
      } catch (err) {
        setStatus(syncStatus, unreachableMessage(), 'error')
      } finally {
        pushBtn.disabled = false
        pullBtn.disabled = false
        if (resetSyncBtn) resetSyncBtn.disabled = false
      }
    }

    if (resetSyncBtn) {
      resetSyncBtn.onclick = async function () {
        if (!confirm(msg('resetSyncConfirm'))) return
        pushBtn.disabled = true
        pullBtn.disabled = true
        resetSyncBtn.disabled = true
        setStatus(syncStatus, msg('syncResetting'), '')
        try {
          var out = await apiFetch('/api/me/progress', { method: 'DELETE' })
          if (!out.res.ok) {
            setStatus(syncStatus, (out.data && out.data.error) || unreachableMessage(), 'error')
            return
          }
          try { sessionStorage.removeItem(revisionKey) } catch (e) {}
          clearLocalStudyProgress()
          setSyncFailure('')
          setStatus(syncStatus, msg('syncResetDone'), 'ok')
        } catch (err) {
          setStatus(syncStatus, unreachableMessage(), 'error')
        } finally {
          pushBtn.disabled = false
          pullBtn.disabled = false
          resetSyncBtn.disabled = false
        }
      }
    }

    var menuList = el(shell, 'div', '', 'account-menu-list')
    var privateLink = el(menuList, 'a', '', 'account-menu-item')
    privateLink.href = siteRootPrefix() + 'account/index.html'
    privateLink.append(createShieldUserIcon())
    el(privateLink, 'span', msg('privateAccount'))

    var lbLink = el(menuList, 'a', '', 'account-menu-item')
    lbLink.href = siteRootPrefix() + 'leaderboard/index.html'
    lbLink.append(createTrophyIcon())
    el(lbLink, 'span', msg('leaderboards'))

    var foot = el(shell, 'div', '', 'account-foot')
    var signOutBtn = el(foot, 'button', '', 'account-menu-item is-logout account-signout')
    signOutBtn.type = 'button'
    signOutBtn.append(createLogoutIcon())
    el(signOutBtn, 'span', msg('signOut'))
    signOutBtn.onclick = async function () {
      signOutBtn.disabled = true
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' })
      } catch (e) {}
      try { localStorage.removeItem('polyglotta.savedContribTokens.v1') } catch (e) {}
      try { sessionStorage.setItem('polyglotta.loggedOutToast', '1') } catch (e) {}
      clearSession()
      dialog.close()
      updateTrigger()
      location.assign(siteRootPrefix() + 'index.html')
    }
  }

  var avatarHydrating = false
  function hydrateProfileIfMissing() {
    var session = readSession()
    if (!session || !session.token || !session.user || avatarHydrating) return
    if (session.user.avatar_px !== undefined && session.user.languages !== undefined) return
    avatarHydrating = true
    apiFetch('/api/me', { method: 'GET' })
      .then(function (out) {
        var cur = readSession()
        if (cur && cur.token === session.token && out && out.res && out.res.ok && out.data && out.data.user) {
          var nextPatch = {
            avatar_px: out.data.user.avatar_px === undefined ? null : out.data.user.avatar_px,
          }
          if (out.data.user.languages) nextPatch.languages = out.data.user.languages
          else nextPatch.languages = { studying: [], known: [] }
          cur.user = Object.assign({}, cur.user, nextPatch)
          try { localStorage.setItem(SESSION_KEY, JSON.stringify(cur)) } catch (e) {}
          updateTrigger()
        }
      })
      .catch(function () {})
      .finally(function () { avatarHydrating = false })
  }

  function positionMenuDropdown() {
    if (!dialog.classList.contains('is-menu')) {
      dialog.style.top = ''
      dialog.style.left = ''
      return
    }
    var rect = trigger.getBoundingClientRect()
    var width = Math.min(376, Math.max(240, window.innerWidth - 24))
    var left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width))
    var top = Math.max(12, Math.min(window.innerHeight - 160, rect.bottom + 8))
    dialog.style.top = Math.round(top) + 'px'
    dialog.style.left = Math.round(left) + 'px'
  }

  function openAccount(tab) {
    if (tab === 'login' || tab === 'register' || tab === 'recover') activeTab = tab
    renderDialog()
    if (!dialog.open) {
      lastOpener = document.activeElement
      dialog.showModal()
    }
    positionMenuDropdown()
  }

  trigger.onclick = function () {
    if (dialog.open && dialog.classList.contains('is-menu')) {
      dialog.close()
      return
    }
    openAccount()
  }
  window.addEventListener('resize', function () {
    if (dialog.open && dialog.classList.contains('is-menu')) positionMenuDropdown()
  })
  window.poliglottaOpenAccount = openAccount
  window.addEventListener('poliglotta:lang', updateTrigger)
  window.addEventListener('poliglotta:session', updateTrigger)
  window.addEventListener('poliglotta:progress', scheduleAutoSync)
  window.addEventListener('storage', function (e) {
    if (e.key === SESSION_KEY || e.key === null) updateTrigger()
  })
  function showToast(text) {
    if (!text || !document.body) return
    var prev = document.querySelectorAll('.pg-toast')
    prev.forEach(function (n) { n.remove() })
    var toast = document.createElement('div')
    toast.className = 'pg-toast'
    toast.setAttribute('role', 'status')
    toast.setAttribute('aria-live', 'polite')
    el(toast, 'span', text)
    el(toast, 'div', '', 'pg-toast-fuse')
    document.body.append(toast)
    setTimeout(function () {
      toast.classList.add('is-hiding')
      setTimeout(function () { toast.remove() }, 240)
    }, 1800)
  }

  window.poliglottaShowToast = function (kindOrText) {
    if (kindOrText === 'login') showToast(msg('signedInToast'))
    else if (kindOrText === 'logout') showToast(msg('signedOutToast'))
    else showToast(String(kindOrText || ''))
  }

  function showPendingToasts() {
    var outFlag = ''
    var inFlag = ''
    try {
      outFlag = sessionStorage.getItem('polyglotta.loggedOutToast') || ''
      if (outFlag) sessionStorage.removeItem('polyglotta.loggedOutToast')
      inFlag = sessionStorage.getItem('polyglotta.loggedInToast') || ''
      if (inFlag) sessionStorage.removeItem('polyglotta.loggedInToast')
    } catch (e) {}
    if (outFlag === '1') showToast(msg('signedOutToast'))
    else if (inFlag === '1') showToast(msg('signedInToast'))
  }

  updateTrigger()
  hydrateProfileIfMissing()
  showPendingToasts()
})()
