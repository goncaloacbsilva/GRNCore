import type { RegulatoryNodeRule } from '@/lib/schema'

export interface NodeRuleGroup {
    target: number
    rules: RegulatoryNodeRule[]
}

export function compactRuleExpression(expression: string) {
    const compact = expression.replace(/\s+/g, ' ').trim()

    return compact || 'Empty expression'
}

export function groupNodeRulesByTarget(
    rules: RegulatoryNodeRule[]
): NodeRuleGroup[] {
    const groups = new Map<number, RegulatoryNodeRule[]>()

    for (const rule of rules) {
        const targetRules = groups.get(rule.target) ?? []
        targetRules.push(rule)
        groups.set(rule.target, targetRules)
    }

    return Array.from(groups, ([target, targetRules]) => ({
        target,
        rules: targetRules,
    })).sort((left, right) => left.target - right.target)
}
