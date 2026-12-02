import { describe, expect, it } from 'vitest'
import { groupNodeRulesByTarget } from './node-rules-summary-utils'

describe('groupNodeRulesByTarget', () => {
    it('groups rules by target and orders levels numerically', () => {
        const levelOneFirst = {
            id: 'level-1-a',
            target: 1,
            expression: 'A',
            isValid: true,
        }
        const levelOneSecond = {
            id: 'level-1-b',
            target: 1,
            expression: 'B',
            isValid: true,
        }
        const levelTwo = {
            id: 'level-2',
            target: 2,
            expression: 'C',
            isValid: true,
        }

        expect(
            groupNodeRulesByTarget([levelTwo, levelOneFirst, levelOneSecond])
        ).toEqual([
            { target: 1, rules: [levelOneFirst, levelOneSecond] },
            { target: 2, rules: [levelTwo] },
        ])
    })
})
