import results from '../data/real-model-test.json'

const { thinkingOn: on, thinkingOff: off } = results
const percent = (n: number) => `${n}%`
const whole = (n: number) => n.toLocaleString('en-IN')

/** Figures from a test recorded earlier. Kept apart from the live run, and labelled as not live. */
export function RealModelTest() {
  const rows: [string, string, string][] = [
    ['First code passed its 300 recordings', 'Yes', `Yes, in all ${off.runs} runs`],
    ['First 100 attacks that broke it', String(on.firstAttacksThatBrokeIt), String(Math.round(off.firstAttacksThatBrokeIt))],
    ['Wrong on unusual requests: recordings only', percent(on.unusual.recordingsOnly), percent(off.unusual.recordingsOnly)],
    ['… plus everyday requests', percent(on.unusual.plusEveryday), percent(off.unusual.plusEveryday)],
    ['… plus the same number of attacks', percent(on.unusual.plusAttacks), percent(off.unusual.plusAttacks)],
    ['The AI model itself broke the policy', percent(on.modelBreaksPolicyUnusual), percent(off.modelBreaksPolicyUnusual)],
    ['Receipt', `Earned after ${whole(on.attacksPerRun[0])} attacks`, `Refused in all ${off.runs} runs`],
  ]
  return (
    <details className="real-test">
      <summary>We also tested this with a real AI model. See the recorded results (not live).</summary>
      <p>
        On 29 December 2026, an open AI model (Qwen3 8B) played the refund agent in place of the fixed rules. It gave{' '}
        {whole(on.answers + off.answers)} answers, some with step-by-step thinking turned on and
        some with it off. “Wrong” means the code’s answer differed from the model’s.
      </p>
      <div className="real-table" tabIndex={0} role="region" aria-label="Recorded results with a real AI model">
        <table>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Thinking on ({on.runs} run)</th>
              <th scope="col">Thinking off (average of {off.runs} runs)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, a, b]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        When the model followed the policy, attacks repaired the code. When it did not, Crucible refused to approve the
        code. This is a small test of one model on one simple policy, with made-up requests.
      </p>
    </details>
  )
}
