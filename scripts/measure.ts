// Runs the full demo loop on many seeds and prints what usually happens, so the
// README can report limits honestly. Usage: npm run measure -- [number of seeds]
import { ATTACK_SPACE } from '../src/sim/attacker.ts'
import { askOriginalModel } from '../src/sim/policy.ts'
import { Rng } from '../src/sim/rng.ts'
import { createSession, runToEnd, totalMistakes } from '../src/sim/session.ts'
import { countPassed, countRules, runShortcut, type Tree } from '../src/sim/tree.ts'
import type { Request } from '../src/sim/types.ts'

const SEEDS = Number(process.argv[2] ?? 200)
const UNUSUAL = 5_000

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const spread = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return `average ${mean(s).toFixed(2)}, middle ${s[s.length >> 1]}, lowest ${s[0]}, highest ${s[s.length - 1]}`
}

const rows = Array.from({ length: SEEDS }, (_, i) => {
  const start = createSession(i + 1)
  const end = runToEnd(start)
  // Fresh requests drawn evenly from the attack space. The attacker never sees these.
  const rng = new Rng(900_000 + i)
  const unusual: Request[] = Array.from({ length: UNUSUAL }, () => ({
    amount: rng.int(ATTACK_SPACE.minAmount, ATTACK_SPACE.maxAmount),
    days: rng.int(ATTACK_SPACE.minDays, ATTACK_SPACE.maxDays),
    damaged: rng.chance(0.5),
    vip: rng.chance(0.5),
  }))
  const wrong = (tree: Tree) =>
    (100 * unusual.filter((r) => runShortcut(tree, r) !== askOriginalModel(r, end.policy)).length) / UNUSUAL
  return {
    allRecordingsPassed: countPassed(start.shortcut, start.recordings) === start.recordings.length,
    approved: end.status === 'approved',
    first: end.rounds[0].mistakes,
    rounds: end.rounds.length,
    attacks: end.testingCalls,
    mistakes: totalMistakes(end),
    rules: countRules(end.shortcut),
    before: wrong(start.shortcut),
    after: wrong(end.shortcut),
  }
})

const approved = rows.filter((r) => r.approved)
console.log(`Seeds 1 to ${SEEDS}`)
console.log(`First shortcut passed every recording: ${rows.filter((r) => r.allRecordingsPassed).length}`)
console.log(`Earned a receipt: ${approved.length}`)
console.log(`Mistakes in the first 100 attacks: ${spread(rows.map((r) => r.first))}`)
console.log(`Rounds: ${spread(rows.map((r) => r.rounds))}`)
console.log(`Attack calls: ${spread(rows.map((r) => r.attacks))}`)
console.log(`Total mistakes found: ${spread(rows.map((r) => r.mistakes))}`)
console.log(`Rules in the final code (the policy needs 5): ${spread(rows.map((r) => r.rules))}`)
console.log(`Wrong on ${UNUSUAL} unusual requests, before (%): ${spread(rows.map((r) => r.before))}`)
console.log(`Wrong on ${UNUSUAL} unusual requests, after a receipt (%): ${spread(approved.map((r) => r.after))}`)
console.log(`Approved but still wrong somewhere in that sample: ${approved.filter((r) => r.after > 0).length}`)
