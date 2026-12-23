import { describe, expect, test } from 'vitest'
import {
  DEFAULT_ELO,
  clampCredibility,
  clampElo,
  computeChainedTrustUpdates,
  computeCrowdConsensus,
  computeEloDelta,
  computeLevel,
  eloVoteWeight,
  expectedScore,
  kFactor,
} from '../src/reputation.ts'

describe('core reputation & Elo engine', () => {
  test('clamps credibility and Elo cleanly and computes 5-tier levels', () => {
    expect(clampCredibility(0.1)).toBe(0.4)
    expect(clampCredibility(5)).toBe(3.0)
    expect(clampElo(100)).toBe(400)
    expect(clampElo(9999)).toBe(2400)
    expect(computeLevel(0, 1.0).badge).toBe('Apprendista')
    expect(computeLevel(1500, 2.1).badge).toBe('Maestro')
  })

  test('computes adaptive K-factor, expected score, Elo delta, and blended vote weight', () => {
    expect(kFactor(0)).toBe(32)
    expect(kFactor(20)).toBe(24)
    expect(kFactor(60)).toBe(16)
    expect(expectedScore(DEFAULT_ELO, DEFAULT_ELO)).toBeCloseTo(0.5, 5)
    expect(computeEloDelta(1000, 1000, 1, 5)).toBe(16)
    expect(computeEloDelta(1000, 1000, 0, 5)).toBe(-16)
    // Underdog winning gains more Elo than favorite winning
    expect(computeEloDelta(900, 1300, 1, 5)).toBeGreaterThan(computeEloDelta(1300, 900, 1, 5))
    expect(eloVoteWeight(1000, 1.0)).toBeCloseTo(0.85, 2)
    expect(eloVoteWeight(1800, 2.5)).toBe(4.13)
    expect(eloVoteWeight(400, 0.4)).toBe(0.3)
  })

  test('wisdom of the crowds converges to good-faith majority and teacher overrides', () => {
    const crowdGood = computeCrowdConsensus({
      goodWeight: 4.8,
      badWeight: 1.0,
      goodVotes: 4,
      badVotes: 1,
    })
    expect(crowdGood.quorumMet).toBe(true)
    expect(crowdGood.status).toBe('crowd_likely_good')
    expect(crowdGood.reliabilityScore).toBeGreaterThan(65)

    const crowdLow = computeCrowdConsensus({
      goodWeight: 1.5,
      badWeight: 0,
      goodVotes: 2,
      badVotes: 0,
    })
    expect(crowdLow.quorumMet).toBe(false)
    expect(crowdLow.status).toBe('pending')

    const teacherOverride = computeCrowdConsensus({
      goodWeight: 0.5,
      badWeight: 4.0,
      goodVotes: 1,
      badVotes: 3,
      teacherApprove: 1,
      teacherReject: 0,
    })
    expect(teacherOverride.status).toBe('teacher_verified')
  })

  test('propagates bounded teacher-anchored trust up to 2 hops without cycles or double credit', () => {
    const updates = computeChainedTrustUpdates({
      anchors: [{ userId: 'alice', direction: 1 }],
      peerAgreements: [
        { userA: 'alice', userB: 'bob', sharedAgreements: 3 },
        { userA: 'bob', userB: 'carol', sharedAgreements: 2 },
        { userA: 'carol', userB: 'bob', sharedAgreements: 1 },
        { userA: 'carol', userB: 'dave', sharedAgreements: 2 },
      ],
      maxDepth: 2,
    })

    // Bob is depth 1, Carol is depth 2, Alice is excluded (anchor), Dave is depth 3 (excluded)
    expect(updates.map((u) => [u.userId, u.depth, u.viaUserId])).toEqual([
      ['bob', 1, 'alice'],
      ['carol', 2, 'bob'],
    ])
    expect(updates[0]!.credibilityDelta).toBeGreaterThan(updates[1]!.credibilityDelta)
    expect(updates[0]!.eloDelta).toBeGreaterThan(updates[1]!.eloDelta)
    expect(updates[0]!.xpDelta).toBeGreaterThan(updates[1]!.xpDelta)

    // Negative ripple lowers Elo & credibility without awarding XP
    const neg = computeChainedTrustUpdates({
      anchors: [{ userId: 'spammer', direction: -1 }],
      peerAgreements: [{ userA: 'spammer', userB: 'accomplice', sharedAgreements: 4 }],
    })
    expect(neg[0]!.credibilityDelta).toBeLessThan(0)
    expect(neg[0]!.eloDelta).toBeLessThan(0)
    expect(neg[0]!.xpDelta).toBe(0)
  })
})
