import type { InternalGRNModel } from '@/lib/schema'
import { validateRegulatoryRuleExpression } from '@/lib/regulatory-rules'

export interface ModelExportValidationIssue {
    nodeId: string
    nodeName: string
    ruleId: string
    target: number
    expression: string
    reasons: string[]
}

export class ModelExportValidationError extends Error {
    readonly issues: ModelExportValidationIssue[]

    constructor(issues: ModelExportValidationIssue[]) {
        const ruleLabel = issues.length === 1 ? 'rule' : 'rules'
        super(`Model contains ${issues.length} invalid ${ruleLabel}.`)
        this.name = 'ModelExportValidationError'
        this.issues = issues
    }
}

export abstract class Interchanger {
    abstract mimeType: string

    export(snapshot: InternalGRNModel): Promise<ArrayBuffer> {
        validateModel(snapshot)
        return this._export(snapshot)
    }

    protected castToString(data: ArrayBuffer): string {
        return new TextDecoder().decode(data)
    }

    protected castToArrayBuffer(data: string): ArrayBuffer {
        return new TextEncoder().encode(data).buffer
    }

    protected abstract _export(snapshot: InternalGRNModel): Promise<ArrayBuffer>
    abstract import(content: ArrayBuffer): Promise<InternalGRNModel>
}

function validateModel(model: InternalGRNModel): void {
    const nodeById = new Map(model.nodes.map((node) => [node.id, node]))
    const incomingEdgesByTargetId = new Map<string, InternalGRNModel['edges']>()
    const issues: ModelExportValidationIssue[] = []

    for (const edge of model.edges) {
        const incomingEdges = incomingEdgesByTargetId.get(edge.target) ?? []
        incomingEdges.push(edge)
        incomingEdgesByTargetId.set(edge.target, incomingEdges)
    }

    for (const node of model.nodes) {
        const nonEmptyRules = node.data.rules.filter(
            (rule) => rule.expression.trim().length > 0
        )
        const incomingEdges = incomingEdgesByTargetId.get(node.id) ?? []
        const incomingSourceIds = new Set(
            incomingEdges.map((edge) => edge.source)
        )
        const incomingNodes = Array.from(incomingSourceIds)
            .map((sourceId) => nodeById.get(sourceId))
            .filter((sourceNode) => sourceNode !== undefined)

        for (const rule of nonEmptyRules) {
            const reasons: string[] = []

            if (!Number.isInteger(rule.target)) {
                reasons.push(
                    `Target level ${rule.target} must be a whole number.`
                )
            } else if (rule.target < 1) {
                reasons.push('Target level must be at least 1.')
            } else if (rule.target > node.data.activityLevels) {
                reasons.push(
                    `Target level ${rule.target} exceeds the ${node.data.activityLevels} activity levels available for this node.`
                )
            }

            const expressionError = validateRegulatoryRuleExpression(
                rule.expression,
                incomingNodes,
                incomingEdges
            )

            if (expressionError) {
                reasons.push(expressionError)
            }

            if (reasons.length === 0) {
                continue
            }

            issues.push({
                nodeId: node.id,
                nodeName: node.data.name,
                ruleId: rule.id,
                target: rule.target,
                expression: rule.expression,
                reasons,
            })
        }
    }

    if (issues.length > 0) {
        throw new ModelExportValidationError(issues)
    }
}
