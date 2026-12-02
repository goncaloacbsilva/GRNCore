import { Button } from '@/components/ui/button'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { isRegulatoryRuleExpressionValid } from '@/lib/regulatory-rules'
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip'
import {
    type EditableRegulatoryEdge,
    normalizeRegulatoryNodeProperties,
    type RegulatoryNodeProperties,
    type RegulatoryNodeRule,
} from '@/lib/schema'
import {
    useStore as useReactFlowStore,
    useReactFlow,
    type Edge,
    type Node,
} from '@xyflow/react'
import { AlertCircleIcon, ChevronDownIcon, Plus } from 'lucide-react'
import { nanoid } from 'nanoid'
import { useEffect, useMemo, useRef, useState } from 'react'
import { NodeRule } from './node-rule'
import {
    compactRuleExpression,
    groupNodeRulesByTarget,
} from './node-rules-summary-utils'
import { useEditorStore } from '@/store'

interface NodeRulesProps {
    node: Node<RegulatoryNodeProperties>
    incomingNodes: Node<RegulatoryNodeProperties>[]
    incomingEdges: Edge<EditableRegulatoryEdge>[]
    variableSuggestions: string[]
    variableActivityLevels: Record<string, number>
}

export function NodeRules({
    node,
    incomingNodes,
    incomingEdges,
    variableSuggestions,
    variableActivityLevels,
}: NodeRulesProps) {
    const { updateNode } = useReactFlow<Node<RegulatoryNodeProperties>>()
    const bumpSemanticRevision = useEditorStore(
        (state) => state.bumpSemanticRevision
    )
    const currentNodeData = useReactFlowStore(
        (state) => state.nodeLookup.get(node.id)?.data ?? node.data
    )
    const nodeData = normalizeRegulatoryNodeProperties(currentNodeData)
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    const previousRulesLengthRef = useRef(nodeData.rules.length)
    const [activeRuleId, setActiveRuleId] = useState<string | null>(null)
    const [collapsedTargets, setCollapsedTargets] = useState(
        () => new Set<number>()
    )
    const ruleGroups = useMemo(
        () => groupNodeRulesByTarget(nodeData.rules),
        [nodeData.rules]
    )

    useEffect(() => {
        const nextRules = nodeData.rules.map((rule) => {
            const isValid = isRegulatoryRuleExpressionValid(
                rule.expression,
                incomingNodes,
                incomingEdges
            )

            return rule.isValid === isValid ? rule : { ...rule, isValid }
        })

        const rulesChanged = nextRules.some(
            (rule, index) => rule !== nodeData.rules[index]
        )

        if (!rulesChanged) {
            return
        }

        updateNode(node.id, (currentNode) => ({
            ...currentNode,
            data: {
                ...currentNode.data,
                rules: nextRules,
            },
        }))
    }, [incomingEdges, incomingNodes, node.id, nodeData.rules, updateNode])

    useEffect(() => {
        const rulesLength = nodeData.rules.length

        if (rulesLength > previousRulesLengthRef.current) {
            scrollContainerRef.current?.scrollTo({
                top: scrollContainerRef.current.scrollHeight,
                behavior: 'smooth',
            })
        }

        previousRulesLengthRef.current = rulesLength
    }, [nodeData.rules.length])

    const updateNodeRules = (
        updateRules: (rules: RegulatoryNodeRule[]) => RegulatoryNodeRule[]
    ) => {
        updateNode(node.id, (currentNode) => ({
            ...currentNode,
            data: {
                ...currentNode.data,
                rules: updateRules(
                    normalizeRegulatoryNodeProperties(currentNode.data).rules
                ),
            },
        }))
        bumpSemanticRevision()
    }

    const updateNodeRule = (ruleId: string, rule: RegulatoryNodeRule) => {
        updateNodeRules((rules) =>
            rules.map((currentRule) =>
                currentRule.id === ruleId ? rule : currentRule
            )
        )
    }

    const removeNodeRule = (ruleId: string) => {
        updateNodeRules((rules) => rules.filter((rule) => rule.id !== ruleId))
    }

    const findNextTarget = () => {
        for (let target = 1; target <= nodeData.activityLevels; target++) {
            if (!nodeData.rules.some((rule) => rule.target === target)) {
                return target
            }
        }

        return nodeData.activityLevels
    }

    const addNodeRule = (target = findNextTarget()) => {
        const newRule: RegulatoryNodeRule = {
            id: nanoid(),
            target,
            expression: '',
            isValid: false,
        }
        setCollapsedTargets((currentTargets) => {
            if (!currentTargets.has(target)) return currentTargets

            const nextTargets = new Set(currentTargets)
            nextTargets.delete(target)
            return nextTargets
        })
        updateNodeRules((rules) => [...rules, newRule])
        setActiveRuleId(newRule.id)
    }

    const setRuleGroupOpen = (target: number, open: boolean) => {
        setCollapsedTargets((currentTargets) => {
            const isCollapsed = currentTargets.has(target)
            if (isCollapsed === !open) return currentTargets

            const nextTargets = new Set(currentTargets)
            if (open) {
                nextTargets.delete(target)
            } else {
                nextTargets.add(target)
            }
            return nextTargets
        })
    }

    return (
        <div className="flex min-h-0 flex-col gap-4">
            <AddNodeRuleButton onClick={() => addNodeRule()} />
            {nodeData.rules.length > 0 && (
                <div
                    ref={scrollContainerRef}
                    className="max-h-96 min-h-0 overflow-y-auto rounded-md border"
                >
                    {ruleGroups.map((group) => {
                        const isOpen = !collapsedTargets.has(group.target)

                        return (
                            <Collapsible
                                key={group.target}
                                open={isOpen}
                                onOpenChange={(open) =>
                                    setRuleGroupOpen(group.target, open)
                                }
                                className="border-b last:border-b-0"
                            >
                                <div
                                    className={`flex h-9 items-center justify-between bg-muted/40 pr-2 ${isOpen ? 'border-b' : ''}`}
                                >
                                    <CollapsibleTrigger asChild>
                                        <button
                                            type="button"
                                            className="flex h-full min-w-0 flex-1 items-center gap-2 px-3 text-left hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
                                            aria-label={`${isOpen ? 'Collapse' : 'Expand'} level ${group.target}`}
                                        >
                                            <ChevronDownIcon
                                                className={`size-3.5 shrink-0 transition-transform ${isOpen ? '' : '-rotate-90'}`}
                                            />
                                            <span className="text-xs font-medium">
                                                Level {group.target}
                                            </span>
                                            <span className="truncate text-xs text-muted-foreground">
                                                {group.rules.length}{' '}
                                                {group.rules.length === 1
                                                    ? 'expression'
                                                    : 'expressions'}
                                            </span>
                                        </button>
                                    </CollapsibleTrigger>
                                    <AddLevelRuleButton
                                        target={group.target}
                                        onClick={() =>
                                            addNodeRule(group.target)
                                        }
                                    />
                                </div>
                                <CollapsibleContent>
                                    <div className="divide-y">
                                        {group.rules.map((rule) =>
                                            rule.id === activeRuleId ? (
                                                <NodeRule
                                                    key={rule.id}
                                                    rule={rule}
                                                    node={{
                                                        ...node,
                                                        data: nodeData,
                                                    }}
                                                    incomingNodes={
                                                        incomingNodes
                                                    }
                                                    incomingEdges={
                                                        incomingEdges
                                                    }
                                                    variableSuggestions={
                                                        variableSuggestions
                                                    }
                                                    variableActivityLevels={
                                                        variableActivityLevels
                                                    }
                                                    updateCallback={
                                                        updateNodeRule
                                                    }
                                                    removeCallback={
                                                        removeNodeRule
                                                    }
                                                />
                                            ) : (
                                                <RulePreview
                                                    key={rule.id}
                                                    rule={rule}
                                                    onClick={() =>
                                                        setActiveRuleId(rule.id)
                                                    }
                                                />
                                            )
                                        )}
                                    </div>
                                </CollapsibleContent>
                            </Collapsible>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

function RulePreview({
    rule,
    onClick,
}: {
    rule: RegulatoryNodeRule
    onClick: () => void
}) {
    return (
        <button
            type="button"
            className="flex min-w-0 w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-accent/50 focus-visible:bg-accent/50"
            onClick={onClick}
            aria-label={`Edit rule targeting level ${rule.target}`}
            title="Click to edit this expression"
        >
            <span className="min-w-0 flex-1 truncate font-mono text-foreground/80">
                {compactRuleExpression(rule.expression)}
            </span>
            {!rule.isValid && (
                <AlertCircleIcon
                    aria-label="Invalid expression"
                    className="size-3.5 shrink-0 text-destructive"
                />
            )}
        </button>
    )
}

function AddLevelRuleButton({
    target,
    onClick,
}: {
    target: number
    onClick: () => void
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Add expression to level ${target}`}
                    onClick={onClick}
                >
                    <Plus />
                </Button>
            </TooltipTrigger>
            <TooltipContent side="left">
                Add expression to level {target}
            </TooltipContent>
        </Tooltip>
    )
}

function AddNodeRuleButton({ onClick }: { onClick: () => void }) {
    return (
        <Button
            variant="default"
            size="sm"
            className="hover:cursor-pointer w-full"
            onClick={onClick}
        >
            <Plus />
            Add logical expression
        </Button>
    )
}
