# GRN Core Architecture Decisions Report

**Scope.** This report was reconciled against the current checkout at `196074f` (31 October 2026) and the complete locally available Git history: 419 commits across `main`, feature branches, remote-tracking branches, and the performance-test WIP commits. The checkout is the `performance` branch, nine commits ahead of `main` at `b550d43`; branch-specific decisions are identified explicitly. Commit messages are useful evidence of intent, but the current implementation is the source of truth. Decisions marked **superseded** describe an important architectural transition rather than a current dependency.

## Executive Summary

GRN Core is a browser-first, static React application for editing gene regulatory networks. Its architecture centres on a stable internal graph model and keeps external formats, browser persistence, UI state, graph-canvas state, and remote data sources at explicit boundaries. The major evolutionary pattern is replacing generic infrastructure with domain-specific implementations where generic behaviour exposed editor correctness or performance problems.

The clearest examples are the migration from G6 to React Flow, from generic Zustand time travel to a custom graph-history journal, and from a general bioLQM conversion layer to format-specific import/export implementations. The `performance` branch extends this pattern by making validation, dragging, history application, and persistence proportional to semantic or local changes rather than to the complete graph wherever possible.

## Current Architecture

```text
Routes and layouts (TanStack Router)
    |
    +-- Models: local metadata and community catalogues
    |       |
    |       +-- OPFS persistence / remote catalogue cache
    |       +-- Community source adapters and model downloads
    |
    +-- Editor route
            |
            +-- React Flow canvas and custom regulatory elements
            +-- Zustand UI state / local theme preferences
            +-- Domain-aware history journal
            +-- InternalGRNModel (canonical model boundary)
                    |
                    +-- Zod schemas and regulatory-rule validation
                    +-- BNET / SBML-qual / GINML / ZGINML interchangers
                    +-- OPFS snapshots serialized in a Web Worker

External browser requests
    +-- Community catalogue/model sources through model-fetcher adapters
    +-- NCBI gene-name suggestions (optional enhancement)
```

## Decisions

### 1. Deliver a static, browser-first application

**Decision.** GRN Core is built with React and Vite, deployed as static files to GitHub Pages. It has no application server or database in the current architecture.

**Evidence.** The initial GitHub Pages deployment was added in `e54c426` and the base-path correction followed in `674f687`. The current deployment workflow builds `dist` and deploys it with GitHub Pages. The Vite configuration selects the repository base path during CI, generates a `404.html` SPA fallback, enables route-level code splitting, and isolates large vendor groups such as React Flow, Monaco, and Lexical.

**Why it matters.** This keeps the tool platform-independent and cheap to operate, but shifts durable-data responsibility to the browser and export files. The local-model UI explicitly communicates that browser storage may be cleared, so exports are the portable backup mechanism.

**Implementation boundary.** Electron, Tauri, and CEF are possible future wrappers, but the repository contains no desktop-packaging configuration. They are not part of the implemented architecture, and offline use should not be attributed to a packaged build.

**Current code.** `.github/workflows/deploy.yml`, `vite.config.ts`, and `src/routes/models/local.tsx`.

### 2. Use React Flow as the graph interaction engine

**Decision.** The graph editor uses `@xyflow/react` (React Flow) rather than AntV G6.

**Evolution.** The initial editor used G6 with custom extensions (`18ce4e1` and `318a505`). Commit `25012fe`, _Move from antv/g6 to React Flow (#13)_, removed G6 and introduced React Flow's controlled node/edge state and custom node/edge registrations.

**Rationale inferred from the migration.** React Flow provides a React-native controlled canvas, hooks, provider, selection, connection, viewport, and node/edge state APIs. This better fits the surrounding React components and enables custom regulatory interactions without owning the full graph lifecycle.

**Trade-off.** GRN Core still owns its domain-specific geometry: parallel-edge separation, self-loop layout, editable control points, endpoint handles, and regulatory node/edge rendering. React Flow is the interaction substrate, not the biological graph model.

**Current code.** `src/components/views/editor/graph/graph.tsx`, `src/components/views/editor/view.tsx`, and `src/components/views/editor/graph/elements/`.

### 3. Maintain a canonical internal model independent of file formats

**Decision.** All editor, persistence, history, and interchange workflows converge on `InternalGRNModel`: title, optional annotations, typed regulatory nodes, and typed regulatory edges.

**Evidence.** The model is defined in `src/lib/schema/internal-model.ts` and is used by `history.ts`, OPFS storage, routes, and every interchanger. The schema work began before the graph-engine migration (`c1268b3` and `3f90fcf`) and became the format boundary during the import/export work.

**Why it matters.** The application can import several formats, normalize them once, edit one representation, persist that representation, and export to a chosen format. The canvas library and any particular external standard do not become the application data model.

**Trade-off.** Some external-standard semantics cannot map perfectly. Format modules must make explicit conversion choices rather than passing opaque source objects through the editor.

**Current code.** `src/lib/schema/internal-model.ts`, `src/store/history.ts`, and `src/lib/interchange/`.

### 4. Put validation and normalization at the domain boundary

**Decision.** Regulatory node, edge, annotation, metadata, and catalogue data are modeled with Zod schemas. Input can be normalized to a safe editable value rather than rejected wholesale.

**Evidence.** `RegulatoryNodePropertiesSchema` provides defaults and `normalizeRegulatoryNodeProperties` preserves an invalid raw name so it remains editable. Routes parse loader inputs, and persistence validates metadata and catalogues before they are used. This approach originated with the early schema commits and was reinforced by `69b8e01`, `d9a0004`, and the route-loader validation in `05ff2e2`.

**Why it matters.** Imported or partially edited models can be represented in the UI without allowing malformed values to silently propagate as valid domain data. It also gives importers and forms a shared contract.

**Performance-branch refinement.** Commit `e635caa` separates semantic changes from presentation-only changes and validates only affected rules and interaction levels. Stable maps index nodes and incoming/outgoing edges, so selection, position, and routing changes do not trigger full-graph semantic validation.

**Current code.** `src/lib/schema/`, `src/routes/edit.$modelId.tsx`, `src/routes/models/local.tsx`, and `src/components/views/editor/graph/validation.ts` on the `performance` branch.

### 5. Treat regulatory rules as a language, not free-form strings

**Decision.** Rule expressions are parsed with an Ohm grammar and evaluated through semantic operations; graph-aware validation then checks the expression against incoming nodes, interaction signs, and activity thresholds.

**Evidence.** The two regulatory-rule feature phases, `8352b42` and `a436f21`, introduced the grammar, semantics, editor integration, and contextual validation. The current validation builds edge constraints before accepting a rule reference.

**Why it matters.** Syntax highlighting alone cannot establish whether a rule is meaningful in the graph. This design catches both malformed expressions and invalid biological references while keeping the expression text editable.

**Trade-off.** The grammar and semantic conversion logic are maintained in the client and must evolve with supported interchange semantics.

**Current code.** `src/lib/regulatory-rules/` and the validity reconciliation in `src/components/views/editor/graph/graph.tsx`.

### 6. Separate canvas state, UI state, history state, and durable model state

**Decision.** React Flow owns immediate canvas node/edge state; Zustand stores cross-component editor UI state and small application-state stores; the history store owns the loaded model snapshot and persistence boundary; OPFS stores durable model data.

**Evidence.** `useNodesState` and `useEdgesState` are local to `Graph`, while `useEditorStore` contains dialogs, modes, selection IDs, clipboard, theme preferences, and transient guards. Its `localStorage` partialization contains only custom node themes. `useChangesTracking` loads/saves the current model snapshot and keeps the undo/redo journal in memory. This split started with the state-management milestone `5f561fa` and evolved as history and persistence were introduced.

**Why it matters.** The graph canvas remains responsive and library-native; UI preferences survive refreshes without making them part of the biological model; saved models are not coupled to every editor interaction.

**Trade-off.** State ownership must be respected carefully. History application uses explicit flags such as `isApplyingHistory` and `isSnapshotPaused` to avoid recording programmatic canvas updates as user edits.

**Important boundary.** Selection, viewport configuration, clipboard contents, and the undo/redo journal are not persisted across browser sessions. The durable graph snapshot is persisted in OPFS; UI preference persistence is currently limited to custom node themes.

**Current code.** `src/store/editor.ts`, `src/store/history.ts`, and `src/components/views/editor/graph/graph.tsx`.

### 7. Replace generic time travel with a domain-aware history journal

**Decision.** Undo/redo is implemented as a bounded custom journal of forward and backward `microdiff` patches over one canonical graph state.

**Evolution.** The first implementation used `zustand-travel`/Travels (`3e92826`, `888559b`, and `b660d77`). It was patched to stop tracking selection state (`bd4b7c8` and `eacb7c2`) and bounded to 100 entries (`6a28ce5`). Commit `9a05ef3`, _History (#31)_, replaced the generic middleware with the current journal.

**Rationale.** A graph editor generates framework-level mutations that are not meaningful user edits: selection, dragging, measurements, dimensions, z-indexes, accessibility fields, and validity recalculation. The journal canonicalizes snapshots, filters that noise, discards the redo tail after a new edit, stores inverse patches for undo, groups multi-step operations, and keeps at most 100 entries.

**Performance-branch refinement.** Commit `26d4194` removes the full `afterState` snapshot from every entry. The journal now retains patches plus one canonical state, preserves object identity for unaffected elements when applying history, and passes the same mutations to persistence. Memory therefore grows with recorded changes rather than with one full model copy per history entry.

**Important boundary.** Model title and model annotations are deliberately outside graph history. The current comment in `sanitizeSnapshot` makes this explicit. That is a product decision, not an omission.

**Current code.** `src/store/history.ts`, `src/lib/history-utils.ts`, and `src/hooks/use-history.ts`.

**Residual cleanup.** `travels` and `zustand-travel` remain in `package.json`, but no active source import uses them. They are historical dependency residue and can be removed after confirming no planned restoration or external tooling depends on them.

### 8. Persist local models and catalogues in the Origin Private File System

**Decision.** Durable browser data uses OPFS through `opfs-tools`, with a separate metadata index and snapshot files. A small Zustand status store exposes saving state to the UI.

**Evidence.** OPFS integration began in `af0680d` and was expanded in `3d794bb` (_Persistence (#32)_). `opfs-storage.ts` detects browser support, serializes writes through a promise queue, stores snapshots under `/snapshots`, and stores the list metadata in `/metadata.json`.

**Why it matters.** OPFS suits large structured local data better than using `localStorage` for models, while metadata can be listed without reading every snapshot. The serialized write queue prevents concurrent metadata/snapshot operations from racing.

**Performance-branch refinement.** Commit `26d4194` moves snapshot parsing and serialization to a Web Worker when available, removes pretty-print whitespace from snapshot files, coalesces pending writes per model, and allows mutation batches to update a worker-held snapshot. Route transitions can flush pending saves. These measures keep full-model JSON work and obsolete intermediate saves away from the main interaction path.

**Trade-off.** The storage is browser-origin scoped and can be evicted; there is no cross-device synchronization. The application provides import/export and warns users accordingly.

**Implementation boundary.** OPFS persists the latest model snapshot and catalogue cache. The current application does not persist historical model versions or provide a crash-recovery journal, so OPFS capability should not be described as implemented versioning or recovery.

**Current code.** `src/lib/persistence/opfs-storage.ts`, `src/lib/persistence/snapshot-serializer.ts`, `src/lib/persistence/snapshot-serializer.worker.ts`, `src/store/persistence.ts`, and `src/routes/models/local.tsx`.

### 9. Use an interchanger port with format-specific adapters

**Decision.** Import/export is exposed through an `Interchanger` abstraction and registry, with dedicated BNET, SBML-qual, GINML, and ZGINML implementations. All adapters exchange `ArrayBuffer` content and return the canonical internal model.

**Evolution.** BNET support arrived in `09ed2a1`; SBML support initially used a bioLQM conversion layer in `31c6dde`; GINML/ZGINML followed in `b0201ad`. Commit `8693880`, _Interchange formats (#36)_, removed the generic bioLQM adapter and reorganized the format implementations into focused modules with fixtures and round-trip tests.

**Rationale.** Each standard has materially different XML, MathML, logical rule, annotation, layout, and archive semantics. Direct adapters make those rules visible, independently testable, and less vulnerable to the memory and conversion issues addressed around `398d079` and `cf68a67`.

**Trade-off.** More domain code is owned locally, but behaviour is explicit and format-specific tests protect it.

**Current code.** `src/lib/interchange/base.ts`, `src/lib/interchange/interchanger.ts`, `src/lib/interchange/{bnet,sbml,ginml}/`, and `src/lib/interchange/zginml.ts`.

### 10. Preserve rich annotations through a shared persisted representation

**Decision.** Model, node, and edge annotations use a persisted schema that can carry editor content and references, and format adapters handle annotation embedding/extraction where the target format permits it.

**Evidence.** Annotations were introduced in `adacd8b`; their persisted schema was propagated through the model and SBML layer in `4ef4cdd`, `b697c21`, and `9fccd23`. GINML has its own annotation conversion module, mirroring the format-specific adapter decision.

**Why it matters.** Documentation is first-class model data rather than a purely visual panel. Keeping a common representation allows persistence and interchange to preserve it as far as external formats allow.

**Trade-off.** The annotation editor's serialized rich-text state is an application format. Export adapters must deliberately degrade or encode it for formats that do not share that representation.

**Current code.** `src/lib/schema/annotations.ts`, `src/components/views/editor/overlay/annotations/`, `src/lib/interchange/sbml/annotations.ts`, and `src/lib/interchange/ginml/annotations.ts`.

### 11. Model management is route-driven and metadata-first

**Decision.** Local models are identified by route parameter, loaded at the route boundary, and listed/filtered from metadata rather than by eagerly loading every full graph snapshot.

**Evidence.** The Local Models milestone (`969166e`) introduced routes, metadata, and an OPFS-backed list. The editor route loads the selected snapshot and redirects to the local list when it does not exist. The route-loader update in `05ff2e2` validates loader data and avoids route preloads mutating editor state.

**Why it matters.** Navigation owns model selection and failure handling; listing remains inexpensive as the number or size of saved models grows; editor state does not leak from speculative preloads.

**Current code.** `src/routes/edit.$modelId.tsx`, `src/routes/models/`, `src/lib/schema/model-metadata.ts`, and `src/lib/persistence/opfs-storage.ts`.

### 12. Cache community catalogues locally and refresh by version

**Decision.** Community model catalogues are cached in OPFS, displayed from cache when available, and refreshed through a version check with a 15-minute freshness window. Remote models are copied into the local-model space before editing.

**Evidence.** Community models were introduced in `a1b8813`; catalogue persistence appears in `809770c`; `cf99255` added version metadata and freshness handling. The community route renders cached entries first, attempts a refresh, and retains cached data when a refresh fails.

**Source boundary.** Catalogue discovery is delegated to the versioned `@grn-core/model-fetchers` package, which exposes supported sources, catalogue fetching, version lookup, and source adapters. BioModels and GINsim downloads currently have source-specific handling in the application because their file-discovery and raw-file APIs require additional logic.

**Why it matters.** Browsing does not depend on every network request succeeding, while catalogue changes can still become visible promptly. Copying a community model locally establishes clear ownership: the imported model can be edited and persisted without mutating the remote source.

**Trade-off.** Cached catalogue metadata may be stale for up to the refresh policy and source-specific downloading still has to handle different APIs.

**Performance-branch refinement.** Commit `ff10e00` makes the copy workflow an explicit download, preparation, conversion, save, and navigation pipeline. Each stage has user-visible progress and bounded network requests, and the imported remote model becomes an ordinary local model before the editor opens.

**Current code.** `src/lib/persistence/community-catalogs.ts` and `src/routes/models/community.tsx`.

### 13. Use file-based, typed routing with loader validation

**Decision.** The application uses TanStack Router file routes and a generated typed route tree. Root and parent routes own redirect/layout behaviour; loaders perform data acquisition and validate their inputs.

**Evidence.** Routing became part of the local-model architecture in `969166e`. The current routes redirect `/models` to `/models/local`, provide parent layouts and route metadata, and validate the edit-route loader context using Zod. Generated `src/routeTree.gen.ts` is intentionally ignored from source control (`c562eb4`).

**Why it matters.** URLs are stable entry points for models, layout ownership is explicit, and data loading has a natural failure boundary before the editor renders.

**Current code.** `src/routes/__root.tsx`, `src/routes/models/`, `src/routes/edit.$modelId.tsx`, and `src/main.tsx`.

### 14. Treat external biological assistance as optional enrichment

**Decision.** Node creation may query NCBI for gene-name suggestions, but users can always create a custom node without a network response. Suggestions enrich input rather than define model validity or identity.

**Evidence.** Commit `98e1a9b` introduced the NCBI autocomplete request. Queries shorter than two characters are ignored, requests are debounced, results are normalized and cached in memory, and stale or cancelled responses cannot replace the current query's results.

**Why it matters.** This partially addresses external biological metadata integration without coupling the canonical model or core editing workflow to a third-party service. The editor remains usable when the service is unavailable.

**Trade-off.** The integration uses NCBI's callback-based autocomplete endpoint from the browser. It is not a general metadata-validation subsystem, and its availability, response shape, and cross-origin behaviour remain external dependencies.

**Current code.** `src/components/views/editor/dialogs/add-node-dialog.tsx`.

### 15. Scale editor work with visible, affected, or semantically changed elements

**Decision status.** **Implemented on the `performance` branch, not yet merged into `main`.** Large-graph responsiveness is addressed through a coordinated set of policies rather than one isolated optimization.

**Evidence.** Commit `e635caa` enables React Flow's `onlyRenderVisibleElements`, introduces stable edge-render metadata, centralizes selection work, indexes incident edges for dragging, and moves rule and level validation into an incremental semantic pipeline. Commit `90859fd` defers or reduces expensive property-panel content. Commit `26d4194` removes full snapshots from history entries and moves persistence serialization off the main thread. Commit `bcc83b6` keeps model-opening transitions visible while heavy work completes.

**Why it matters.** A local interaction should not routinely scale with every node and edge in a model. The architecture distinguishes viewport work, semantic work, local topology changes, history mutations, and durable serialization so that each subsystem processes the smallest relevant set.

**Trade-off.** These optimizations add indexes, revision signals, worker state, and explicit transition stages. Correctness now depends on reliably classifying semantic versus presentation changes and flushing pending persistence work at lifecycle boundaries.

**Current code.** `src/components/views/editor/graph/graph.tsx`, `src/components/views/editor/graph/validation.ts`, `src/components/views/editor/graph/utils/node-drag.ts`, `src/components/views/editor/graph/edge-render-metadata-provider.tsx`, `src/store/history.ts`, and `src/lib/persistence/`.

### 16. Keep performance testing separate until its integration contract is ready

**Decision status.** **In progress, not part of the active source tree.** The WIP commit `94e00e8` contains Playwright configuration, graph bridges, model generation, reporting scripts, and performance specifications, but it is not an ancestor of either `main` or the current `performance` branch. The checkout contains an audit and recorded result artifacts, not the executable harness.

**Why it matters.** The history shows an intended black-box harness that can exercise generated graph sizes and format conversions, but benchmark results should not be presented as a maintained test capability until the scripts are committed, exposed in `package.json`, and assigned CI thresholds and environment controls.

## Cross-Cutting Architectural Principles

The decisions above repeatedly express five principles:

1. **Canonicalize at boundaries.** External files, browser storage, and history all map to a controlled internal model rather than exposing framework objects or source-format data throughout the application.
2. **Prefer domain semantics over generic state mechanics.** Rules are parsed, history ignores canvas noise, and interchange is format-specific where the biology requires it.
3. **Keep browser constraints visible.** The static deployment and OPFS choice avoid a backend, but the UI, caching policy, and export workflows acknowledge storage and network limits.
4. **Make expensive work incremental.** Metadata is separate from snapshots, catalogues are cached and refreshed conditionally, validation follows semantic revisions, dragging follows adjacency, and history stores diffs rather than complete undo snapshots.
5. **Degrade gracefully at network boundaries.** Community catalogues are cache-first, remote models become local copies before editing, and gene suggestions are optional.

## Superseded or Stale Components

| Component                         | Status                                   | Replacement / action                                                                           |
| --------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| AntV G6                           | Superseded in `25012fe`                  | React Flow with custom regulatory elements                                                     |
| `zustand-travel` / Travels        | Superseded in `9a05ef3`                  | Custom `microdiff` domain-aware journal; remove unused packages after dependency review        |
| Generic bioLQM interchange layer  | Superseded in `8693880`                  | Dedicated BNET, SBML, GINML, and ZGINML implementations                                        |
| Snapshot-per-history-entry design | Superseded in `26d4194` on `performance` | Patch-only entries over one canonical state                                                    |
| Performance-test WIP              | Not integrated                           | Commit the harness, expose scripts, and define reproducible CI thresholds before relying on it |

## Verification Notes

This report is a code-and-history analysis, not a claim that every historical commit represents a final decision. The current checkout contains production changes that are not yet on `main`; those decisions are labelled as `performance`-branch refinements. The performance harness remains available only through WIP history, while the audit and recorded result files in the checkout are evidence artifacts rather than runnable tests. Dependency status, branch ancestry, and active source imports were verified against the repository rather than inferred solely from commit messages.
