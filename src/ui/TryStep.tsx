import { useEffect, useRef, useState, type FormEvent } from 'react'
import { rupees } from '../sim/explain.ts'
import { isValid } from '../sim/receipt.ts'
import type { Routed } from '../sim/router.ts'
import { judge, sendEveryday, sendLive, type BatchResult, type Session } from '../sim/session.ts'
import type { Decision, Request } from '../sim/types.ts'
import { ANSWER, PolicyList, type HeadingRef } from './shared.tsx'

interface Props {
  session: Session
  heading: HeadingRef
  onSession: (session: Session) => void
  onChangeWindow: (days: number) => void
  onRetest: () => void
}

const WINDOWS = [15, 20, 30, 40]
const BATCH = 100

const EXAMPLES: { label: string; request: Request }[] = [
  { label: 'VIP, day 40', request: { amount: 2_000, days: 40, damaged: false, vip: true } },
  { label: 'Ordinary, day 25', request: { amount: 1_500, days: 25, damaged: false, vip: false } },
  { label: 'Damaged, day 61', request: { amount: 900, days: 61, damaged: true, vip: false } },
  { label: '₹50,000', request: { amount: 50_000, days: 5, damaged: false, vip: false } },
]

interface Result {
  request: Request
  routed: Routed
  shortcutSays: Decision
  policySays: Decision
  mistake: boolean
}

/** Reads a whole number typed by a person, or null if it is not one. */
function wholeNumber(text: string, min: number): number | null {
  const clean = text.replace(/[₹,\s]/g, '')
  const value = Number(clean)
  return /^\d+$/.test(clean) && value >= min && value <= 1_000_000_000 ? value : null
}

function reasonFor({ routed }: Result, session: Session): string {
  const range = session.receipt?.range
  switch (routed.reason) {
    case 'inside-tested-range':
      return 'The receipt is valid and every field is inside the tested range.'
    case 'no-receipt':
      return 'The code has no receipt, so it may not answer.'
    case 'receipt-cancelled':
      return 'The policy changed, so the code is switched off.'
    case 'outside-tested-range':
      if (routed.field === 'amount' && range) return `The amount is outside the tested range, ${rupees(range.amount.min)} to ${rupees(range.amount.max)}.`
      if (routed.field === 'days' && range) return `The day is outside the tested range, ${range.days.min} to ${range.days.max}.`
      return 'This kind of request was never tested.'
  }
}

export function TryStep({ session, heading, onSession, onChangeWindow, onRetest }: Props) {
  const { policy, receipt, live } = session
  const [form, setForm] = useState({ amount: '2000', days: '40', damaged: false, vip: true })
  const [errors, setErrors] = useState<{ amount?: string; days?: string }>({})
  const [result, setResult] = useState<Result | null>(null)
  const [batch, setBatch] = useState<BatchResult | null>(null)
  const on = isValid(receipt, policy)

  // Brings a new answer into view on small screens. Does nothing if it is already visible.
  const outcome = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (result || batch) outcome.current?.scrollIntoView({ block: 'nearest' })
  }, [result, batch])

  const send = (request: Request) => {
    const { session: next, routed } = sendLive(session, request)
    onSession(next)
    setBatch(null)
    setResult({ request, routed, ...judge(request, session.shortcut, policy) })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const amount = wholeNumber(form.amount, 1)
    const days = wholeNumber(form.days, 0)
    setErrors({
      amount: amount === null ? 'Enter whole rupees, 1 or more.' : undefined,
      days: days === null ? 'Enter whole days, 0 or more.' : undefined,
    })
    if (amount === null || days === null) {
      document.getElementById(amount === null ? 'amount' : 'days')?.focus()
      return
    }
    send({ amount, days, damaged: form.damaged, vip: form.vip })
  }

  const useExample = (request: Request) => {
    setErrors({})
    setForm({ ...request, amount: String(request.amount), days: String(request.days) })
    send(request)
  }

  const sendBatch = () => {
    const { session: next, result: counts } = sendEveryday(session, BATCH)
    onSession(next)
    setResult(null)
    setBatch(counts)
  }

  const changeWindow = (days: number) => {
    setResult(null)
    setBatch(null)
    onChangeWindow(days)
  }

  return (
    <section aria-labelledby="try-title">
      <h1 id="try-title" ref={heading} tabIndex={-1}>
        Try to break it yourself
      </h1>

      <div className={on ? 'switch on' : 'switch off'} role="status">
        <p className="switch-state">
          Shortcut <strong>{on ? 'ON' : 'OFF'}</strong>
        </p>
        <p>
          {on
            ? `Its receipt is valid for policy version ${policy.version}. It answers requests inside the tested range.`
            : receipt
              ? `The policy is now version ${policy.version}, and the receipt was for version ${receipt.policyVersion}. The original model answers every request.`
              : 'It never earned a receipt. The original model answers every request.'}
        </p>
        {!on && receipt && (
          <button type="button" className="button primary" onClick={onRetest}>
            Test the code again
          </button>
        )}
      </div>

      <div className="try">
        <div className="request">
          <h2>Enter any refund request</h2>
          <form onSubmit={submit} noValidate>
            <div className="fields">
              <div className="field">
                <label htmlFor="amount">Amount (₹)</label>
                <input
                  id="amount"
                  inputMode="numeric"
                  autoComplete="off"
                  value={form.amount}
                  aria-invalid={errors.amount !== undefined}
                  aria-describedby={errors.amount ? 'amount-error' : undefined}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
                {errors.amount && <p id="amount-error" className="error">{errors.amount}</p>}
              </div>
              <div className="field">
                <label htmlFor="days">Days since delivery</label>
                <input
                  id="days"
                  inputMode="numeric"
                  autoComplete="off"
                  value={form.days}
                  aria-invalid={errors.days !== undefined}
                  aria-describedby={errors.days ? 'days-error' : undefined}
                  onChange={(e) => setForm({ ...form, days: e.target.value })}
                />
                {errors.days && <p id="days-error" className="error">{errors.days}</p>}
              </div>
              <label className="check">
                <input type="checkbox" checked={form.damaged} onChange={(e) => setForm({ ...form, damaged: e.target.checked })} />
                Damaged
              </label>
              <label className="check">
                <input type="checkbox" checked={form.vip} onChange={(e) => setForm({ ...form, vip: e.target.checked })} />
                VIP
              </label>
              <button type="submit" className="button primary">
                Send request
              </button>
            </div>
          </form>
          <div className="examples">
            <span id="examples-label">Or send one of these:</span>
            <div role="group" aria-labelledby="examples-label">
              {EXAMPLES.map((e) => (
                <button key={e.label} type="button" className="button small" onClick={() => useExample(e.request)}>
                  {e.label}
                </button>
              ))}
              <button type="button" className="button small" onClick={sendBatch}>
                {BATCH} everyday ones
              </button>
            </div>
          </div>

          <div ref={outcome} aria-live="polite" className="outcome">
            {result && (
              <>
                <dl className="answers">
                  <div className={result.mistake ? 'panel orange' : 'panel grey'}>
                    <dt>Shortcut’s answer</dt>
                    <dd>{ANSWER[result.shortcutSays]}</dd>
                    {result.routed.handledBy !== 'shortcut' && <dd className="small">Not used</dd>}
                  </div>
                  <div className="panel grey">
                    <dt>Policy’s answer</dt>
                    <dd>{ANSWER[result.policySays]}</dd>
                    {result.routed.handledBy === 'shortcut' && <dd className="small">For comparison</dd>}
                  </div>
                  <div className={result.routed.handledBy === 'shortcut' ? 'panel green' : 'panel blue'}>
                    <dt>Handled by</dt>
                    <dd>{result.routed.handledBy === 'shortcut' ? 'Shortcut' : 'Original model'}</dd>
                    <dd className="small">{result.routed.handledBy === 'shortcut' ? '1 model call avoided' : '1 model call used'}</dd>
                  </div>
                </dl>
                <p>
                  {reasonFor(result, session)}{' '}
                  {result.mistake
                    ? result.routed.handledBy === 'shortcut'
                      ? 'You found a mistake that the attacks missed.'
                      : 'The shortcut would have been wrong here, but its answer was not used.'
                    : 'Both answers agree.'}
                </p>
              </>
            )}
            {batch && (
              <p className="panel grey">
                Of {batch.sent} everyday requests, the shortcut handled <strong>{batch.byShortcut}</strong> and the original
                model handled <strong>{batch.byModel}</strong>. Customers got <strong>{batch.wrong}</strong> wrong answers.
              </p>
            )}
            {!result && !batch && (
              <p className="panel grey">
                {on
                  ? 'Send a request to see both answers and who handled it.'
                  : 'Send a request now. The original model will handle it.'}
              </p>
            )}
          </div>
          <p className="note">
            Live requests so far: {live.handledByShortcut} handled by the shortcut, {live.handledByModel} by the original
            model.
          </p>
        </div>

        <div className="panel blue change">
          <fieldset>
            <legend>Now change the refund window</legend>
            <div className="segments">
              {WINDOWS.map((days) => (
                <label key={days}>
                  <input
                    type="radio"
                    name="window"
                    value={days}
                    checked={policy.standardDays === days}
                    onChange={() => changeWindow(days)}
                  />
                  <span>{days} days</span>
                </label>
              ))}
            </div>
          </fieldset>
          {/* Repeats the banner's state here, because on a phone the banner is out of view. */}
          <p className={on ? 'state on' : 'state off'}>
            {on ? 'Shortcut ON' : 'Shortcut OFF: the original model answers everything'}
          </p>
          <h2>Policy version {policy.version}</h2>
          <PolicyList policy={policy} />
          <p className="note">Only the ordinary window changes here. Any change cancels the receipt, even changing it back.</p>
        </div>
      </div>
    </section>
  )
}
