import { describe, expect, it } from 'vitest'
import { DEFAULT_SEED } from '../src/sim/defaults.ts'
import { attack, CLEAN_TARGET, createSession, ROUND_SIZE, runToEnd, settleRound, totalMistakes } from '../src/sim/session.ts'
import { countPassed } from '../src/sim/tree.ts'

describe('attack rounds', () => {
  it('gives the same result one attack at a time or all at once', () => {
    let slow = createSession(DEFAULT_SEED)
    for (let i = 0; i < ROUND_SIZE; i++) slow = attack(slow, 1)
    expect(slow).toEqual(attack(createSession(DEFAULT_SEED), ROUND_SIZE))
  })
  it('stops at the end of a round until the repair is done', () => {
    const s = attack(createSession(DEFAULT_SEED), 999)
    expect(s.rounds).toHaveLength(1)
    expect(s.awaitingRepair).toBe(true)
    expect(attack(s, 10)).toBe(s)
  })
})

describe('repair loop', () => {
  it('adds every attack with its correct answer and passes them all after retraining', () => {
    const before = attack(createSession(DEFAULT_SEED), ROUND_SIZE)
    const after = settleRound(before)
    expect(after.examples).toHaveLength(400)
    expect(countPassed(before.shortcut, after.examples)).toBe(400 - before.rounds[0].mistakes)
    expect(countPassed(after.shortcut, after.examples)).toBe(400)
  })

  it.each([DEFAULT_SEED, 1, 2, 3, 4, 5])('seed %i: approves only after 300 clean attacks on unchanged code', (seed) => {
    let s = createSession(seed)
    const codeInRound: unknown[] = []
    while (s.status === 'learned' || s.status === 'testing') {
      codeInRound.push(s.shortcut)
      s = settleRound(attack(s, ROUND_SIZE))
      if (s.status === 'testing') expect(s.receipt).toBeNull()
    }
    expect(s.status).toBe('approved')
    expect(s.rounds.slice(-3).map((r) => r.mistakes)).toEqual([0, 0, 0])
    for (const code of codeInRound.slice(-3)) expect(code).toBe(s.shortcut)
    expect(countPassed(s.shortcut, s.examples)).toBe(s.examples.length)
  })

  it('writes a receipt that matches the run', () => {
    const s = runToEnd(createSession(DEFAULT_SEED))
    const all = s.rounds.flatMap((r) => r.attacks)
    expect(s.receipt).toMatchObject({
      status: 'valid',
      policyVersion: 1,
      attacksRun: all.length,
      mistakesFound: all.filter((a) => a.mistake).length,
      cleanAttacks: CLEAN_TARGET,
    })
    expect(s.testingCalls).toBe(all.length)
    expect(totalMistakes(s)).toBe(all.filter((a) => a.mistake).length)
    const days = s.examples.map((c) => c.request.days)
    expect(s.receipt!.range.days).toEqual({ min: Math.min(...days), max: Math.max(...days) })
  })

  it('stops without a receipt when it reaches the maximum number of rounds', () => {
    const s = runToEnd(createSession(DEFAULT_SEED, 2))
    expect(s.status).toBe('stopped')
    expect(s.rounds).toHaveLength(2)
    expect(s.receipt).toBeNull()
  })
})
