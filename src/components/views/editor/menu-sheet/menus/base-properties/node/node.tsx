import { useAppForm } from '@/components/forms'
import { getNodeContentMinWidth } from '@/components/views/editor/graph/utils'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { TabsContent } from '@/components/ui/tabs'
import {
    type EditableRegulatoryEdge,
    normalizeRegulatoryNodeProperties,
    RegulatoryNodeNameSchema,
    type RegulatoryNodeProperties,
    RegulatoryNodePropertiesSchema,
} from '@/lib/schema'
import { useStore as useFormStore } from '@tanstack/react-form'
import { useStore, useReactFlow, type Edge, type Node } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as z from 'zod'
import { shallow } from 'zustand/shallow'
import { NodeRules } from './node-rules'
import { useEditorStore } from '@/store'
import {
    NodeIncomingEdgesTooltipContent,
    NodeOutgoingEdgesTooltipContent,
} from './tooltips'

interface NodeBasePropertiesMenuProps {
    node: Node<RegulatoryNodeProperties>
}

const NodeBasePropertiesFormSchema = z.object({
    name: RegulatoryNodeNameSchema,
    activityLevels:
        RegulatoryNodePropertiesSchema.shape.activityLevels.unwrap(),
    isInputNode: RegulatoryNodePropertiesSchema.shape.isInputNode.unwrap(),
})

function getSafeFormValue<T>({
    schema,
    value,
    fallback,
}: {
    schema: z.ZodType<T>
    value: unknown
    fallback: T
}) {
    const parsedValue = schema.safeParse(value)

    return parsedValue.success ? parsedValue.data : fallback
}

export function NodeBasePropertiesMenu({ node }: NodeBasePropertiesMenuProps) {
    const { getNode, updateNode } =
        useReactFlow<Node<RegulatoryNodeProperties>>()
    const nodeData = normalizeRegulatoryNodeProperties(node.data)
    const bumpSemanticRevision = useEditorStore(
        (state) => state.bumpSemanticRevision
    )
    const persistNodeData = useCallback(
        (
            values: Pick<
                RegulatoryNodeProperties,
                'name' | 'activityLevels' | 'isInputNode'
            >
        ) => {
            updateNode(node.id, (currentNode) => ({
                data: {
                    ...currentNode.data,
                    ...values,
                },
                style: {
                    ...currentNode.style,
                    width: getNodeContentMinWidth(values.name),
                },
            }))
            bumpSemanticRevision()
        },
        [bumpSemanticRevision, node.id, updateNode]
    )
    const outgoingEdges = useStore(
        (state) =>
            state.edges.filter(
                (edge) => edge.source === node.id
            ) as Edge<EditableRegulatoryEdge>[],
        shallow
    )

    const incomingEdges = useStore(
        (state) =>
            state.edges.filter(
                (edge) => edge.target === node.id
            ) as Edge<EditableRegulatoryEdge>[],
        shallow
    )

    const activityLevelsSchema =
        RegulatoryNodePropertiesSchema.shape.activityLevels.unwrap()
    const baseMinActivityLevels = activityLevelsSchema.minValue ?? 1
    const minActivityLevels = Math.max(
        baseMinActivityLevels,
        ...outgoingEdges.flatMap(
            (edge) => edge.data?.levels.map((level) => level.target) ?? []
        )
    )

    const form = useAppForm({
        defaultValues: {
            name: nodeData.name,
            activityLevels: nodeData.activityLevels,
            isInputNode: nodeData.isInputNode,
        },
        validators: {
            onChange: ({ formApi }) =>
                formApi.parseValuesWithSchema(NodeBasePropertiesFormSchema),
        },
        listeners: {
            onBlur: ({ formApi }) => {
                if (formApi.state.isFormValid) {
                    persistNodeData(formApi.state.values)
                }
            },
        },
    })
    const formValues = useFormStore(form.store, (state) => state.values)
    const isFormTouched = useFormStore(form.store, (state) => state.isTouched)
    const isFormValid = useFormStore(form.store, (state) => state.isValid)
    const currentActivityLevels = useFormStore(
        form.store,
        (state) => state.values.activityLevels ?? baseMinActivityLevels
    )
    const currentIsInputNode = useFormStore(
        form.store,
        (state) => state.values.isInputNode
    )
    const currentName = useFormStore(form.store, (state) => state.values.name)
    const previousIsInputNodeRef = useRef(formValues.isInputNode)
    const previousNameRef = useRef(formValues.name)
    const currentNodeData: RegulatoryNodeProperties = {
        ...nodeData,
        name:
            typeof formValues.name === 'string'
                ? formValues.name
                : nodeData.name,
        activityLevels: getSafeFormValue({
            schema: NodeBasePropertiesFormSchema.shape.activityLevels,
            value: formValues.activityLevels,
            fallback: nodeData.activityLevels,
        }),
        isInputNode: getSafeFormValue({
            schema: NodeBasePropertiesFormSchema.shape.isInputNode,
            value: formValues.isInputNode,
            fallback: nodeData.isInputNode,
        }),
        isValid:
            typeof formValues.name === 'string'
                ? NodeBasePropertiesFormSchema.shape.name.safeParse(
                      formValues.name
                  ).success
                : nodeData.isValid,
    }
    const nameValidationResult =
        NodeBasePropertiesFormSchema.shape.name.safeParse(currentNodeData.name)
    const incomingNodes = useMemo(
        () =>
            incomingEdges.flatMap((edge) => {
                const sourceNode = getNode(edge.source)

                return sourceNode ? [sourceNode] : []
            }),
        [getNode, incomingEdges]
    )
    const variableSuggestions = useMemo(
        () =>
            Array.from(
                new Set(
                    incomingNodes.map((incomingNode) => incomingNode.data.name)
                )
            ),
        [incomingNodes]
    )
    const variableActivityLevels = useMemo(
        () =>
            Object.fromEntries(
                incomingNodes.map((incomingNode) => [
                    incomingNode.data.name,
                    incomingNode.data.activityLevels,
                ])
            ),
        [incomingNodes]
    )

    useEffect(() => {
        const previousIsInputNode = previousIsInputNodeRef.current
        previousIsInputNodeRef.current = formValues.isInputNode

        if (
            previousIsInputNode === formValues.isInputNode ||
            !isFormTouched ||
            !isFormValid
        ) {
            return
        }

        persistNodeData(formValues)
    }, [formValues, isFormTouched, isFormValid, persistNodeData])

    useEffect(() => {
        const previousName = previousNameRef.current
        previousNameRef.current = currentName

        if (previousName === currentName || !isFormTouched) {
            return
        }

        const nextName = typeof currentName === 'string' ? currentName : ''
        const isValid =
            NodeBasePropertiesFormSchema.shape.name.safeParse(nextName).success

        updateNode(node.id, (currentNode) => ({
            data: {
                ...currentNode.data,
                name: nextName,
                isValid,
            },
            style: {
                ...currentNode.style,
                width: getNodeContentMinWidth(nextName),
            },
        }))
        bumpSemanticRevision()
    }, [bumpSemanticRevision, currentName, isFormTouched, node.id, updateNode])

    const isAtEdgeTargetBoundary =
        minActivityLevels > baseMinActivityLevels &&
        currentActivityLevels <= minActivityLevels

    return (
        <TabsContent
            value="base"
            className="px-4 pb-4 flex min-h-0 flex-col gap-5"
        >
            <FieldGroup className="gap-5">
                <Field>
                    <div className="flex flex-row justify-between">
                        <FieldLabel htmlFor={`node-id-${node.id}`}>
                            ID
                        </FieldLabel>
                        <Input
                            id={`node-id-${node.id}`}
                            value={node.id}
                            readOnly
                            aria-readonly="true"
                            className="w-44 cursor-text bg-muted/50 text-muted-foreground focus-visible:border-[#2f81ed89] focus-visible:ring-[#2f81ed89]/50"
                        />
                    </div>
                </Field>
                <form.AppField
                    name="name"
                    children={(field) => (
                        <field.TextField
                            label="Name"
                            placeholder=""
                            forceInvalid={!nameValidationResult.success}
                            forceError={
                                nameValidationResult.success
                                    ? undefined
                                    : nameValidationResult.error.issues[0]
                                          ?.message
                            }
                            inputProps={{
                                onKeyDown: (event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault()
                                        event.currentTarget.blur()
                                    }
                                },
                            }}
                        />
                    )}
                />
                <form.AppField
                    name="activityLevels"
                    children={(field) => (
                        <field.NumberField
                            label="Activity Levels"
                            placeholder=""
                            min={minActivityLevels}
                            max={activityLevelsSchema.maxValue ?? undefined}
                            decrementTooltip={
                                isAtEdgeTargetBoundary ? (
                                    <NodeOutgoingEdgesTooltipContent
                                        edges={outgoingEdges}
                                        node={node}
                                    />
                                ) : undefined
                            }
                        />
                    )}
                />
                <form.AppField
                    name="isInputNode"
                    children={(field) => (
                        <field.CheckboxField
                            label="Input Node"
                            description={
                                field.state.value
                                    ? 'The behavior of this node is determined by external factors.'
                                    : ''
                            }
                            disabled={incomingEdges.length > 0}
                            disabledTooltip={
                                <NodeIncomingEdgesTooltipContent
                                    edges={incomingEdges}
                                    node={node}
                                />
                            }
                        />
                    )}
                />
            </FieldGroup>
            {!currentIsInputNode && (
                <NodeRules
                    key={`${node.id}-rules`}
                    node={{ ...node, data: currentNodeData }}
                    incomingNodes={incomingNodes}
                    incomingEdges={incomingEdges}
                    variableSuggestions={variableSuggestions}
                    variableActivityLevels={variableActivityLevels}
                />
            )}
        </TabsContent>
    )
}
