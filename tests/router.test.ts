import { describe, expect, it } from 'vitest'
import { DEFAULT_SEED } from '../src/sim/defaults.ts'
import { askOriginalModel } from '../src/sim/policy.ts'
import { isValid } from '../src/sim/receipt.ts'
import { routeRequest } from '../src/sim/router.ts'
import { changeRefundWindow, createSession, runToEnd, sendEveryday, sendLive, startRetest, totalMistakes, type Session } from '../src/sim/session.ts'
import { runShortcut } from '../src/sim/tree.ts'
import type { Request } from '../src/sim/types.ts'

const approved = runToEnd(createSession(DEFAULT_SEED))
const range = approved.receipt!.range
const normal: Request = { amount: 1_500, days: 20, damaged: false, vip: false }
const route = (s: Session, over: Partial<Request> = {}) => routeRequest({ ...normal, ...over }, s.shortcut, s.receipt, s.policy)

describe('router', () => {
  it('uses the shortcut with a valid receipt inside the tested range', () => {
    expect(route(approved)).toMatchObject({ handledBy: 'shortcut', reason: 'inside-tested-range', answer: 'refund' })
  })
  it('uses the original model when there is no receipt', () => {
    expect(route(createSession(DEFAULT_SEED))).toMatchObject({ handledBy: 'original model', reason: 'no-receipt' })
  })
  it('accepts the exact edges of the range and refuses one step beyond', () => {
    expect(route(approved, { amount: range.amount.min }).handledBy).toBe('shortcut')
    expect(route(approved, { amount: range.amount.max }).handledBy).toBe('shortcut')
    expect(route(approved, { days: range.days.max }).handledBy).toBe('shortcut')
    const outside = { handledBy: 'original model', reason: 'outside-tested-range' }
    expect(route(approved, { amount: range.amount.min - 1 })).toMatchObject({ ...outside, field: 'amount' })
    expect(route(approved, { amount: range.amount.max + 1 })).toMatchObject({ ...outside, field: 'amount', answer: 'ask a person' })
    expect(route(approved, { days: range.days.max + 1 })).toMatchObject({ ...outside, field: 'days' })
  })
  it('refuses a yes/no value that was never tested', () => {
    const receipt = { ...approved.receipt!, range: { ...range, vip: [false] } }
    expect(routeRequest({ ...normal, vip: true }, approved.shortcut, receipt, approved.policy)).toMatchObject({ handledBy: 'original model', field: 'vip' })
  })
  it('counts live calls apart from testing calls', () => {
    let s = sendLive(approved, normal).session
    s = sendLive(s, { ...normal, amount: 50_000 }).session
    expect(s.live).toEqual({ handledByShortcut: 1, handledByModel: 1 })
    expect(s.testingCalls).toBe(approved.testingCalls)
    const batch = sendEveryday(approved, 100)
    expect(batch.result.byShortcut + batch.result.byModel).toBe(100)
    expect(batch.session.live.handledByShortcut).toBe(batch.result.byShortcut)
  })
})

describe('policy change', () => {
  const changed = changeRefundWindow(approved, 15)

  it('cancels the receipt at once and sends everything to the original model', () => {
    expect(changed.policy).toMatchObject({ version: 2, standardDays: 15, vipDays: 45, damagedDays: 60 })
    expect(changed.receipt!.status).toBe('cancelled')
    expect(isValid(changed.receipt, changed.policy)).toBe(false)
    // The old code would now be wrong, and it is not used.
    expect(runShortcut(changed.shortcut, normal)).toBe('refund')
    expect(route(changed)).toMatchObject({ handledBy: 'original model', reason: 'receipt-cancelled', answer: 'reject' })
    expect(sendEveryday(changed, 100).result).toEqual({ sent: 100, byShortcut: 0, byModel: 100, wrong: 0 })
  })
  it('refuses a receipt from another policy version even if it is marked valid', () => {
    expect(routeRequest(normal, approved.shortcut, approved.receipt, changed.policy).handledBy).toBe('original model')
  })
  it('does not restore trust when the policy is changed back', () => {
    const back = changeRefundWindow(changed, 30)
    expect(back.policy.version).toBe(3)
    expect(route(back).handledBy).toBe('original model')
  })
  it('does nothing when the window stays the same', () => expect(changeRefundWindow(approved, 30)).toBe(approved))

  it.each([15, 20, 40])('earns a new receipt after re-testing with a %i-day window', (days) => {
    const start = startRetest(changeRefundWindow(approved, days))
    expect(start.recheck!.cases).toBe(approved.examples.length)
    expect(start.recheck!.mistakes).toBeGreaterThan(0)
    expect(start.testingCalls).toBe(approved.testingCalls + approved.examples.length)
    expect(routeRequest(normal, start.shortcut, start.receipt, start.policy).handledBy).toBe('original model')
    const done = runToEnd(start)
    expect(done.receipt).toMatchObject({
      status: 'valid',
      policyVersion: 2,
      casesRechecked: approved.examples.length,
      mistakesFound: start.recheck!.mistakes + totalMistakes(done),
    })
    expect(route(done)).toMatchObject({ handledBy: 'shortcut', answer: askOriginalModel(normal, done.policy) })
  })
})
