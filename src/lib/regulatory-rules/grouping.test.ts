import { describe, expect, it } from 'vitest'
import { combineRegulatoryRulesByTarget } from './grouping'

describe('combineRegulatoryRulesByTarget', () => {
    it('combines expressions for the same target with OR', () => {
        expect(
            combineRegulatoryRulesByTarget([
                { target: 1, expression: 'A & B' },
                { target: 2, expression: 'C' },
                { target: 1, expression: '!D' },
            ])
        ).toEqual([
            { target: 1, expression: '(A & B) | (!D)' },
            { target: 2, expression: 'C' },
        ])
    })

    it('ignores empty expressions without rewriting single rules', () => {
        expect(
            combineRegulatoryRulesByTarget([
                { target: 1, expression: ' A ' },
                { target: 1, expression: '   ' },
            ])
        ).toEqual([{ target: 1, expression: 'A' }])
    })
})
