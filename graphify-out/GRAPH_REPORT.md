# Graph Report - INVORA_GDSP_NEW  (2026-12-15)

## Corpus Check
- 60 files · ~91,000 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: .bak 1, (none) 1, .webmanifest 1)

## Summary
- 459 nodes · 1184 edges · 24 communities (22 shown, 2 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b18ee87c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- store.tsx
- index.ts
- package.json
- TransactionsPage
- LabelsPage
- compilerOptions
- dbRouter.ts
- compilerOptions
- crypto.ts
- App.tsx
- registerSupervisorRoutes
- HandoverPage.tsx
- DatabasePage
- SupervisorStoragePanel.tsx
- DashboardPage.tsx
- dependencies
- StaffRole
- scripts
- bootstrap.ts
- isValidDbKey
- sw.js
- main.tsx
- @tailwindcss/vite

## God Nodes (most connected - your core abstractions)
1. `ClayButton()` - 40 edges
2. `useInvora()` - 39 edges
3. `ClayCard()` - 35 edges
4. `react` - 34 edges
5. `TransactionsPage()` - 28 edges
6. `lucide-react` - 26 edges
7. `LabelsPage()` - 22 edges
8. `InvoraContextValue` - 22 edges
9. `InvoraShell()` - 22 edges
10. `DatabasePage()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `parsePagePermissions()` --calls--> `normalizePagePermissions()`  [EXTRACTED]
  worker/index.ts → src/types/invora.ts
- `MaterialSearchContext` --references--> `Material`  [EXTRACTED]
  src/lib/fuzzySearch.ts → src/types/invora.ts
- `SessionUser` --references--> `StaffRole`  [EXTRACTED]
  worker/crypto.ts → src/types/invora.ts
- `HandoverRow` --references--> `HandoverStatus`  [EXTRACTED]
  src/pages/HandoverPage.tsx → src/types/invora.ts
- `QueueRow` --references--> `DbGroup`  [EXTRACTED]
  worker/dbRouter.ts → src/types/invora.ts

## Import Cycles
- None detected.

## Communities (24 total, 2 thin omitted)

### Community 0 - "store.tsx"
Cohesion: 0.08
Nodes (51): BottomNavProps, NavTab, RackDetailModalProps, DEMO_SNAPSHOT, FavoriteItem, InvoraOfflineDB, KvEntry, offlineDb (+43 more)

### Community 1 - "index.ts"
Cohesion: 0.08
Nodes (16): BonanItem, parseCookie(), getGroupReadDbKeys(), ActiveSessionUser, BULK_DELETE_TABLE_MAP, computeNextBonanNumber(), getActiveSessionUser(), getOptionalAuth() (+8 more)

### Community 2 - "package.json"
Cohesion: 0.13
Nodes (21): devDependencies, @cloudflare/vite-plugin@^1.0.10, @cloudflare/workers-types@^5.0.0, tailwindcss@^4.1.4, @types/qrcode@^1.5.5, @types/react@^19.1.2, @types/react-dom@^19.1.2, typescript@^5.8.3 (+13 more)

### Community 3 - "TransactionsPage"
Cohesion: 0.18
Nodes (17): hasBonanContent(), makeEmptyLine(), TransactionsPage(), applyBonanMaterialSelection(), applyMaterialSelection(), applyRackSelection(), cancelEditBonan(), duplicateLine() (+9 more)

### Community 4 - "LabelsPage"
Cohesion: 0.15
Nodes (6): buildLabelFrameBackground(), getContrastTextColor(), LabelsPage(), handleAddDraft(), handleSaveAndPreview(), validateLabelForm()

### Community 5 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+9 more)

### Community 6 - "dbRouter.ts"
Cohesion: 0.15
Nodes (16): ArchiveRecord, DbGroup, DbKey, RotationConfig, SupervisorAuditLog, ALL_DB_KEYS, buildQueueInsertStmt(), completeQueueByIds() (+8 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+7 more)

### Community 8 - "crypto.ts"
Cohesion: 0.26
Nodes (12): bytesToHex(), createSessionToken(), encoder, fromBase64Url(), getHmacKey(), hexToBytes(), isStrongPassword(), sha256Hex() (+4 more)

### Community 9 - "App.tsx"
Cohesion: 0.06
Nodes (57): lucide-react, react, App(), DatabasePage, HandoverPage, InvoraShell(), LabelsPage, PageSkeleton() (+49 more)

### Community 12 - "registerSupervisorRoutes"
Cohesion: 0.26
Nodes (14): hashPassword(), carryOverOpenBonans(), getDbByKey(), getRotationConfigs(), getSupervisorStorageOverview(), logSupervisorAudit(), measureDbSize(), processPendingQueue() (+6 more)

### Community 13 - "HandoverPage.tsx"
Cohesion: 0.21
Nodes (13): ClayConfirmModal(), BonanGroup, formatFullDateId(), getTodayWib(), groupRowsByBonan(), HandoverPage(), executeSaveHandover(), handleClickSaveButton() (+5 more)

### Community 14 - "DatabasePage"
Cohesion: 0.22
Nodes (11): xlsx@^0.18.5, xlsx, handleExportUsageExcel(), DatabasePage(), executeConfirmedDelete(), handleDownloadTemplate(), handleExcelImport(), renderSelectBox() (+3 more)

### Community 15 - "SupervisorStoragePanel.tsx"
Cohesion: 0.15
Nodes (11): PinModal(), handleDigit(), submitPin(), formatBytes(), GROUP_LABELS, PinAction, ROLE_BADGE, SupervisorStoragePanel() (+3 more)

### Community 17 - "DashboardPage.tsx"
Cohesion: 0.14
Nodes (18): ClayChip(), ClayChipProps, StatusBadge(), ClaySelect(), MaterialDetailModalProps, levenshtein(), MaterialSearchContext, normalizeText() (+10 more)

### Community 18 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, dexie@^4.0.11, exceljs@^4.4.0, hono@^4.7.10, html5-qrcode@^2.3.8, lucide-react@^0.487.0, qrcode@^1.5.4, react@^19.1.0 (+5 more)

### Community 19 - "StaffRole"
Cohesion: 0.33
Nodes (5): StaffRole, SessionUser, Env, app, RouteHelpers

### Community 21 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, db:migrate:local, db:migrate:remote, deploy, dev, preview, typecheck

### Community 22 - "bootstrap.ts"
Cohesion: 0.29
Nodes (6): ALPA1_DDL, DEMO_PASS_HASHES, ensureDatabasesReady(), HANDOVER_DDL, LABEL_DDL, TX_DDL

### Community 23 - "isValidDbKey"
Cohesion: 0.40
Nodes (5): getActiveDbKey(), getAllGroupReadDbKeys(), build(), isValidDbKey(), logDbAudit()

### Community 26 - "main.tsx"
Cohesion: 0.25
Nodes (5): react-dom@^19.1.0, react-dom, BeforeInstallPromptEvent, registerServiceWorker(), usePwaInstall()

### Community 27 - "@tailwindcss/vite"
Cohesion: 0.29
Nodes (6): @tailwindcss/vite@^4.1.4, vite@^6.3.5, @vitejs/plugin-react@^4.4.1, @tailwindcss/vite, vite, @vitejs/plugin-react

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `App.tsx` to `store.tsx`, `package.json`, `HandoverPage.tsx`, `SupervisorStoragePanel.tsx`, `DashboardPage.tsx`, `dependencies`, `main.tsx`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Should `store.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08360655737704918 - nodes in this community are weakly interconnected._
- **Why does `TransactionsPage()` connect `TransactionsPage` to `App.tsx`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07741935483870968 - nodes in this community are weakly interconnected._
- **Why does `LabelsPage()` connect `LabelsPage` to `App.tsx`, `DashboardPage.tsx`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.12554112554112554 - nodes in this community are weakly interconnected._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._