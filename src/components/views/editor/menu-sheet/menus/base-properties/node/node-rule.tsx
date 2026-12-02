import { useAppForm } from '@/components/forms'
import {
    isRegulatoryRuleExpressionValid,
    validateRegulatoryRuleExpression,
} from '@/lib/regulatory-rules'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import {
    type EditableRegulatoryEdge,
    RegulatoryNodeRuleSchema,
    type RegulatoryNodeProperties,
    type RegulatoryNodeRule,
} from '@/lib/schema'
import { useEditorStore } from '@/store'
import { useStore } from '@tanstack/react-form'
import { type Edge, type Node } from '@xyflow/react'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useRef } from 'react'

const targetSchema = RegulatoryNodeRuleSchema.shape.target

interface NodeRuleProps {
    rule: RegulatoryNodeRule
    node: Node<RegulatoryNodeProperties>
    incomingNodes: Node<RegulatoryNodeProperties>[]
    incomingEdges: Edge<EditableRegulatoryEdge>[]
    variableSuggestions: string[]
    variableActivityLevels: Record<string, number>
    updateCallback: (ruleId: string, rule: RegulatoryNodeRule) => void
    removeCallback: (ruleId: string) => void
}

export function NodeRule({
    rule,
    node,
    incomingNodes,
    incomingEdges,
    variableSuggestions,
    variableActivityLevels,
    updateCallback,
    removeCallback,
}: NodeRuleProps) {
    const shouldValidateRef = useRef(false)
    const isRuleFocusedRef = useRef(false)
    const ruleContainerRef = useRef<HTMLDivElement | null>(null)
    const setSnapshotPaused = useEditorStore((state) => state.setSnapshotPaused)

    const form = useAppForm({
        defaultValues: rule,
        validators: {
            onChange: ({ value, formApi }) => {
                if (!shouldValidateRef.current) {
                    return
                }

                const schemaErrors = formApi.parseValuesWithSchema(
                    RegulatoryNodeRuleSchema
                )
                const expressionError = validateRegulatoryRuleExpression(
                    value.expression,
                    incomingNodes,
                    incomingEdges
                )

                return {
                    fields: {
                        ...schemaErrors?.fields,
                        ...(expressionError && {
                            expression: [
                                ...(schemaErrors?.fields?.expression ?? []),
                                { message: expressionError },
                            ],
                        }),
                    },
                }
            },
        },
    })

    const targetValue = useStore(form.store, (state) => state.values.target)
    const formValues = useStore(form.store, (state) => state.values)
    const previousTargetRef = useRef(targetValue)
    const latestFormValuesRef = useRef(formValues)
    const latestIncomingNodesRef = useRef(incomingNodes)
    const latestIncomingEdgesRef = useRef(incomingEdges)
    const latestRuleRef = useRef(rule)
    const latestUpdateCallbackRef = useRef(updateCallback)
    useEffect(() => {
        latestFormValuesRef.current = formValues
        latestIncomingNodesRef.current = incomingNodes
        latestIncomingEdgesRef.current = incomingEdges
        latestRuleRef.current = rule
        latestUpdateCallbackRef.current = updateCallback
    }, [formValues, incomingEdges, incomingNodes, rule, updateCallback])

    const persistRuleValues = () => {
        const values = latestFormValuesRef.current
        const currentRule = latestRuleRef.current

        if (
            values.target === currentRule.target &&
            values.expression === currentRule.expression
        ) {
            return
        }

        const targetParseResult = targetSchema.safeParse(values.target)
        const target = targetParseResult.success
            ? targetParseResult.data
            : currentRule.target
        const isExpressionValid = isRegulatoryRuleExpressionValid(
            values.expression,
            latestIncomingNodesRef.current,
            latestIncomingEdgesRef.current
        )

        latestUpdateCallbackRef.current(currentRule.id, {
            ...values,
            target,
            isValid: targetParseResult.success && isExpressionValid,
        })
    }

    useEffect(() => {
        if (isRuleFocusedRef.current) {
            return
        }

        if (
            formValues.target === rule.target &&
            formValues.expression === rule.expression
        ) {
            return
        }

        previousTargetRef.current = rule.target
        form.reset(rule)
    }, [form, formValues.expression, formValues.target, rule])

    useEffect(
        () => () => {
            persistRuleValues()
            setSnapshotPaused(false)
        },
        // This cleanup intentionally uses refs so unmount commits the latest
        // in-progress editor value without resetting on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    )

    useEffect(() => {
        if (rule.expression.trim().length === 0) {
            return
        }

        shouldValidateRef.current = true
        void form.validateField('expression', 'change')
    }, [form, rule.expression])

    useEffect(() => {
        if (
            shouldValidateRef.current ||
            (formValues.target === rule.target &&
                formValues.expression === rule.expression)
        ) {
            return
        }

        shouldValidateRef.current = true
        void form.validateAllFields('change')
    }, [form, formValues, rule.expression, rule.target])

    useEffect(() => {
        const targetChanged = previousTargetRef.current !== targetValue
        previousTargetRef.current = targetValue

        if (!targetChanged || !targetSchema.safeParse(targetValue).success) {
            return
        }

        updateCallback(rule.id, {
            ...formValues,
            isValid: isRegulatoryRuleExpressionValid(
                formValues.expression,
                incomingNodes,
                incomingEdges
            ),
        })
    }, [
        formValues,
        incomingEdges,
        incomingNodes,
        rule.id,
        targetValue,
        updateCallback,
    ])

    useEffect(() => {
        const { expression, target } = formValues

        if (target !== rule.target) {
            return
        }

        const targetParseResult = targetSchema.safeParse(target)
        const isExpressionValid = isRegulatoryRuleExpressionValid(
            expression,
            incomingNodes,
            incomingEdges
        )
        const isValid = targetParseResult.success && isExpressionValid

        if (rule.isValid === isValid) {
            return
        }

        updateCallback(rule.id, {
            ...formValues,
            isValid,
        })
    }, [formValues, incomingEdges, incomingNodes, rule, updateCallback])

    const handleFocusCapture = () => {
        isRuleFocusedRef.current = true
        setSnapshotPaused(true)
    }

    const handleBlurCapture = (event: React.FocusEvent<HTMLDivElement>) => {
        if (
            event.relatedTarget instanceof Node &&
            ruleContainerRef.current?.contains(event.relatedTarget)
        ) {
            return
        }

        isRuleFocusedRef.current = false
        setSnapshotPaused(false)
    }

    return (
        <div
            ref={ruleContainerRef}
            className="group mx-3 flex flex-col py-1"
            onFocusCapture={handleFocusCapture}
            onBlurCapture={handleBlurCapture}
        >
            <FieldGroup className="flex flex-col items-center gap-4 pt-2 pb-2">
                <form.AppField
                    name="target"
                    children={(field) => (
                        <field.NumberField
                            label="Target Level"
                            placeholder=""
                            inputClassName="w-63"
                            min={targetSchema.minValue ?? undefined}
                            max={node.data.activityLevels}
                        />
                    )}
                />
                <form.AppField
                    name="expression"
                    children={(field) => (
                        <field.RuleEditorField
                            label="Logical expression"
                            placeholder="Regulatory logical expression"
                            tooltip={
                                <div className="flex flex-col">
                                    <strong>
                                        Insert node regulatory expression
                                    </strong>
                                    <span>
                                        For syntax refer to:{' '}
                                        <a
                                            className="hover:underline"
                                            target="_blank"
                                            href="https://colomoto.github.io"
                                        >
                                            https://colomoto.github.io
                                        </a>
                                    </span>
                                </div>
                            }
                            variableSuggestions={variableSuggestions}
                            variableActivityLevels={variableActivityLevels}
                            onBlur={persistRuleValues}
                        />
                    )}
                />
            </FieldGroup>
            <div className="flex w-full justify-end pb-2">
                <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="w-full"
                    onClick={() => removeCallback(rule.id)}
                >
                    <Trash2Icon />
                    Delete expression
                </Button>
            </div>
        </div>
    )
}
