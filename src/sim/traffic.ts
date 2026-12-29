import { askOriginalModel, type Policy } from './policy.ts'
import type { Rng } from './rng.ts'
import type { Case, Request } from './types.ts'

export const RECORDING_COUNT = 300

const TYPICAL_AMOUNT = 1_200
const AVERAGE_DAYS = 12
const DAMAGED_SHARE = 0.06
const VIP_SHARE = 0.08

/** One everyday request: mostly small amounts and early days, few damaged, few VIPs. */
export function everydayRequest(rng: Rng): Request {
  const amount = Math.round(TYPICAL_AMOUNT * Math.exp(0.9 * rng.normal()))
  const days = Math.floor(-AVERAGE_DAYS * Math.log(1 - rng.next()))
  return {
    amount: Math.min(Math.max(amount, 50), 20_000),
    days: Math.min(days, 90),
    damaged: rng.chance(DAMAGED_SHARE),
    vip: rng.chance(VIP_SHARE),
  }
}

/** Past requests with the answers the original model gave at the time. */
export function recordTraffic(rng: Rng, policy: Policy, count = RECORDING_COUNT): Case[] {
  return Array.from({ length: count }, () => {
    const request = everydayRequest(rng)
    return { request, answer: askOriginalModel(request, policy) }
  })
}
