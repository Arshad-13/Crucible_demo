import { toCode } from '../sim/code.ts'
import { rareCases } from '../sim/explain.ts'
import { ORIGINAL_POLICY } from '../sim/policy.ts'
import type { Session } from '../sim/session.ts'
import { countPassed } from '../sim/tree.ts'
import { CodeBlock, PolicyList, type HeadingRef } from './shared.tsx'

export function LearnStep({ session, heading, onNext }: { session: Session; heading: HeadingRef; onNext: () => void }) {
  const { recordings, firstShortcut } = session
  const passed = countPassed(firstShortcut, recordings)
  return (
    <section className="learn" aria-labelledby="learn-title">
      <div className="intro">
        <h1 id="learn-title" ref={heading} tabIndex={-1}>
          <span className="figure good">
            {passed} of {recordings.length}
          </span>{' '}
          recorded cases passed
        </h1>
        <p className="lead">
          A refund agent asks a large AI model about every request. Crucible studied {recordings.length} past answers and
          wrote a <strong>shortcut</strong>: code that makes the same decision without the model.
        </p>
        <p className="lead">It looks perfect. But is it safe to trust?</p>
        <button type="button" className="button primary" onClick={onNext}>
          Next: attack this code
        </button>
      </div>

      <div>
        <h2>What the code learned</h2>
        <CodeBlock lines={toCode(firstShortcut)} name="Code learned from the recordings" />
      </div>

      <div className="panel grey">
        <h2>What the recordings rarely showed</h2>
        <dl className="rows">
          {rareCases(recordings, ORIGINAL_POLICY).map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>
                <strong>{row.count}</strong> of {recordings.length}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="panel blue">
        <h2>The real policy, checked in this order</h2>
        <PolicyList policy={ORIGINAL_POLICY} />
      </div>
    </section>
  )
}
