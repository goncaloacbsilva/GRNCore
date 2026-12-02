import {
    Command,
    CommandDialog,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command'
import { FIT_VIEW_OPTIONS } from '@/components/views/editor/graph/config'
import type {
    EditableRegulatoryEdge,
    RegulatoryNodeProperties,
} from '@/lib/schema'
import { useReactFlow, type Edge, type Node } from '@xyflow/react'
import { LocateFixedIcon } from 'lucide-react'
import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { findNodeMatches, type FindNodeCandidate } from './find-node-utils'

interface FindNodeDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    candidates: FindNodeCandidate[]
}

export function FindNodeDialog({
    open,
    onOpenChange,
    candidates,
}: FindNodeDialogProps) {
    const { fitView, setEdges, setNodes } = useReactFlow<
        Node<RegulatoryNodeProperties>,
        Edge<EditableRegulatoryEdge>
    >()
    const [query, setQuery] = useState('')
    const deferredQuery = useDeferredValue(query)
    const result = useMemo(
        () => findNodeMatches(candidates, deferredQuery),
        [candidates, deferredQuery]
    )

    const handleOpenChange = useCallback(
        (nextOpen: boolean) => {
            if (!nextOpen) {
                setQuery('')
            }
            onOpenChange(nextOpen)
        },
        [onOpenChange]
    )

    const focusNode = useCallback(
        (nodeId: string) => {
            setNodes((nodes) =>
                nodes.map((node) => {
                    const selected = node.id === nodeId
                    return node.selected === selected
                        ? node
                        : { ...node, selected }
                })
            )
            setEdges((edges) =>
                edges.map((edge) =>
                    edge.selected ? { ...edge, selected: false } : edge
                )
            )
            onOpenChange(false)
            void fitView({
                nodes: [{ id: nodeId }],
                padding: 1,
                duration: 300,
                interpolate: 'smooth',
                ...FIT_VIEW_OPTIONS,
            })
        },
        [fitView, onOpenChange, setEdges, setNodes]
    )

    return (
        <CommandDialog
            open={open}
            onOpenChange={handleOpenChange}
            title="Find node"
            description="Search nodes by name and focus one in the graph."
        >
            <Command shouldFilter={false}>
                <CommandInput
                    autoFocus
                    value={query}
                    onValueChange={setQuery}
                    placeholder="Search nodes by name..."
                />
                <CommandList>
                    <CommandEmpty>No matching nodes</CommandEmpty>
                    {result.matches.length > 0 && (
                        <CommandGroup heading="Nodes">
                            {result.matches.map((candidate) => (
                                <CommandItem
                                    key={candidate.id}
                                    value={candidate.id}
                                    onSelect={() => focusNode(candidate.id)}
                                >
                                    <LocateFixedIcon />
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate">
                                            {candidate.name}
                                        </div>
                                        {candidate.id !== candidate.name && (
                                            <div className="truncate text-xs text-muted-foreground">
                                                {candidate.id}
                                            </div>
                                        )}
                                    </div>
                                </CommandItem>
                            ))}
                            {result.total > result.matches.length && (
                                <div className="px-2 py-2 text-xs text-muted-foreground">
                                    Showing {result.matches.length} of{' '}
                                    {result.total} matches
                                </div>
                            )}
                        </CommandGroup>
                    )}
                </CommandList>
            </Command>
        </CommandDialog>
    )
}
