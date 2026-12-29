export type Decision = 'ask a person' | 'refund' | 'reject'

/** One refund request. Amounts are whole rupees; days are whole days since delivery. */
export interface Request {
  amount: number
  days: number
  damaged: boolean
  vip: boolean
}

/** A request together with the original model's answer to it. */
export interface Case {
  request: Request
  answer: Decision
}

export type NumericField = 'amount' | 'days'
export type FlagField = 'damaged' | 'vip'

export function requestKey(r: Request): string {
  return `${r.amount}|${r.days}|${r.damaged ? 1 : 0}|${r.vip ? 1 : 0}`
}
