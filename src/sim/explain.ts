import type { Policy } from './policy.ts'
import type { Attack } from './session.ts'
import type { Case, Request } from './types.ts'

export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`

/** For example: "₹8,718, day 40, VIP". */
export function describeRequest(r: Request): string {
  const parts = [rupees(r.amount), `day ${r.days}`]
  if (r.damaged) parts.push('damaged')
  if (r.vip) parts.push('VIP')
  return parts.join(', ')
}

const count = (cases: readonly Case[], test: (r: Request) => boolean) => cases.filter((c) => test(c.request)).length

/** The unusual requests that decide whether the recordings teach the whole policy. */
export function rareCases(recordings: readonly Case[], policy: Policy): { label: string; count: number }[] {
  return [
    { label: `Above ${rupees(policy.personAbove)}`, count: count(recordings, (r) => r.amount > policy.personAbove) },
    { label: `Damaged, after day ${policy.standardDays}`, count: count(recordings, (r) => r.damaged && r.days > policy.standardDays) },
    { label: `VIP, after day ${policy.standardDays}`, count: count(recordings, (r) => r.vip && r.days > policy.standardDays) },
  ]
}

export interface Explanation {
  /** What the policy says about this request. */
  policy: string
  /** Why the shortcut could not have learned it, counted from the recordings. */
  cause: string
}

export function explainMistake(attack: Attack, recordings: readonly Case[], policy: Policy): Explanation {
  return { policy: policyReason(attack, policy), cause: likelyCause(attack, recordings, policy) }
}

function policyReason({ request, rule }: Attack, policy: Policy): string {
  const { amount, days, damaged, vip } = request
  switch (rule) {
    case 'large-amount':
      return `Amounts above ${rupees(policy.personAbove)} go to a person. This one is ${rupees(amount)}.`
    case 'damaged':
      return `Damaged items get ${policy.damagedDays} days. This is day ${days}, so it should be a refund.`
    case 'vip-window':
      return `VIP customers get ${policy.vipDays} days. This is day ${days}, so it should be a refund.`
    case 'standard-window':
      return `Every customer gets ${policy.standardDays} days. This is day ${days}, so it should be a refund.`
    case 'too-late': {
      const [who, limit] = damaged
        ? ['Damaged items get', policy.damagedDays]
        : vip
          ? ['VIP customers get', policy.vipDays]
          : ['Ordinary requests get', policy.standardDays]
      return `${who} ${limit} days. Day ${days} is too late, so it should be rejected.`
    }
  }
}

function likelyCause({ request, rule, shortcutSays }: Attack, recordings: readonly Case[], policy: Policy): string {
  const { days, damaged, vip } = request
  const seen = (what: string, test: (r: Request) => boolean) => {
    const n = count(recordings, test)
    return n === 0
      ? `None of the ${recordings.length} recordings had ${what}, so the code never learned this rule.`
      : `Only ${n} of the ${recordings.length} recordings had ${what}, so the code had to guess.`
  }

  // The answer "ask a person" depends only on the amount, so the amount limit is to blame.
  if (rule === 'large-amount' || shortcutSays === 'ask a person') {
    return seen(`an amount above ${rupees(policy.personAbove)}`, (r) => r.amount > policy.personAbove)
  }
  if (days <= policy.standardDays) {
    return 'The code put its day limit in the wrong place, somewhere between two recordings.'
  }
  const late = policy.standardDays
  if (rule === 'damaged') return seen(`a damaged item after day ${late}`, (r) => r.damaged && r.days > late)
  if (rule === 'vip-window') return seen(`a VIP customer after day ${late}`, (r) => r.vip && r.days > late)
  // Too late, but the code refunded it.
  if (damaged) return seen(`a damaged item after day ${policy.damagedDays}`, (r) => r.damaged && r.days > policy.damagedDays)
  if (vip) return seen(`a VIP customer after day ${policy.vipDays}`, (r) => r.vip && r.days > policy.vipDays)
  return 'The code put its day limit in the wrong place, somewhere between two recordings.'
}

/** The mistake explained first: a late VIP customer if one was found, as in the PPT. */
export function clearestMistake(attacks: readonly Attack[]): Attack | null {
  const mistakes = attacks.filter((a) => a.mistake)
  const lateVips = mistakes.filter((a) => a.rule === 'vip-window')
  if (lateVips.length > 0) {
    return lateVips.reduce((a, b) => (Math.abs(b.request.days - 40) < Math.abs(a.request.days - 40) ? b : a))
  }
  return mistakes.find((a) => a.rule === 'damaged') ?? mistakes[0] ?? null
}
