import type { InternalGRNModel } from '@/lib/schema'
import { describe, expect, it } from 'vitest'
import { Interchanger, ModelExportValidationError } from './base'

class TestInterchanger extends Interchanger {
    mimeType = 'application/octet-stream'

    protected _export(): Promise<ArrayBuffer> {
        return Promise.resolve(new ArrayBuffer(0))
    }

    import(): Promise<InternalGRNModel> {
        throw new Error('Not implemented for this test.')
    }
}

describe('Interchanger export validation', () => {
    it('reports the affected node, expression, and every validation reason', () => {
        const model: InternalGRNModel = {
            title: 'invalid-rules',
            nodes: [
                {
                    id: 'source',
                    position: { x: 0, y: 0 },
                    data: {
                        name: 'Source',
                        activityLevels: 1,
                        isInputNode: false,
                        rules: [],
                    },
                },
                {
                    id: 'target',
                    position: { x: 100, y: 0 },
                    data: {
                        name: 'Target',
                        activityLevels: 1,
                        isInputNode: false,
                        rules: [
                            {
                                id: 'unknown-rule',
                                target: 1,
                                expression: 'Unknown',
                                isValid: false,
                            },
                            {
                                id: 'same-target-rule',
                                target: 1,
                                expression: 'Source',
                                isValid: true,
                            },
                            {
                                id: 'out-of-range-rule',
                                target: 2,
                                expression: 'Source',
                                isValid: false,
                            },
                        ],
                    },
                },
            ],
            edges: [
                {
                    id: 'source-target',
                    source: 'source',
                    target: 'target',
                    data: {
                        levels: [
                            {
                                id: 'activation-level',
                                type: 'activation',
                                target: 1,
                                isValid: true,
                            },
                        ],
                    },
                },
            ],
        }

        let thrownError: unknown

        try {
            void new TestInterchanger().export(model)
        } catch (error) {
            thrownError = error
        }

        expect(thrownError).toBeInstanceOf(ModelExportValidationError)
        expect((thrownError as ModelExportValidationError).issues).toEqual([
            {
                nodeId: 'target',
                nodeName: 'Target',
                ruleId: 'unknown-rule',
                target: 1,
                expression: 'Unknown',
                reasons: ['Unknown incoming node: Unknown'],
            },
            {
                nodeId: 'target',
                nodeName: 'Target',
                ruleId: 'out-of-range-rule',
                target: 2,
                expression: 'Source',
                reasons: [
                    'Target level 2 exceeds the 1 activity levels available for this node.',
                ],
            },
        ])
    })

    it('allows more than one valid rule to target the same level', async () => {
        const model: InternalGRNModel = {
            title: 'same-target-rules',
            nodes: [
                {
                    id: 'source',
                    position: { x: 0, y: 0 },
                    data: {
                        name: 'Source',
                        activityLevels: 1,
                        isInputNode: false,
                        rules: [],
                    },
                },
                {
                    id: 'target',
                    position: { x: 100, y: 0 },
                    data: {
                        name: 'Target',
                        activityLevels: 1,
                        isInputNode: false,
                        rules: [
                            {
                                id: 'first-rule',
                                target: 1,
                                expression: 'Source',
                                isValid: true,
                            },
                            {
                                id: 'second-rule',
                                target: 1,
                                expression: 'Source:1',
                                isValid: true,
                            },
                        ],
                    },
                },
            ],
            edges: [
                {
                    id: 'source-target',
                    source: 'source',
                    target: 'target',
                    data: {
                        levels: [
                            {
                                id: 'activation-level',
                                type: 'activation',
                                target: 1,
                                isValid: true,
                            },
                        ],
                    },
                },
            ],
        }

        await expect(new TestInterchanger().export(model)).resolves.toEqual(
            new ArrayBuffer(0)
        )
    })

    it('does not block export because of a stale validity flag', async () => {
        const model: InternalGRNModel = {
            title: 'stale-validity-flag',
            nodes: [
                {
                    id: 'node',
                    position: { x: 0, y: 0 },
                    data: {
                        name: 'Node',
                        activityLevels: 1,
                        isInputNode: false,
                        rules: [
                            {
                                id: 'constitutive-rule',
                                target: 1,
                                expression: '1',
                                isValid: false,
                            },
                        ],
                    },
                },
            ],
            edges: [],
        }

        await expect(new TestInterchanger().export(model)).resolves.toEqual(
            new ArrayBuffer(0)
        )
    })
})
