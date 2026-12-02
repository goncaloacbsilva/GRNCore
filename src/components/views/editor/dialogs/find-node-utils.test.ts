import { describe, expect, it } from 'vitest'
import { findNodeMatches } from './find-node-utils'

const candidates = [
    { id: '1', name: 'Alpha regulator' },
    { id: '2', name: 'Beta alpha complex' },
    { id: '3', name: 'Alpha' },
    { id: '4', name: 'Gamma' },
]

describe('findNodeMatches', () => {
    it('orders exact matches before prefixes and substrings', () => {
        expect(findNodeMatches(candidates, 'alpha').matches).toEqual([
            { id: '3', name: 'Alpha' },
            { id: '1', name: 'Alpha regulator' },
            { id: '2', name: 'Beta alpha complex' },
        ])
    })

    it('matches case-insensitively and respects the result limit', () => {
        expect(findNodeMatches(candidates, 'A', 2)).toEqual({
            matches: [
                { id: '1', name: 'Alpha regulator' },
                { id: '3', name: 'Alpha' },
            ],
            total: 4,
        })
    })
})
