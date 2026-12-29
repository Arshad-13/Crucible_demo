import { planAttack, type AttackKind } from './attacker.ts'
import { applyPolicy, askOriginalModel, ORIGINAL_POLICY, type Policy, type Rule } from './policy.ts'
import { measureRange, type Receipt } from './receipt.ts'
import { Rng } from './rng.ts'
import { routeRequest, type Routed } from './router.ts'
import { everydayRequest, recordTraffic } from './traffic.ts'
import { countPassed, runShortcut, trainTree, type Tree } from './tree.ts'
import { requestKey, type Case, type Decision, type Request } from './types.ts'

export const ROUND_SIZE = 100
export const CLEAN_TARGET = 300
export const MAX_ROUNDS = 40

/** One attack after the judge has compared the two answers. */
export interface Attack {
  number: number
  kind: AttackKind
  request: Request
  shortcutSays: Decision
  policySays: Decision
  rule: Rule
  mistake: boolean
}

export interface Round {
  number: number
  attacks: Attack[]
  mistakes: number
}

export type Status =
  | 'learned' // trained on the recordings, not attacked yet
  | 'testing' // attacks and repairs are under way
  | 'approved' // 300 attacks in a row found nothing
  | 'stopped' // reached MAX_ROUNDS without earning a receipt
  | 'cancelled' // the policy changed, so the receipt no longer counts

export interface LiveCounts {
  handledByShortcut: number
  handledByModel: number
}

/** The whole demo at one moment. Every function below returns a new session. */
export interface Session {
  seed: number
  maxRounds: number
  rngState: number
  policy: Policy
  status: Status

  recordings: Case[]
  firstShortcut: Tree
  shortcut: Tree

  /** Recordings plus every settled attack, with the original model's answers. */
  examples: Case[]
  tried: Set<string>

  /** The attack round shown in step 2, and the policy it was judged against. */
  firstRound: Round | null

  /** Rounds in the current test. A policy change starts a new test. */
  rounds: Round[]
  /** Attacks done so far in the round now running. */
  current: Attack[]
  /** Set when a full round is waiting to be repaired. */
  awaitingRepair: boolean
  cleanStreak: number
  /** After a policy change: how the old code did on the saved cases. */
  recheck: { cases: number; mistakes: number } | null

  receipt: Receipt | null
  testingCalls: number
  live: LiveCounts
}

export function createSession(seed: number, maxRounds = MAX_ROUNDS): Session {
  const rng = new Rng(seed)
  const policy = ORIGINAL_POLICY
  const recordings = recordTraffic(rng, policy)
  const shortcut = trainTree(recordings)
  return {
    seed,
    maxRounds,
    rngState: rng.state,
    policy,
    status: 'learned',
    recordings,
    firstShortcut: shortcut,
    shortcut,
    examples: recordings,
    tried: new Set(recordings.map((c) => requestKey(c.request))),
    firstRound: null,
    rounds: [],
    current: [],
    awaitingRepair: false,
    cleanStreak: 0,
    recheck: null,
    receipt: null,
    testingCalls: 0,
    live: { handledByShortcut: 0, handledByModel: 0 },
  }
}

/** The judge: the policy's answer is right, and any difference is a mistake. */
export function judge(request: Request, shortcut: Tree, policy: Policy) {
  const shortcutSays = runShortcut(shortcut, request)
  const { decision: policySays, rule } = applyPolicy(request, policy)
  return { shortcutSays, policySays, rule, mistake: shortcutSays !== policySays }
}

/** Runs up to `count` attacks, stopping at the end of the round. */
export function attack(session: Session, count: number): Session {
  const running = session.status === 'learned' || session.status === 'testing'
  if (!running || session.awaitingRepair) return session

  const rng = new Rng(session.rngState)
  const tried = new Set(session.tried)
  const current = [...session.current]
  const before = session.rounds.length * ROUND_SIZE
  const todo = Math.min(count, ROUND_SIZE - current.length)
  for (let i = 0; i < todo; i++) {
    const { kind, request } = planAttack(session.shortcut, session.recordings, tried, rng)
    tried.add(requestKey(request))
    current.push({ number: before + current.length + 1, kind, request, ...judge(request, session.shortcut, session.policy) })
  }

  const next: Session = {
    ...session,
    status: 'testing',
    rngState: rng.state,
    tried,
    current,
    testingCalls: session.testingCalls + todo,
  }
  if (current.length < ROUND_SIZE) return next

  const round: Round = {
    number: session.rounds.length + 1,
    attacks: current,
    mistakes: current.filter((a) => a.mistake).length,
  }
  return {
    ...next,
    current: [],
    awaitingRepair: true,
    rounds: [...session.rounds, round],
    firstRound: session.firstRound ?? round,
  }
}

/**
 * Finishes a round. The attack cases join the examples with their correct
 * answers. If there were mistakes, the shortcut is retrained and the clean
 * streak restarts. If there were none, the code is left alone, so the 300
 * clean attacks are always against exactly the code that gets approved.
 */
export function settleRound(session: Session): Session {
  if (!session.awaitingRepair) return session
  const round = session.rounds[session.rounds.length - 1]
  const examples = [...session.examples, ...round.attacks.map((a) => ({ request: a.request, answer: a.policySays }))]
  const clean = round.mistakes === 0
  const next: Session = {
    ...session,
    awaitingRepair: false,
    examples,
    shortcut: clean ? session.shortcut : trainTree(examples),
    cleanStreak: clean ? session.cleanStreak + round.attacks.length : 0,
  }
  if (next.cleanStreak >= CLEAN_TARGET) return { ...next, status: 'approved', receipt: writeReceipt(next) }
  if (next.rounds.length >= next.maxRounds) return { ...next, status: 'stopped' }
  return next
}

function writeReceipt(session: Session): Receipt {
  return {
    status: 'valid',
    policyVersion: session.policy.version,
    attacksRun: session.rounds.length * ROUND_SIZE,
    casesRechecked: session.recheck?.cases ?? 0,
    mistakesFound: totalMistakes(session) + (session.recheck?.mistakes ?? 0),
    cleanAttacks: session.cleanStreak,
    range: measureRange(session.examples.map((c) => c.request)),
  }
}

/** Mistakes found by the attacks in the current test. */
export function totalMistakes(session: Session): number {
  return session.rounds.reduce((sum, r) => sum + r.mistakes, 0)
}

/** Runs attack and repair rounds until the test ends. The interface does this in small steps. */
export function runToEnd(session: Session): Session {
  let s = session
  do s = settleRound(attack(s, ROUND_SIZE))
  while (s.status === 'testing')
  return s
}

/** Changing the refund window cancels the receipt at once. Changing it back does not restore it. */
export function changeRefundWindow(session: Session, standardDays: number): Session {
  if (standardDays === session.policy.standardDays) return session
  return {
    ...session,
    policy: { ...session.policy, standardDays, version: session.policy.version + 1 },
    status: 'cancelled',
    receipt: session.receipt && { ...session.receipt, status: 'cancelled' },
    current: [],
    awaitingRepair: false,
    cleanStreak: 0,
  }
}

/**
 * Starts a new test after a policy change. Saved answers are out of date, so the
 * original model answers every saved case again, and those calls are counted.
 * If the old code now gets any of them wrong, it is retrained before new attacks.
 */
export function startRetest(session: Session): Session {
  if (session.status !== 'cancelled') return session
  const examples = session.examples.map(({ request }) => ({ request, answer: askOriginalModel(request, session.policy) }))
  const mistakes = examples.length - countPassed(session.shortcut, examples)
  return {
    ...session,
    status: 'testing',
    examples,
    shortcut: mistakes === 0 ? session.shortcut : trainTree(examples),
    recheck: { cases: examples.length, mistakes },
    rounds: [],
    current: [],
    cleanStreak: 0,
    testingCalls: session.testingCalls + examples.length,
  }
}

/** Sends one live request through the router and counts who handled it. */
export function sendLive(session: Session, request: Request): { session: Session; routed: Routed } {
  const routed = routeRequest(request, session.shortcut, session.receipt, session.policy)
  const byShortcut = routed.handledBy === 'shortcut'
  return {
    routed,
    session: {
      ...session,
      live: {
        handledByShortcut: session.live.handledByShortcut + (byShortcut ? 1 : 0),
        handledByModel: session.live.handledByModel + (byShortcut ? 0 : 1),
      },
    },
  }
}

export interface BatchResult {
  sent: number
  byShortcut: number
  byModel: number
  wrong: number
}

/** Sends a batch of new everyday requests through the router. */
export function sendEveryday(session: Session, count: number): { session: Session; result: BatchResult } {
  const rng = new Rng(session.rngState)
  const result: BatchResult = { sent: count, byShortcut: 0, byModel: 0, wrong: 0 }
  let s = session
  for (let i = 0; i < count; i++) {
    const request = everydayRequest(rng)
    const { session: after, routed } = sendLive(s, request)
    s = after
    if (routed.handledBy === 'shortcut') result.byShortcut++
    else result.byModel++
    if (routed.answer !== askOriginalModel(request, s.policy)) result.wrong++
  }
  return { session: { ...s, rngState: rng.state }, result }
}
