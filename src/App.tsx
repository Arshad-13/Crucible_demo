import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DEFAULT_SEED } from './sim/defaults.ts'
import {
  attack,
  changeRefundWindow,
  createSession,
  MAX_ROUNDS,
  ROUND_SIZE,
  runToEnd,
  settleRound,
  startRetest,
  type Session,
} from './sim/session.ts'
import { AttackStep } from './ui/AttackStep.tsx'
import { LearnStep } from './ui/LearnStep.tsx'
import { RealModelTest } from './ui/RealModelTest.tsx'
import { RepairStep } from './ui/RepairStep.tsx'
import { TryStep } from './ui/TryStep.tsx'

const STEPS = ['Learn', 'Attack', 'Repair', 'Try to break it'] as const

/** Attacks worked out per screen refresh, so the results can be watched as they arrive. */
const ATTACKS_PER_FRAME = { attack: 1, repair: 10 } as const

type Work = keyof typeof ATTACKS_PER_FRAME

/** Reads a whole number from the address, for example ?seed=69. */
function numberFromAddress(name: string, fallback: number, min: number, max: number): number {
  const text = new URLSearchParams(location.search).get(name)
  const value = Number(text)
  return text && Number.isInteger(value) && value >= min && value <= max ? value : fallback
}

const newSession = (seed: number) => createSession(seed, numberFromAddress('rounds', MAX_ROUNDS, 1, MAX_ROUNDS))

const isDone = (work: Work, s: Session) => (work === 'attack' ? s.awaitingRepair : s.status !== 'testing')

function doSome(work: Work, s: Session): Session {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return work === 'attack' ? attack(s, ROUND_SIZE) : runToEnd(s)
  return s.awaitingRepair ? settleRound(s) : attack(s, ATTACKS_PER_FRAME[work])
}

export function App() {
  const [session, setSession] = useState(() => newSession(numberFromAddress('seed', DEFAULT_SEED, 1, 999_999)))
  const [step, setStep] = useState(0)
  const [work, setWork] = useState<Work | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const shownStep = useRef(step)

  // Each screen refresh runs a few more attacks. Nothing is worked out in advance.
  useEffect(() => {
    if (!work) return
    const frame = requestAnimationFrame(() => {
      const next = doSome(work, session)
      setSession(next)
      if (isDone(work, next)) setWork(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [work, session])

  // A new step starts at the top, with its heading focused for keyboard and screen reader users.
  useLayoutEffect(() => {
    if (step === shownStep.current) return
    shownStep.current = step
    window.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [step])

  const newRun = () => {
    let seed = session.seed
    while (seed === session.seed) seed = 1 + Math.floor(Math.random() * 99_999)
    const address = new URL(location.href)
    address.searchParams.set('seed', String(seed))
    history.replaceState(null, '', address)
    setWork(null)
    setSession(newSession(seed))
    setStep(0)
  }

  const repair = () => {
    setStep(2)
    setWork('repair')
  }

  const retest = () => {
    setSession(startRetest)
    repair()
  }

  const finished = session.receipt !== null || session.status === 'stopped'
  const open = [true, true, session.firstRound !== null, finished]
  const needs = ['', '', 'Run the attacks first', 'Finish the repair first']

  return (
    <>
      <header className="top">
        <div className="wrap top-row">
          <p className="brand">
            <strong>Crucible</strong>
            <span>Team GAMA | Goa Buildathon ’27 | Round 1</span>
          </p>
          <div className="run">
            <span>Run no. {session.seed}</span>
            <button type="button" className="button on-dark" onClick={newRun}>
              New random run
            </button>
          </div>
        </div>
      </header>

      <aside className="label" aria-label="About this demo">
        <p className="wrap">
          <strong>Early proof of concept:</strong> simulated refund agent. Fixed rules stand in for the AI model.
        </p>
      </aside>

      <div className="wrap bar">
        <nav aria-label="Steps">
          <ol className="steps">
            {STEPS.map((name, i) => (
              <li key={name}>
                <button
                  type="button"
                  aria-current={i === step ? 'step' : undefined}
                  disabled={!open[i]}
                  title={open[i] ? undefined : needs[i]}
                  onClick={() => setStep(i)}
                >
                  <span className="step-number">{i + 1}</span> {name}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <section aria-label="Model calls">
          <dl className="counter">
            <div>
              <dt>Large-model calls avoided</dt>
              <dd data-testid="avoided">{session.live.handledByShortcut.toLocaleString('en-IN')}</dd>
            </div>
            <div>
              <dt>Calls spent on testing</dt>
              <dd data-testid="testing-calls">{session.testingCalls.toLocaleString('en-IN')}</dd>
            </div>
          </dl>
        </section>
      </div>

      <main className="wrap">
        {step === 0 && <LearnStep session={session} heading={heading} onNext={() => setStep(1)} />}
        {step === 1 && (
          <AttackStep session={session} heading={heading} busy={work !== null} onRun={() => setWork('attack')} onNext={repair} />
        )}
        {step === 2 && (
          <RepairStep
            session={session}
            heading={heading}
            busy={work !== null}
            onRun={() => setWork('repair')}
            onRetest={retest}
            onNext={() => setStep(3)}
          />
        )}
        {step === 3 && (
          <TryStep
            session={session}
            heading={heading}
            onSession={setSession}
            onChangeWindow={(days) => setSession((s) => changeRefundWindow(s, days))}
            onRetest={retest}
          />
        )}
      </main>

      <footer className="foot">
        <div className="wrap">
          <p>
            This is one run. The PPT reports the average of 20 runs of a separate, larger simulation, so the numbers
            will differ.
          </p>
          <p>
            Everything above is worked out in your browser. No real AI model is called and nothing you type is sent
            anywhere.
          </p>
          <RealModelTest />
        </div>
      </footer>
    </>
  )
}
