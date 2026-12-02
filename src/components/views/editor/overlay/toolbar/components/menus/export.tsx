import {
    MenubarContent,
    MenubarGroup,
    MenubarItem,
    MenubarMenu,
    MenubarTrigger,
} from '@/components/ui/menubar'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
    InterchangeFormat,
    ModelExportValidationError,
    type ModelExportValidationIssue,
} from '@/lib/interchange'
import { InterchangeFormatDescription } from '@/lib/interchange/interchanger'
import { useChangesTracking } from '@/store'
import { CircleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

interface ExportFailure {
    format: InterchangeFormat
    message: string
    issues: ModelExportValidationIssue[]
}

function getExportFailure(
    format: InterchangeFormat,
    error: unknown
): ExportFailure {
    return {
        format,
        message: error instanceof Error ? error.message : String(error),
        issues: error instanceof ModelExportValidationError ? error.issues : [],
    }
}

export function ExportMenu() {
    const exportModel = useChangesTracking((state) => state.export)
    const [exportFailure, setExportFailure] = useState<ExportFailure | null>(
        null
    )
    const [detailsOpen, setDetailsOpen] = useState(false)

    const getDescription = (format: InterchangeFormat) => {
        const desc = InterchangeFormatDescription[format].split(' ')

        return (
            <>
                {desc.slice(0, -1).join(' ')}
                <strong>{desc[desc.length - 1]}</strong>
            </>
        )
    }

    const handleExport = (format: InterchangeFormat) => {
        toast.promise<void>(() => exportModel(format), {
            loading: `Exporting model as ${format.toUpperCase()}...`,
            success: `Model exported as ${format.toUpperCase()}`,
            error: (error) => {
                const failure = getExportFailure(format, error)
                setExportFailure(failure)

                return {
                    message: `Failed to export model as ${format.toUpperCase()}`,
                    description:
                        failure.issues.length === 1
                            ? '1 rule requires attention.'
                            : failure.issues.length > 1
                              ? `${failure.issues.length} rules require attention.`
                              : 'The export could not be completed.',
                    action: {
                        label: 'Details',
                        onClick: () => {
                            setExportFailure(failure)
                            setDetailsOpen(true)
                        },
                    },
                    duration: 10000,
                }
            },
            position: 'top-right',
        })
    }

    return (
        <>
            <MenubarMenu>
                <MenubarTrigger>Export</MenubarTrigger>
                <MenubarContent>
                    <MenubarGroup>
                        {Object.values(InterchangeFormat).map((format) => (
                            <MenubarItem
                                onClick={() => handleExport(format)}
                                key={format}
                            >
                                {getDescription(format)}
                            </MenubarItem>
                        ))}
                    </MenubarGroup>
                    {/* <MenubarSeparator />
                    <MenubarGroup>
                        <MenubarItem>Image (.png)</MenubarItem>
                        <MenubarItem>Image (.svg)</MenubarItem>
                    </MenubarGroup> */}
                </MenubarContent>
            </MenubarMenu>

            <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
                <DialogContent
                    size="lg"
                    className="max-h-[80vh] grid-rows-[auto_minmax(0,1fr)_auto]"
                >
                    <DialogHeader>
                        <DialogTitle>Export details</DialogTitle>
                        <DialogDescription>
                            {exportFailure
                                ? `The model could not be exported as ${exportFailure.format.toUpperCase()}.`
                                : 'The model could not be exported.'}
                        </DialogDescription>
                    </DialogHeader>

                    {exportFailure?.issues.length ? (
                        <div className="min-h-0 overflow-y-auto rounded-md border">
                            {exportFailure.issues.map((issue) => (
                                <section
                                    key={`${issue.nodeId}:${issue.ruleId}`}
                                    className="border-b p-4 last:border-b-0"
                                >
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                        <h4 className="font-medium">
                                            {issue.nodeName || issue.nodeId}
                                        </h4>
                                        <span className="text-xs text-muted-foreground">
                                            Target level {issue.target}
                                        </span>
                                    </div>
                                    <code className="mt-2 block overflow-x-auto rounded-sm bg-muted px-2 py-1.5 text-xs whitespace-pre-wrap">
                                        {issue.expression}
                                    </code>
                                    <ul className="mt-3 space-y-1 text-sm text-destructive">
                                        {issue.reasons.map((reason) => (
                                            <li key={reason}>{reason}</li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    ) : (
                        <Alert variant="destructive">
                            <CircleAlertIcon />
                            <AlertTitle>Export failed</AlertTitle>
                            <AlertDescription className="whitespace-pre-wrap">
                                {exportFailure?.message ??
                                    'No additional details are available.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    <DialogFooter showCloseButton />
                </DialogContent>
            </Dialog>
        </>
    )
}
