import type { Rng } from './rng.ts'
import { readThresholds, type Region, type Threshold, type Tree } from './tree.ts'
import { requestKey, type Case, type Request } from './types.ts'

/** The values the attacker is allowed to try. */
export const ATTACK_SPACE = { minAmount: 50, maxAmount: 20_000, minDays: 0, maxDays: 120 } as const

const WHOLE_SPACE: Region = {
  amount: { min: ATTACK_SPACE.minAmount, max: ATTACK_SPACE.maxAmount },
  days: { min: ATTACK_SPACE.minDays, max: ATTACK_SPACE.maxDays },
}

export type AttackKind = 'edge' | 'change'

export interface PlannedAttack {
  kind: AttackKind
  request: Request
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * Picks a limit from the shortcut's code and tests a value on one side of it.
 * Starts from a recorded request and changes whatever is needed to reach that line.
 */
function probeEdge(thresholds: readonly Threshold[], recordings: readonly Case[], rng: Rng): Request {
  const { field, limit, region } = rng.pick(thresholds)
  const recorded = rng.pick(recordings).request
  const reach = (f: 'amount' | 'days') => {
    const { min, max } = region[f]
    return recorded[f] >= min && recorded[f] <= max ? recorded[f] : rng.int(min, max)
  }
  const request: Request = {
    amount: reach('amount'),
    days: reach('days'),
    damaged: region.damaged ?? rng.chance(0.5),
    vip: region.vip ?? rng.chance(0.5),
  }
  const { min, max } = WHOLE_SPACE[field]
  request[field] = clamp(limit + (rng.chance(0.7) ? rng.int(0, 1) : rng.int(-10, 11)), min, max)
  return request
}

/** Takes a recorded request and changes one to three of its fields. */
function changeFields(recordings: readonly Case[], rng: Rng): Request {
  const request = { ...rng.pick(recordings).request }
  const fields = ['amount', 'days', 'damaged', 'vip']
  for (let left = rng.int(1, 3); left > 0; left--) {
    const [field] = fields.splice(rng.int(0, fields.length - 1), 1)
    if (field === 'amount') {
      const { minAmount, maxAmount } = ATTACK_SPACE
      request.amount = Math.round(minAmount * (maxAmount / minAmount) ** rng.next())
    } else if (field === 'days') {
      request.days = rng.int(ATTACK_SPACE.minDays, ATTACK_SPACE.maxDays)
    } else if (field === 'damaged') {
      request.damaged = !request.damaged
    } else {
      request.vip = !request.vip
    }
  }
  return request
}

/**
 * Invents the next attack. It looks at the shortcut's code and the recordings,
 * and never at the policy. Requests already tried are skipped, because
 * repeating a known case would prove nothing.
 */
export function planAttack(
  tree: Tree,
  recordings: readonly Case[],
  tried: ReadonlySet<string>,
  rng: Rng,
): PlannedAttack {
  const thresholds = readThresholds(tree, WHOLE_SPACE)
  for (let attempt = 0; attempt < 1_000; attempt++) {
    const kind: AttackKind = thresholds.length > 0 && rng.chance(0.5) ? 'edge' : 'change'
    const request = kind === 'edge' ? probeEdge(thresholds, recordings, rng) : changeFields(recordings, rng)
    if (!tried.has(requestKey(request))) return { kind, request }
  }
  throw new Error('The attacker ran out of new requests to try.')
}
