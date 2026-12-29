import { describe, expect, it } from 'vitest'
import { ATTACK_SPACE, planAttack } from '../src/sim/attacker.ts'
import { toCode } from '../src/sim/code.ts'
import { DEFAULT_SEED } from '../src/sim/defaults.ts'
import { askOriginalModel, ORIGINAL_POLICY } from '../src/sim/policy.ts'
import { Rng } from '../src/sim/rng.ts'
import { attack, createSession, judge, runToEnd } from '../src/sim/session.ts'
import { countPassed, readThresholds, runShortcut, trainTree } from '../src/sim/tree.ts'
import { requestKey, type Case, type Request } from '../src/sim/types.ts'

const SPACE = {
  amount: { min: ATTACK_SPACE.minAmount, max: ATTACK_SPACE.maxAmount },
  days: { min: ATTACK_SPACE.minDays, max: ATTACK_SPACE.maxDays },
}
const anyRequest = (rng: Rng): Request => ({
  amount: rng.int(1, 25_000),
  days: rng.int(0, 130),
  damaged: rng.chance(0.5),
  vip: rng.chance(0.5),
})

/** Runs the printed code line by line, to prove the code on screen is the real shortcut. */
function runPrintedCode(lines: string[], r: Request): string {
  const indentOf = (line: string) => line.length - line.trimStart().length
  let i = 1
  for (;;) {
    const line = lines[i].trim()
    const answer = /^return "(.+)"$/.exec(line)
    if (answer) return answer[1]
    const test = /^(?:el)?if (?:(not )?(damaged|vip)|(amount|days) (<=|>) (\d+)):$/.exec(line)
    let holds = line === 'else:'
    if (test) {
      const [, not, flag, field, op, limit] = test
      if (flag) holds = r[flag as 'damaged' | 'vip'] !== Boolean(not)
      else {
        const value = r[field as 'amount' | 'days']
        holds = op === '<=' ? value <= Number(limit) : value > Number(limit)
      }
    } else if (!holds) throw new Error(`Cannot read: ${line}`)
    const indent = indentOf(lines[i])
    i++
    if (!holds) while (indentOf(lines[i]) > indent) i++
  }
}

describe('recordings', () => {
  const { recordings } = createSession(DEFAULT_SEED)
  it('repeats exactly for the same seed and differs for another', () => {
    expect(createSession(DEFAULT_SEED).recordings).toEqual(recordings)
    expect(createSession(DEFAULT_SEED + 1).recordings).not.toEqual(recordings)
  })
  it('has 300 mostly small, early requests with few damaged items and VIPs', () => {
    const share = (f: (r: Request) => boolean) => recordings.filter((c) => f(c.request)).length / recordings.length
    expect(recordings).toHaveLength(300)
    expect(share((r) => r.amount < 3_000)).toBeGreaterThan(0.7)
    expect(share((r) => r.days <= 30)).toBeGreaterThan(0.8)
    expect(share((r) => r.damaged)).toBeLessThan(0.15)
    expect(share((r) => r.vip)).toBeLessThan(0.15)
  })
  it('carries the answers the policy really gives', () => {
    for (const c of recordings) expect(c.answer).toBe(askOriginalModel(c.request, ORIGINAL_POLICY))
  })
})

describe('decision tree', () => {
  it('learns a limit halfway between two examples, not the policy limit', () => {
    const at = (days: number, answer: Case['answer']): Case => ({ request: { amount: 500, days, damaged: false, vip: false }, answer })
    expect(trainTree([at(10, 'refund'), at(50, 'reject')])).toMatchObject({ kind: 'number', field: 'days', limit: 30 })
    expect(trainTree([at(10, 'refund'), at(80, 'reject')])).toMatchObject({ kind: 'number', field: 'days', limit: 45 })
  })
  it('is printed as code that gives exactly the same answers', () => {
    const rng = new Rng(5)
    for (const seed of [DEFAULT_SEED, 1, 2, 3, 4]) {
      const start = createSession(seed)
      for (const tree of [start.shortcut, runToEnd(start).shortcut]) {
        const code = toCode(tree)
        for (let i = 0; i < 1_000; i++) {
          const r = anyRequest(rng)
          expect(runPrintedCode(code, r)).toBe(runShortcut(tree, r))
        }
      }
    }
  })
})

describe('default run', () => {
  const session = createSession(DEFAULT_SEED)
  it('passes all 300 recordings', () => expect(countPassed(session.shortcut, session.recordings)).toBe(300))
  it('gets a VIP customer on day 40 wrong', () => {
    const vip = { amount: 2_000, days: 40, damaged: false, vip: true }
    expect(judge(vip, session.shortcut, ORIGINAL_POLICY)).toMatchObject({ shortcutSays: 'reject', policySays: 'refund', mistake: true })
  })
  it('finds a VIP customer on day 40 in the first 100 attacks', () => {
    const found = attack(session, 100).rounds[0].attacks.filter((a) => a.mistake && a.request.vip && a.request.days === 40)
    expect(found.length).toBeGreaterThan(0)
  })
})

describe('attacker', () => {
  const { shortcut, recordings } = createSession(DEFAULT_SEED)
  it('tries both sides of every limit in the code and never repeats a request', () => {
    const rng = new Rng(1)
    const tried = new Set(recordings.map((c) => requestKey(c.request)))
    const requests = Array.from({ length: 500 }, () => {
      const { request } = planAttack(shortcut, recordings, tried, rng)
      expect(tried.has(requestKey(request))).toBe(false)
      tried.add(requestKey(request))
      return request
    })
    const thresholds = readThresholds(shortcut, SPACE)
    expect(thresholds.length).toBeGreaterThan(0)
    for (const { field, limit } of thresholds) {
      expect(requests.some((r) => r[field] === limit)).toBe(true)
      expect(requests.some((r) => r[field] === limit + 1)).toBe(true)
    }
  })
})
