import { askOriginalModel, type Policy } from './policy.ts'
import { fieldOutsideRange, isValid, type Receipt } from './receipt.ts'
import { runShortcut, type Tree } from './tree.ts'
import type { Decision, Request } from './types.ts'

export type RouteReason = 'inside-tested-range' | 'no-receipt' | 'receipt-cancelled' | 'outside-tested-range'

export interface Routed {
  handledBy: 'shortcut' | 'original model'
  reason: RouteReason
  /** Set when reason is 'outside-tested-range'. */
  field?: keyof Request
  /** The answer the customer receives. */
  answer: Decision
}

/** Uses the shortcut only when it is trusted for this request. Otherwise asks the model. */
export function routeRequest(request: Request, shortcut: Tree, receipt: Receipt | null, policy: Policy): Routed {
  const useModel = (reason: RouteReason, field?: keyof Request): Routed => ({
    handledBy: 'original model',
    reason,
    field,
    answer: askOriginalModel(request, policy),
  })
  if (receipt === null) return useModel('no-receipt')
  if (!isValid(receipt, policy)) return useModel('receipt-cancelled')
  const outside = fieldOutsideRange(request, receipt.range)
  if (outside) return useModel('outside-tested-range', outside)
  return { handledBy: 'shortcut', reason: 'inside-tested-range', answer: runShortcut(shortcut, request) }
}
