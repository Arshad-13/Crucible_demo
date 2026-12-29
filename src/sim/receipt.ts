import type { Policy } from './policy.ts'
import type { Request } from './types.ts'

export interface TestedRange {
  amount: { min: number; max: number }
  days: { min: number; max: number }
  /** The flag values that were tried: normally both. */
  damaged: boolean[]
  vip: boolean[]
}

export interface Receipt {
  status: 'valid' | 'cancelled'
  policyVersion: number
  attacksRun: number
  /** Saved cases checked again because the policy changed. 0 for a first test. */
  casesRechecked: number
  /** Mistakes from the attacks and from the re-check together. */
  mistakesFound: number
  /** Attacks in a row that found nothing, all against the approved code. */
  cleanAttacks: number
  range: TestedRange
}

export function measureRange(requests: readonly Request[]): TestedRange {
  const range: TestedRange = {
    amount: { min: Infinity, max: -Infinity },
    days: { min: Infinity, max: -Infinity },
    damaged: [],
    vip: [],
  }
  for (const r of requests) {
    range.amount.min = Math.min(range.amount.min, r.amount)
    range.amount.max = Math.max(range.amount.max, r.amount)
    range.days.min = Math.min(range.days.min, r.days)
    range.days.max = Math.max(range.days.max, r.days)
    if (!range.damaged.includes(r.damaged)) range.damaged.push(r.damaged)
    if (!range.vip.includes(r.vip)) range.vip.push(r.vip)
  }
  return range
}

/** Names the first field outside the tested range, or null if all are inside. */
export function fieldOutsideRange(request: Request, range: TestedRange): keyof Request | null {
  if (request.amount < range.amount.min || request.amount > range.amount.max) return 'amount'
  if (request.days < range.days.min || request.days > range.days.max) return 'days'
  if (!range.damaged.includes(request.damaged)) return 'damaged'
  if (!range.vip.includes(request.vip)) return 'vip'
  return null
}

export function isValid(receipt: Receipt | null, policy: Policy): boolean {
  return receipt !== null && receipt.status === 'valid' && receipt.policyVersion === policy.version
}
