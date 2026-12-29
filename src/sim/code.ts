import type { Tree } from './tree.ts'
import { countRules } from './tree.ts'

const INDENT = '    '

/**
 * Prints a decision tree as readable if / elif / else code. This is only a
 * different way of writing the tree: it adds and removes nothing.
 */
export function toCode(tree: Tree): string[] {
  return ['def refund_decision(amount, days, damaged, vip):', ...body(tree, 1)]
}

function body(tree: Tree, depth: number): string[] {
  const pad = INDENT.repeat(depth)
  if (tree.kind === 'leaf') return [`${pad}return "${tree.answer}"`]

  const lines: string[] = []
  let node: Tree = tree
  let word = 'if'
  while (node.kind !== 'leaf') {
    // Write the simpler side first so the code stays as flat as possible.
    const yesFirst: boolean = countRules(node.yes) <= countRules(node.no)
    const test: string =
      node.kind === 'flag'
        ? yesFirst ? node.field : `not ${node.field}`
        : `${node.field} ${yesFirst ? '<=' : '>'} ${node.limit}`
    lines.push(`${pad}${word} ${test}:`, ...body(yesFirst ? node.yes : node.no, depth + 1))
    node = yesFirst ? node.no : node.yes
    word = 'elif'
  }
  lines.push(`${pad}else:`, `${pad}${INDENT}return "${node.answer}"`)
  return lines
}
