import type { Ref } from 'react'
import type { Policy } from '../sim/policy.ts'
import { rupees } from '../sim/explain.ts'
import type { Decision } from '../sim/types.ts'

export type HeadingRef = Ref<HTMLHeadingElement>

export const ANSWER: Record<Decision, string> = {
  'ask a person': 'Ask a person',
  refund: 'Refund',
  reject: 'Reject',
}

const TOKEN = /(\b(?:def|if|elif|else|return|not)\b|"[^"]*"|\b\d+\b)/

function colour(token: string): string | undefined {
  if (/^"/.test(token)) return 'tok-text'
  if (/^\d+$/.test(token)) return 'tok-number'
  if (/^(def|if|elif|else|return|not)$/.test(token)) return 'tok-word'
  return undefined
}

/** Shows code. With `previous`, lines that were not in that version are marked with a plus sign. */
export function CodeBlock({ lines, previous, name }: { lines: string[]; previous?: string[]; name: string }) {
  const old = previous && new Set(previous.map((l) => l.trim()))
  return (
    <pre className="code" tabIndex={0} role="region" aria-label={name}>
      <code>
        {lines.map((line, i) => {
          const isNew = old !== undefined && !old.has(line.trim())
          return (
            <span key={i} className={isNew ? 'line new' : 'line'}>
              {old && <span className="mark">{isNew ? '+' : ' '}</span>}
              {line.split(TOKEN).map((token, j) => (
                <span key={j} className={colour(token)}>
                  {token}
                </span>
              ))}
              {'\n'}
            </span>
          )
        })}
      </code>
    </pre>
  )
}

export function PolicyList({ policy }: { policy: Policy }) {
  return (
    <ol className="policy">
      <li>
        Above {rupees(policy.personAbove)}: <strong>ask a person</strong>
      </li>
      <li>
        Damaged, up to day {policy.damagedDays}: <strong>refund</strong>
      </li>
      <li>
        Up to day {policy.standardDays}, or day {policy.vipDays} for VIPs: <strong>refund</strong>
      </li>
      <li>
        Otherwise: <strong>reject</strong>
      </li>
    </ol>
  )
}
