import { useState } from 'react'
import { clearestMistake, describeRequest, explainMistake } from '../sim/explain.ts'
import { ORIGINAL_POLICY } from '../sim/policy.ts'
import { ROUND_SIZE, type Attack, type Session } from '../sim/session.ts'
import { RequestMap } from './RequestMap.tsx'
import { ANSWER, type HeadingRef } from './shared.tsx'

interface Props {
  session: Session
  heading: HeadingRef
  busy: boolean
  onRun: () => void
  onNext: () => void
}

export function AttackStep({ session, heading, busy, onRun, onNext }: Props) {
  const [chosen, setChosen] = useState<Attack | null>(null)
  const done = session.firstRound !== null
  const attacks = session.firstRound?.attacks ?? session.current
  const mistakes = attacks.filter((a) => a.mistake)
  const selected = chosen && attacks.includes(chosen) ? chosen : clearestMistake(attacks)
  // Step 4 opens only after this round, so it is always judged by the original policy.
  const why = selected && explainMistake(selected, session.recordings, ORIGINAL_POLICY)

  return (
    <section aria-labelledby="attack-title">
      <div className="headline">
        <div>
          <h1 id="attack-title" ref={heading} tabIndex={-1}>
            {attacks.length === 0 ? (
              'Now try to break the code'
            ) : (
              <>
                <span className="figure bad">
                  {mistakes.length} of {attacks.length}
                </span>{' '}
                attacks broke the code
              </>
            )}
          </h1>
          <p className="lead">
            {done
              ? 'This is the same code that passed every recorded case. Attacks reached requests the recordings never showed.'
              : 'An attack is a made-up request, designed to expose a mistake. The policy’s answer counts as correct.'}
          </p>
        </div>
        {/* One button throughout, so keyboard focus stays put when the attacks finish. */}
        <button type="button" className="button primary" aria-disabled={busy} onClick={() => !busy && (done ? onNext() : onRun())}>
          {busy ? 'Attacking…' : done ? 'Next: repair the code' : `Run ${ROUND_SIZE} attacks`}
        </button>
      </div>
      <p className="sr-only" role="status">
        {done ? `Finished. ${mistakes.length} of ${attacks.length} attacks broke the code.` : ''}
      </p>

      <div className="attack">
        <RequestMap recordings={session.recordings} attacks={attacks} selected={selected} onSelect={setChosen} />

        <div className="findings">
          {selected && why ? (
            <div className="panel orange explained">
              <h2>{describeRequest(selected.request)}</h2>
              <dl className="versus">
                <div>
                  <dt>Code says</dt>
                  <dd className="bad">{ANSWER[selected.shortcutSays]}</dd>
                </div>
                <div>
                  <dt>Policy says</dt>
                  <dd className="good">{ANSWER[selected.policySays]}</dd>
                </div>
              </dl>
              <p>
                {why.policy} {why.cause}
              </p>
            </div>
          ) : (
            <div className="panel grey">
              <h2>How the attacks are made</h2>
              <ul>
                <li>Read each limit in the code, then test values on both sides of it.</li>
                <li>Take a recorded request and change one to three of its fields.</li>
              </ul>
              <p>The attacker reads only the code and the recordings. It never sees the policy.</p>
            </div>
          )}

          {mistakes.length > 0 && (
            <div className="table-box" tabIndex={0} role="region" aria-label="Mistakes found">
              <table>
                <caption className="sr-only">Mistakes found. Choose a request to have it explained.</caption>
                <thead>
                  <tr>
                    <th scope="col">Attack</th>
                    <th scope="col">Request</th>
                    <th scope="col">Code says</th>
                    <th scope="col">Policy says</th>
                  </tr>
                </thead>
                <tbody>
                  {mistakes.map((a) => (
                    <tr key={a.number} className={a === selected ? 'selected' : undefined}>
                      <td>{a.number}</td>
                      <td>
                        <button type="button" className="row-button" aria-pressed={a === selected} onClick={() => setChosen(a)}>
                          {describeRequest(a.request)}
                        </button>
                      </td>
                      <td>{ANSWER[a.shortcutSays]}</td>
                      <td>{ANSWER[a.policySays]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
