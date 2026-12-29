import { toCode } from '../sim/code.ts'
import { rupees } from '../sim/explain.ts'
import { CLEAN_TARGET, ROUND_SIZE, totalMistakes, type Session } from '../sim/session.ts'
import type { Receipt } from '../sim/receipt.ts'
import { CodeBlock, type HeadingRef } from './shared.tsx'

interface Props {
  session: Session
  heading: HeadingRef
  busy: boolean
  onRun: () => void
  onRetest: () => void
  onNext: () => void
}

const number = (n: number) => n.toLocaleString('en-IN')

export function RepairStep({ session, heading, busy, onRun, onRetest, onNext }: Props) {
  const { status, rounds, receipt, recheck, policy } = session
  const attacks = rounds.length * ROUND_SIZE + session.current.length
  const lead = {
    learned: '',
    testing: `Each round adds ${ROUND_SIZE} attacks, with their correct answers, to the examples. The code is then learned again.`,
    approved: `After its last correction, the code faced ${CLEAN_TARGET} new attacks unchanged and got every one right.`,
    stopped: `The safe limit is ${session.maxRounds} rounds. The code never got ${CLEAN_TARGET} attacks in a row right, so it is not trusted.`,
    cancelled: 'The refund window changed, so the old test no longer counts. The original model answers everything until the code is tested again.',
  }[status]
  const title = {
    learned: '',
    testing: busy ? `Repairing: round ${rounds.length + (session.awaitingRepair ? 0 : 1)}` : 'Repair, then attack again',
    approved: `${number(session.cleanStreak)} attacks in a row found nothing`,
    stopped: 'Stopped: no receipt was issued',
    cancelled: 'The receipt was cancelled',
  }[status]
  const action =
    status === 'cancelled'
      ? { label: 'Test again with the new policy', run: onRetest }
      : status === 'testing'
        ? { label: `Repair until ${CLEAN_TARGET} attacks find nothing`, run: onRun }
        : { label: 'Next: try to break it', run: onNext }

  return (
    <section aria-labelledby="repair-title">
      <div className="headline">
        <div>
          <h1 id="repair-title" ref={heading} tabIndex={-1} className={status === 'stopped' || status === 'cancelled' ? 'bad' : undefined}>
            {title}
          </h1>
          <p className="lead">{lead}</p>
        </div>
        {/* One button throughout, so keyboard focus stays put when the work finishes. */}
        <button type="button" className="button primary" aria-disabled={busy} onClick={() => !busy && action.run()}>
          {busy ? 'Working…' : action.label}
        </button>
      </div>
      <p className="sr-only" role="status">
        {status === 'approved' && `Finished after ${rounds.length} rounds. A receipt was issued.`}
        {status === 'stopped' && 'Stopped at the safe limit. No receipt was issued.'}
      </p>

      <div className="repair">
        <div className="chart-box">
          <h2>Mistakes found in each round of {ROUND_SIZE} attacks</h2>
          {recheck && status !== 'cancelled' && (
            <p>
              Policy version {policy.version}. First, the old code was checked on {number(recheck.cases)} saved cases: it
              got <strong>{number(recheck.mistakes)}</strong> wrong{recheck.mistakes > 0 && ', so it was corrected before these rounds'}.
            </p>
          )}
          <RoundChart session={session} />
          <p className="note">
            {number(attacks)} attacks and {number(totalMistakes(session))} mistakes so far. Every attack is kept as a test.
          </p>
        </div>

        {receipt && <ReceiptCard receipt={receipt} />}

        <div className="new-code">
          <h2>{session.shortcut === session.firstShortcut ? 'The code so far' : 'The repaired code'}</h2>
          <CodeBlock lines={toCode(session.shortcut)} previous={toCode(session.firstShortcut)} name="Current code" />
          <p className="note">+ marks lines that were not in the first version.</p>
        </div>
      </div>
    </section>
  )
}

function RoundChart({ session }: { session: Session }) {
  const { rounds } = session
  const max = Math.max(10, ...rounds.map((r) => r.mistakes))
  return (
    <>
      <ol className="chart" aria-hidden="true">
        {rounds.map((r) => (
          <li key={r.number} title={`Round ${r.number}: ${r.mistakes} mistakes`} className={r.mistakes === 0 ? 'clean' : undefined}>
            <span className="value">{r.mistakes}</span>
            <span className="column" style={{ height: `${(r.mistakes / max) * 100}%` }} />
            <span className="round">{r.number}</span>
          </li>
        ))}
      </ol>
      <p className="chart-axis" aria-hidden="true">Round</p>
      <table className="sr-only">
        <caption>Mistakes found in each round</caption>
        <thead>
          <tr><th scope="col">Round</th><th scope="col">Mistakes</th></tr>
        </thead>
        <tbody>
          {rounds.map((r) => (
            <tr key={r.number}><td>{r.number}</td><td>{r.mistakes}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function tested(values: boolean[]): string {
  return values.length === 2 ? 'Yes and no' : values[0] ? 'Yes only' : 'No only'
}

function ReceiptCard({ receipt }: { receipt: Receipt }) {
  const { range } = receipt
  const valid = receipt.status === 'valid'
  return (
    <div className={valid ? 'receipt' : 'receipt cancelled'}>
      <div className="receipt-head">
        <h2>Receipt</h2>
        <span className="stamp">{valid ? 'Valid' : 'Cancelled'}</span>
      </div>
      <dl className="rows">
        <div><dt>Policy version</dt><dd>{receipt.policyVersion}</dd></div>
        <div><dt>Attacks run</dt><dd>{number(receipt.attacksRun)}</dd></div>
        {receipt.casesRechecked > 0 && (
          <div><dt>Saved cases checked again</dt><dd>{number(receipt.casesRechecked)}</dd></div>
        )}
        <div><dt>Mistakes found and fixed</dt><dd>{number(receipt.mistakesFound)}</dd></div>
        <div><dt>Last attacks with no mistake</dt><dd>{number(receipt.cleanAttacks)}</dd></div>
      </dl>
      <h3>Tested range</h3>
      <dl className="rows">
        <div><dt>Amount</dt><dd>{rupees(range.amount.min)} to {rupees(range.amount.max)}</dd></div>
        <div><dt>Days since delivery</dt><dd>{range.days.min} to {range.days.max}</dd></div>
        <div><dt>Damaged</dt><dd>{tested(range.damaged)}</dd></div>
        <div><dt>VIP</dt><dd>{tested(range.vip)}</dd></div>
      </dl>
      <p className="note">{valid ? 'Ends as soon as the policy changes.' : 'The policy changed after this test.'}</p>
    </div>
  )
}
