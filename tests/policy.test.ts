import { describe, expect, it } from 'vitest'
import { applyPolicy, askOriginalModel, ORIGINAL_POLICY as P } from '../src/sim/policy.ts'
import type { Request } from '../src/sim/types.ts'

const req = (over: Partial<Request>): Request => ({ amount: 1_000, days: 5, damaged: false, vip: false, ...over })
const ask = (over: Partial<Request>) => askOriginalModel(req(over), P)

describe('policy order', () => {
  it('checks the amount before everything else', () => {
    expect(applyPolicy(req({ amount: 10_001, damaged: true, vip: true }), P)).toEqual({ decision: 'ask a person', rule: 'large-amount' })
  })
  it('checks damage before the refund window', () => {
    expect(applyPolicy(req({ damaged: true, days: 5 }), P).rule).toBe('damaged')
  })
  it('refunds inside the window, then rejects everything else', () => {
    expect(applyPolicy(req({ days: 5 }), P).rule).toBe('standard-window')
    expect(applyPolicy(req({ days: 100 }), P)).toEqual({ decision: 'reject', rule: 'too-late' })
  })
})

describe('policy limits', () => {
  it.each([
    [{ days: 30 }, 'refund'],
    [{ days: 31 }, 'reject'],
    [{ days: 45, vip: true }, 'refund'],
    [{ days: 46, vip: true }, 'reject'],
    [{ days: 60, damaged: true }, 'refund'],
    [{ days: 61, damaged: true }, 'reject'],
    [{ days: 60, damaged: true, vip: true }, 'refund'],
    [{ days: 61, damaged: true, vip: true }, 'reject'],
    [{ amount: 10_000 }, 'refund'],
    [{ amount: 10_001 }, 'ask a person'],
    [{ amount: 10_000, days: 100 }, 'reject'],
    [{ amount: 10_001, days: 100 }, 'ask a person'],
  ] as const)('%o gives %s', (over, expected) => expect(ask(over)).toBe(expected))
})
