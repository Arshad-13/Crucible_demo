// Finds the default run. It only chooses a seed: no data or result is edited.
// The default is the SMALLEST seed that tells the story on slide 3 of the PPT.
import { toCode } from '../src/sim/code.ts'
import { ORIGINAL_POLICY } from '../src/sim/policy.ts'
import { attack, createSession, judge, ROUND_SIZE, runToEnd } from '../src/sim/session.ts'
import { countPassed, countRules } from '../src/sim/tree.ts'

const vipDay40 = { amount: 2_000, days: 40, damaged: false, vip: true }

for (let seed = 1; seed <= 200_000; seed++) {
  const s = createSession(seed)
  // 1. The first shortcut passes every recording.
  if (countPassed(s.shortcut, s.recordings) !== s.recordings.length) continue
  // 2. It gets a VIP customer on day 40 wrong.
  if (!judge(vipDay40, s.shortcut, ORIGINAL_POLICY).mistake) continue
  // 3. No recorded VIP customer asked after day 30, as slide 3 says.
  if (s.recordings.some(({ request: r }) => r.vip && r.days > 30)) continue
  // 4. The code is short and learned both "10,000-ish" and exactly "30 days".
  const code = toCode(s.shortcut).join('\n')
  if (countRules(s.shortcut) > 4 || !/days (<=|>) 30\b/.test(code) || !code.includes('amount')) continue
  // 5. One of the first 100 attacks is that VIP customer on day 40.
  const [round] = attack(s, ROUND_SIZE).rounds
  const hit = round.attacks.find((a) => a.mistake && a.rule === 'vip-window' && a.request.days === 40)
  if (!hit) continue
  // 6. The run earns a receipt.
  const end = runToEnd(s)
  if (end.status !== 'approved') continue

  console.log(`Default seed: ${seed}\n\n${code}\n`)
  console.log('Attack that found it:', hit)
  console.log('Mistakes per round:', end.rounds.map((r) => r.mistakes).join(' '))
  console.log(`\n${toCode(end.shortcut).join('\n')}\n`, end.receipt)
  break
}
