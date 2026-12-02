import type { RegulatoryNodeRule } from '@/lib/schema'

export interface CombinedRegulatoryRule {
    target: number
    expression: string
}

export function combineRegulatoryRulesByTarget(
    rules: readonly Pick<RegulatoryNodeRule, 'target' | 'expression'>[]
): CombinedRegulatoryRule[] {
    const expressionsByTarget = new Map<number, string[]>()

    for (const rule of rules) {
        const expression = rule.expression.trim()
        if (!expression) continue

        const expressions = expressionsByTarget.get(rule.target) ?? []
        expressions.push(expression)
        expressionsByTarget.set(rule.target, expressions)
    }

    return Array.from(expressionsByTarget, ([target, expressions]) => ({
        target,
        expression:
            expressions.length === 1
                ? (expressions[0] ?? '')
                : expressions
                      .map((expression) => `(${expression})`)
                      .join(' | '),
    }))
}
