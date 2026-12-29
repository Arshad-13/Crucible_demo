import type { Decision, Request } from './types.ts'

export interface Policy {
  /** Goes up by one on every change. Receipts are tied to it. */
  version: number
  /** Amounts above this go to a person. */
  personAbove: number
  damagedDays: number
  standardDays: number
  vipDays: number
}

export const ORIGINAL_POLICY: Policy = {
  version: 1,
  personAbove: 10_000,
  damagedDays: 60,
  standardDays: 30,
  vipDays: 45,
}

/** Which policy rule produced the answer. Used only to explain it in words. */
export type Rule = 'large-amount' | 'damaged' | 'vip-window' | 'standard-window' | 'too-late'

export interface Ruling {
  decision: Decision
  rule: Rule
}

/**
 * The refund policy. These fixed rules stand in for the large AI model.
 * The order of the checks matters.
 */
export function applyPolicy(request: Request, policy: Policy): Ruling {
  if (request.amount > policy.personAbove) return { decision: 'ask a person', rule: 'large-amount' }
  if (request.damaged && request.days <= policy.damagedDays) return { decision: 'refund', rule: 'damaged' }
  if (request.days <= policy.standardDays) return { decision: 'refund', rule: 'standard-window' }
  if (request.vip && request.days <= policy.vipDays) return { decision: 'refund', rule: 'vip-window' }
  return { decision: 'reject', rule: 'too-late' }
}

export function askOriginalModel(request: Request, policy: Policy): Decision {
  return applyPolicy(request, policy).decision
}
