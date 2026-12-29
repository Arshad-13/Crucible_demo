import type { Case, Decision, FlagField, NumericField, Request } from './types.ts'

/** The learned shortcut: a decision tree. Numeric tests read "field <= limit". */
export type Tree = Leaf | NumericSplit | FlagSplit

export interface Leaf {
  kind: 'leaf'
  answer: Decision
}
export interface NumericSplit {
  kind: 'number'
  field: NumericField
  limit: number
  /** Followed when field <= limit. */
  yes: Tree
  no: Tree
}
export interface FlagSplit {
  kind: 'flag'
  field: FlagField
  /** Followed when the flag is true. */
  yes: Tree
  no: Tree
}

const DECISIONS: readonly Decision[] = ['ask a person', 'refund', 'reject']
const NUMERIC: readonly NumericField[] = ['amount', 'days']
const FLAGS: readonly FlagField[] = ['damaged', 'vip']

type Counts = [number, number, number]

/** Gini impurity times group size: 0 when every answer in the group is the same. */
function impurity(c: Counts): number {
  const n = c[0] + c[1] + c[2]
  return n === 0 ? 0 : n - (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) / n
}

function countAnswers(cases: readonly Case[]): Counts {
  const counts: Counts = [0, 0, 0]
  for (const c of cases) counts[DECISIONS.indexOf(c.answer)]++
  return counts
}

type Split = { score: number } & (
  | { kind: 'number'; field: NumericField; limit: number }
  | { kind: 'flag'; field: FlagField }
)

function bestSplit(cases: readonly Case[], total: Counts): Split | null {
  let best: Split | null = null
  const better = (score: number) => best === null || score < best.score - 1e-9

  for (const field of FLAGS) {
    const on = cases.filter((c) => c.request[field])
    if (on.length === 0 || on.length === cases.length) continue
    const yes = countAnswers(on)
    const no: Counts = [total[0] - yes[0], total[1] - yes[1], total[2] - yes[2]]
    const score = impurity(yes) + impurity(no)
    if (better(score)) best = { kind: 'flag', field, score }
  }

  for (const field of NUMERIC) {
    const sorted = [...cases].sort((a, b) => a.request[field] - b.request[field])
    const yes: Counts = [0, 0, 0]
    const no: Counts = [...total]
    for (let i = 0; i < sorted.length - 1; i++) {
      const k = DECISIONS.indexOf(sorted[i].answer)
      yes[k]++
      no[k]--
      const here = sorted[i].request[field]
      const next = sorted[i + 1].request[field]
      if (here === next) continue
      const score = impurity(yes) + impurity(no)
      // The limit goes halfway between the two nearest examples.
      if (better(score)) best = { kind: 'number', field, limit: Math.floor((here + next) / 2), score }
    }
  }
  return best
}

/**
 * Trains a standard decision tree (CART with Gini impurity) and grows it until
 * every example is answered correctly. It sees only the examples, never the policy.
 */
export function trainTree(cases: readonly Case[]): Tree {
  if (cases.length === 0) throw new Error('A decision tree needs at least one example.')
  const counts = countAnswers(cases)
  const commonest = DECISIONS[counts.indexOf(Math.max(...counts))]
  if (counts.filter((n) => n > 0).length === 1) return { kind: 'leaf', answer: commonest }

  const split = bestSplit(cases, counts)
  if (!split) return { kind: 'leaf', answer: commonest }

  const goesYes = (r: Request) => (split.kind === 'flag' ? r[split.field] : r[split.field] <= split.limit)
  const yes = trainTree(cases.filter((c) => goesYes(c.request)))
  const no = trainTree(cases.filter((c) => !goesYes(c.request)))
  if (yes.kind === 'leaf' && no.kind === 'leaf' && yes.answer === no.answer) return yes
  return split.kind === 'flag'
    ? { kind: 'flag', field: split.field, yes, no }
    : { kind: 'number', field: split.field, limit: split.limit, yes, no }
}

export function runShortcut(tree: Tree, request: Request): Decision {
  let node = tree
  while (node.kind !== 'leaf') {
    const yes = node.kind === 'flag' ? request[node.field] : request[node.field] <= node.limit
    node = yes ? node.yes : node.no
  }
  return node.answer
}

export function countPassed(tree: Tree, cases: readonly Case[]): number {
  return cases.filter((c) => runShortcut(tree, c.request) === c.answer).length
}

/** The requests that reach one line of the code. Both ends of each range are included. */
export interface Region {
  amount: { min: number; max: number }
  days: { min: number; max: number }
  damaged?: boolean
  vip?: boolean
}

/** A numeric limit written in the shortcut's code, and the requests that reach it. */
export interface Threshold {
  field: NumericField
  limit: number
  region: Region
}

/** Reads every numeric limit in the shortcut's code, with the conditions leading to it. */
export function readThresholds(tree: Tree, region: Region): Threshold[] {
  if (tree.kind === 'leaf') return []
  if (tree.kind === 'flag') {
    return [
      ...readThresholds(tree.yes, { ...region, [tree.field]: true }),
      ...readThresholds(tree.no, { ...region, [tree.field]: false }),
    ]
  }
  const { field, limit } = tree
  const { min, max } = region[field]
  return [
    { field, limit, region },
    ...readThresholds(tree.yes, { ...region, [field]: { min, max: Math.min(max, limit) } }),
    ...readThresholds(tree.no, { ...region, [field]: { min: Math.max(min, limit + 1), max } }),
  ]
}

export function countRules(tree: Tree): number {
  return tree.kind === 'leaf' ? 0 : 1 + countRules(tree.yes) + countRules(tree.no)
}
