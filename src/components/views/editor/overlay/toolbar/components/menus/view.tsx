import {
    MenubarContent,
    MenubarGroup,
    MenubarItem,
    MenubarMenu,
    MenubarShortcut,
    MenubarTrigger,
} from '@/components/ui/menubar'
import { FindNodeDialog } from '@/components/views/editor/dialogs'
import type { FindNodeCandidate } from '@/components/views/editor/dialogs/find-node-utils'
import { useViewActions } from '@/hooks'
import type {
    EditableRegulatoryEdge,
    RegulatoryNodeProperties,
} from '@/lib/schema'
import { formatForDisplay } from '@tanstack/react-hotkeys'
import { useReactFlow, type Edge, type Node } from '@xyflow/react'
import { useState } from 'react'

export function ViewMenu() {
    const { resetZoom, zoomIn, zoomOut } = useViewActions()
    const { getNodes } = useReactFlow<
        Node<RegulatoryNodeProperties>,
        Edge<EditableRegulatoryEdge>
    >()
    const [findNodeOpen, setFindNodeOpen] = useState(false)
    const [findNodeCandidates, setFindNodeCandidates] = useState<
        FindNodeCandidate[]
    >([])

    const openFindNode = () => {
        setFindNodeCandidates(
            getNodes()
                .map((node) => ({ id: node.id, name: node.data.name }))
                .sort((left, right) => left.name.localeCompare(right.name))
        )
        setFindNodeOpen(true)
    }

    return (
        <>
            <MenubarMenu>
                <MenubarTrigger>View</MenubarTrigger>
                <MenubarContent className="w-44">
                    <MenubarGroup>
                        <MenubarItem onSelect={openFindNode}>
                            Find node
                        </MenubarItem>
                        <MenubarItem onSelect={resetZoom}>
                            Reset Zoom{' '}
                            <MenubarShortcut>
                                {formatForDisplay('R')}
                            </MenubarShortcut>
                        </MenubarItem>
                        <MenubarItem onSelect={zoomIn}>Zoom In</MenubarItem>
                        <MenubarItem onSelect={zoomOut}>Zoom Out</MenubarItem>
                    </MenubarGroup>
                </MenubarContent>
            </MenubarMenu>

            <FindNodeDialog
                open={findNodeOpen}
                onOpenChange={setFindNodeOpen}
                candidates={findNodeCandidates}
            />
        </>
    )
}
