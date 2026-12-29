import { describe, expect, it } from 'vitest'
import { DEFAULT_SEED } from '../src/sim/defaults.ts'
import { clearestMistake, explainMistake, rareCases } from '../src/sim/explain.ts'
import { ORIGINAL_POLICY as P } from '../src/sim/policy.ts'
import { attack, createSession, ROUND_SIZE } from '../src/sim/session.ts'

const firstRound = (seed: number) => {
  const s = attack(createSession(seed), ROUND_SIZE)
  return { recordings: s.recordings, mistakes: s.rounds[0].attacks.filter((a) => a.mistake), attacks: s.rounds[0].attacks }
}

describe('explanations', () => {
  it('explains the late VIP customer first in the default run', () => {
    const { attacks, recordings } = firstRound(DEFAULT_SEED)
    const mistake = clearestMistake(attacks)!
    expect(mistake).toMatchObject({ shortcutSays: 'reject', policySays: 'refund', request: { days: 40, vip: true, damaged: false } })
    expect(explainMistake(mistake, recordings, P)).toEqual({
      policy: 'VIP customers get 45 days. This is day 40, so it should be a refund.',
      cause: 'None of the 300 recordings had a VIP customer after day 30, so the code never learned this rule.',
    })
  })

  it('states the right answer, blames the right field and counts real recordings, over many runs', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { mistakes, recordings } = firstRound(seed)
      const [largeAmounts] = rareCases(recordings, P)
      for (const m of mistakes) {
        const { policy, cause } = explainMistake(m, recordings, P)
        expect(policy).toContain({ refund: 'should be a refund', reject: 'should be rejected', 'ask a person': 'go to a person' }[m.policySays])
        const aboutAmount = m.policySays === 'ask a person' || m.shortcutSays === 'ask a person'
        expect(cause.includes('an amount above')).toBe(aboutAmount)
        if (aboutAmount) expect(cause).toContain(largeAmounts.count === 0 ? 'None of the 300' : `Only ${largeAmounts.count} of the 300`)
        if (cause.includes('damaged item')) expect(m.request.damaged).toBe(true)
        if (cause.includes('VIP customer')) expect(m.request.vip).toBe(true)
      }
    }
  })
})
