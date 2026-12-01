# Project Status

Last updated: 2026-12-01

## Current release snapshot — 2026-12-01

- Active development branch: `implementation/bootstrap-001`, current code HEAD `5f7e2db`. The `main` branch remains untouched at `f8f8a6e56f9fdfbc029c9350d45baf7bf0751ac3`.
- Latest successful Windows x64 preview installer: [GitHub Actions run 46646844794](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46646844794), built from `4691f80`. Package job passed. The installer remains unsigned; hosted runner success does not prove installation or backup-restore acceptance on the user's own Windows PC.
- The installer remains unsigned and opens the UI in the system browser rather than a native Tauri window. The successful runner build does **not** prove installation or backup-restore acceptance on the user's own Windows PC.
- Latest complete backend suite: **230 passed, 1 warning** on `4691f80` [run 46646844752](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46646844752).
- Storyboard/take-review, backup, task-result, execution-routing, artifact and settings-diagnostics focused workflows passed on `f69b79a`.
- Latest frontend build: `5f7e2db` [run 46647655406](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46647655406), including the Character Model Sheets UI. Windows installer for this UI commit is running [run 46647655397](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46647655397).
- The packaged build protects the credential key with Windows DPAPI. Authentication/authorization is still absent; keep the service on loopback and do not expose it to a LAN or the internet.
- The Persian first-run guide is [docs/QUICK_START_FA.md](QUICK_START_FA.md); detailed installation, backup/restore and data relocation instructions are in [docs/INSTALLATION.md](INSTALLATION.md).

This snapshot supersedes older dated notes below where they describe the installer, DPAPI, worker handlers, backup/restore or migrations as not yet implemented. Historical run records remain historical evidence and must not be treated as current-head test results.


## Repository and architecture

- Repository: `Masoud4444/masoud-ai-studio` (public source code; workspace data is designed to remain local/private).
- Active branch: `implementation/bootstrap-001`.
- `main` remains untouched. No merge or release has been performed.
- Product principle: **Full Vision, Simplified Architecture, Incremental Implementation**.
- Architecture: modular monolith; one backend, primary database, storage layer, AI Gateway, Agent Manager, Production Orchestrator and central Task Manager.
- Foundation 002 archive has not been inspected or imported into this implementation branch; current code must not be described as an import.

## Implemented backend

- Storyboard & Animatic v0.1: screenplay-evidence-linked shots, ordered shot metadata, reviewable image takes, ComfyUI image/video adapters, approved-take-only FFmpeg animatic rendering and OpenTimelineIO timeline interchange. Animatic output is stored in project assets and attached to the completed Task Manager record. v1 is silent/picture-only; audio and full editing remain staged.

- FastAPI application, SQLAlchemy 2 models, SQLite baseline and Alembic migrations 0001–0023.
- Project create/list/read/update/archive/restore API, optimistic version checks, duplicate-slug handling, escaped server-side search and pagination.
- First-class Project Context stored separately from generic metadata, schema-validated and updated under the same project version contract.
- Content-addressed asset storage using SHA-256, streamed uploads, size limits, temporary staging, atomic placement, MIME sniffing, filename sanitization, project listing and detach.
- AI Gateway provider registry, priority selection, OpenAI-compatible non-streaming completion, encrypted credentials and idempotent response storage (AES-256-GCM), SSRF-aware URL checks, DNS pinning, TLS verification, disabled redirects/proxies, sanitized errors, usage ledger and manually configured pricing history.
- Central Task Manager: idempotent task creation, dependency gates, priority, bounded attempts, leases, retries, cancellation, expired lease recovery and append-only events.
- Worker Supervisor: handler allowlist, lease heartbeat, bounded JSON results, sanitized handler errors and graceful shutdown. Disabled by default; when explicitly enabled, the app registers the local story and storyboard handlers. The cloud dispatcher is registered only when its endpoint and credentials are configured.
- Production Orchestrator: code-defined `creative.preproduction` v1 workflow, persisted runs/steps, idempotent creation, approval gates, pause/resume/cancel.
- Agent Manager: draft/enabled/disabled lifecycle, versioned config, provider/model checks, permissions/tool grants, approval requirements for write/execute grants, audit events and internal budget reservation ledger. A first text-only Agent Runtime is implemented at `POST /api/v1/agents/{agent_id}/run`, with explicit `ai.generate` permission, required model pricing, conservative pre-call budget reservation and Gateway idempotency.
- Story Engine v0.1: project-linked story dossiers, ordered editable scene scripts, beats, act structure, optimistic version checks and immutable full-story revisions. Explicit outline/scene generation tasks capture a bounded Project Context + Canonical Bible snapshot; proposals remain review-only until approved.
- Timeline & Event Continuity: story-scoped in-world events, explicit before/after constraints, cycle prevention and deterministic topological-layer analysis. Screenplay scene order is not treated as in-world chronology.
- Concurrency hardening: Project update/archive/restore, Research Vault assessment writes, Timeline event edits, continuity fact edits, Story/scene edits and scene reordering, reviewed AI outline/scene application, Character/Location Bible edits, Story Prop Registry edits, Agent Manager configuration edits, Storyboard shot edits and take-review transitions now use database-level expected-version claims. Regression coverage verifies stale writers cannot overwrite accepted edits or duplicate proposal application.
- Story Prop Registry: canonical story-scoped props with ownership checks, lifecycle status, holder links and optimistic versioning; continuity facts resolve registered prop IDs.
- Research Vault v0.3: source records, reusable project-source links, asset references, metadata-only URL records, bounded local PDF/DOCX extraction in a timed subprocess, exact evidence excerpts, SHA-256 evidence deduplication, project claims and evidence relations, append-only provenance, project-scoped full-text search, and versioned human-reviewed source-quality dimensions. Assessment updates are optimistic and audited; the product intentionally does not invent a universal numeric credibility score.
- Creative Asset Library backend v0.1: versioned semantic records reuse existing project assets and attach them to projects, stories, characters, locations, props, scenes or shots; prompts/provenance, supersession, review events and a single current approved revision per owner/category are persisted by migration 0023.

## Implemented frontend

- React + TypeScript + Vite responsive studio shell.
- Overview and Projects: listing, server-backed search/pagination, project creation, archive and restore.
- Project details: structured Project Context editor with optimistic concurrency and explicit local-only handling.
- Production room: create/list preproduction runs, inspect step state and approval gates, pause/resume/cancel controls; shared Project Context summary and edit path.
- AI agents: create draft profiles, view registry, enable/disable where provider/model requirements permit.
- Assets: project selection, upload, list and detach. Detach does not delete the shared content-addressed blob; shared Project Context summary and edit path.
- Research Vault workspace: register sources, browse project-linked sources, capture exact evidence excerpts/locators, create project claims, link evidence as support/contradiction/context, review claims, assess source tier/author/methodology/independence/recency with limitations and reviewer notes, and search records by project scope. Assessment revisions are audited and protected by expected-version checks. Shared Project Context summary/edit path is available.
- Story Engine workspace: create project stories, edit/reorder/add/remove scenes, review immutable revisions and request AI outline/scene proposals. Explicit generation requests include a bounded Project Context snapshot and Canonical Bible; proposals require human approval. Shared context is visible and editable.
- Project-scoped workspace loading ignores stale responses after project switches; Research Vault clears project-specific search/evidence/drafts, and Story Engine clears open story editors and pending AI proposals when switching projects.
- Characters & Worlds: character/world profiles, relationships, locations, world rules, scene links, continuity facts/issues and registered prop management; shared Project Context summary/edit path. Initial Character Model Sheets UI links uploaded project images to canonical characters by typed category, lists revisions and supports submit/re-submit, approve and reject.
- Timeline workspace: in-world event creation, scene references, explicit chronology relations and partial-order analysis; shared Project Context summary/edit path.
- Video & Audio now includes a project-scoped media review library with browser preview for supported audio/video formats, download and safe detach; generation and silent animatic rendering remain in Storyboard. Audio generation, mixing, captions, full editing and Compliance remain staged. Settings already includes backup/restore preferences and local diagnostics; advanced settings remain staged.
- Windows setup/start scripts and frontend guide are present under `scripts/` and `docs/FRONTEND.md`. The setup script checks Python 3.11+/Node.js 20+, installs dependencies, builds the frontend, then applies migrations.



## Backup and restore v0.1

- Added SQLite-consistent snapshots using SQLite's online backup API, avoiding unsafe live database file copies.
- Archives include the database and content-addressed asset storage, with a versioned manifest, per-file SHA-256/size records, atomic finalization and integrity verification.
- Verification rejects path traversal, duplicate paths, symbolic links, unsupported formats, excessive archive expansion and file/hash mismatches; the extracted database is checked with SQLite integrity_check.
- Added local API endpoints to create/list/verify backups. Restore is deliberately offline-only through a Windows utility and batch launcher; it refuses while the desktop API port is active and preserves timestamped rollback copies.
- DPAPI credential key is excluded by design. Encrypted provider credentials remain recoverable only with the original key under the same Windows user context; otherwise credentials must be re-entered.
- Targeted regression tests are isolated in the Backup service workflow; prior suites are not rerun.

## Verification evidence

- Backend run [#294](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46545595393), commit `4bdcb23fdc5e994fb2e4dcad8967e6fe2427356a`: **206 passed, 1 warning**; fresh SQLite Alembic upgrade reached migration 0022, including the new Research Vault assessment tests.
- Frontend build [#68](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46546584130), current commit `ebd9ca608ef759afe22848ee43bce99ad5b5d7e4`: TypeScript and Vite production build passed; npm audit reported **0 vulnerabilities**.
- Execution routing regression [#53](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46546584258), current commit: passed.
- Windows installer [#120](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46546584131), current media-workspace commit `ebd9ca608ef759afe22848ee43bce99ad5b5d7e4`: all steps passed, including frontend build, PyInstaller packaging, isolated DOCX parser smoke test, packaged app startup/migrations, offline backup/restore and data-migration utilities, Inno Setup compilation and artifact upload.
- Hosted Windows success is not equivalent to end-user installation on the target PC; Windows account/SmartScreen/browser interaction, provider interoperability, hardware-dependent ComfyUI/FFmpeg behavior and backup/restore still need local acceptance checks.
- CI mocks provider generation/model-list responses; no billable provider calls are made by CI.
- One Starlette/httpx deprecation warning remains in the backend suite; runner logs also report Node.js 20/punycode deprecation notices.

## Important security and implementation boundaries

- No authentication/authorization exists. Bind the API to localhost or a trusted private environment; do not expose it publicly.
- Never commit provider keys, encryption keys, local database files, generated assets or private project data.
- No provider API keys are configured by default. The system does not make paid calls automatically.
- Worker is disabled by default. When explicitly enabled, local story outline/scene and storyboard prompt/image/video/approved-take animatic handlers are registered; cloud dispatch additionally requires explicit endpoint/token configuration.
- Research Vault URLs are metadata only; no remote URL fetching, crawling or browser automation is performed. Uploaded document parsing/OCR/transcription and AI-assisted extraction are not implemented.
- Agent Runtime currently performs text-only model generation; it does not execute tool grants or access files. Tool Broker, tool execution, process sandbox, hard timeouts and operator recovery for abandoned reservations are not implemented. Runtime budget reservation and settlement are integrated for text-generation calls, but provider invoice reconciliation is not implemented.
- SQLite is single-worker only until multi-process locking is verified.
- Synchronous handlers cannot be forcibly interrupted; hard process-level timeout/isolation is not implemented.
- Windows DPAPI protection for the packaged credential key is implemented. Streaming, automatic retries/fallback, circuit breakers, provider concurrency controls, invoice reconciliation, hard worker isolation and independent security review remain outstanding.

## Creative asset persistence boundary

The project asset store, immutable content hashes, Story/Character/World records and revision snapshots, Storyboard shots/takes, generated media, task artifacts, and backup/restore foundations already persist data. They are not yet a complete semantic creative-library workflow. In particular, a character's visual model-sheet set (master, turnaround, expression, pose, wardrobe, color/material, animation and consistency sheets) is not yet a first-class versioned collection linked to that canonical character. General-purpose attachment roles, review/approval state, supersession history and typed links from assets to characters, locations, props, scenes and shots must be added without duplicating binary storage. See [Creative Asset Lifecycle](CREATIVE_ASSET_LIFECYCLE.md) for the required design and acceptance criteria.

## Not implemented yet

- Native Tauri desktop window, Android companion and hardened Web/PWA. A self-contained Windows x64 installer now exists, but it opens the local studio in the default browser rather than a native app window.
- OCR/transcription, automated source scoring and semantic/embedding search remain outstanding. Bounded PDF/DOCX extraction, manual source-quality assessment, metadata-only URL records, source/evidence/claim provenance and project-scoped full-text search are implemented.
- Universe/series/season/episode hierarchy, cross-story canon and franchise-level continuity remain outstanding. Story dossiers, scene scripts, beat/act structures, scene ordering, Character/World Bible, continuity, timeline, props and storyboard/animatic foundations are implemented.
- Visual Style Engine, unified project-wide library navigation, richer Storyboard/production asset integration and full cinematography controls remain outstanding. The backend now has versioned semantic asset records and review/approval lifecycle; the first Character Model Sheets UI slice is implemented. The current storyboard workspace, reviewed image takes and silent approved-take Animatic v0.1 are implemented.
- Local ComfyUI-based storyboard image/video adapters are implemented as optional worker integrations; broader image/video/audio generation, subtitles, non-destructive editing and VFX/compositing remain outstanding.
- Human Value, Creative Identity, Originality, YouTube compliance and Creator Growth intelligence modules.
- Full review artifacts/comments, authenticated approvals, export/publishing and analytics. Backup creation/listing/verification, offline restore utilities and data-directory migration are implemented; hands-on restore acceptance on the target PC remains pending.
- Full authentication/authorization, broader audit policy, rate limiting and hard worker process isolation remain outstanding. Windows DPAPI credential-key protection is implemented in the packaged build.

## Next implementation sequence

1. Expand Research Vault with OCR/transcription behind explicit local processing controls, stronger OS-level parser sandboxing, automated source scoring and semantic search. Do not add background URL fetching until an SSRF-safe fetch subsystem exists.
2. Add end-to-end integration tests across project context, assets, Research Vault, Story/Character/World, Timeline, production and Agent workflows.
3. Extend the Character Model Sheets UI with previews and side-by-side version comparison; expose unified project-wide Creative Asset Library filters in Assets; connect Storyboard takes and production outputs. Then add the Visual Style Engine, followed by universe/series/season/episode hierarchy and cross-story canon/continuity.
4. Implement hard worker execution isolation and multi-worker-safe claims before expanding creative handlers; then extend Agent Runtime/Tool Broker with explicit permission checks, approval enforcement, budget reconciliation and sandboxing.
5. Expand production media tools, QA/compliance, export/publishing and companion clients.
6. In parallel, perform the target-PC acceptance of the Windows installer, DPAPI persistence, backup/restore and data relocation. These physical-device checks are recorded as local acceptance tasks and do not block runner-testable product work.

## Status vocabulary

- **Designed:** requirements and contracts are specified.
- **Implemented:** application code exists.
- **Tested:** tests were executed and results recorded.
- **Verified:** behavior was checked against acceptance criteria.
- **Released:** a versioned build or release artifact exists.

Never infer one status from another.


## Agent Runtime recovery checkpoint

- Repeated start of an already-running budget reservation now returns the existing reservation, allowing a caller to recover with the same idempotency key after interruption.
- Settlement replay is accepted only for an exact match of the previously recorded final status and actual cost. Conflicting updates are rejected and do not mutate the ledger.
- Added regression tests for repeated start, repeated settlement, conflicting settlement, and avoiding duplicate start audit events.
- This does not add lease expiry, hard process termination, or automatic reconciliation for abandoned reservations.

- Duplicate Runtime callers that encounter an active Gateway idempotency lease now leave the reservation running for safe retry instead of prematurely settling it as failed; a regression test covers this case.


## Research Vault search v0.2

- Added read-only `GET /api/v1/research/search` for source metadata, exact evidence excerpts/locators, and project claim statements/rationale.
- Supports optional project scope, case-insensitive matching, escaped SQL LIKE wildcards, bounded query length and independent bounded result sets/counts.
- Added regression tests for cross-entity matches, project isolation, wildcard escaping and query validation.
- Added a Research Vault search interface with grouped result cards; search does not modify provenance or trigger network/AI activity.


## Research Vault local document extraction v0.3

- Added explicit `POST /api/v1/research/sources/{source_id}/extract` for attached PDF and DOCX assets.
- Parser executes in a short-lived subprocess with a 30-second timeout; file size, PDF page count, DOCX archive expansion, chunk count and total extracted text are bounded.
- Extracted text is preserved as evidence excerpts with PDF page or DOCX paragraph-range locators and extraction metadata; evidence hash deduplication makes repeat extraction safe.
- UI exposes an Extract text action only for document sources with an attached asset.
- No OCR, scanned-PDF recognition, embedded media extraction, AI extraction or remote URL fetching.
- Parser timeout is not a full OS sandbox; memory/CPU quotas and hardened process isolation remain required before processing untrusted files at scale.


## Story Engine foundation v0.1

- Added migration 0013 with project-linked story dossiers, ordered scenes and immutable version snapshots.
- Story creation stores the initial full dossier/scene snapshot. Metadata changes and scene create/update/delete each increment the story version and append a full snapshot; revision history is read-only through the API.
- Story and scene updates require expected versions and return HTTP 409 on stale edits. Scene updates also have their own optimistic version counter.
- Added endpoints: POST/GET /api/v1/stories, GET/PATCH /api/v1/stories/{id}, POST /api/v1/stories/{id}/scenes, PATCH/DELETE /api/v1/stories/{id}/scenes/{scene_id}.
- Added a Story Engine workspace for project-scoped story creation, ordered scene outline management, lifecycle status and revision history.
- Scene script editor, scene reordering, sluglines, dramatic purpose, setting and beat lists are now implemented. Character/world links, dedicated dialogue/character cue structures, beat templates, branching drafts, AI writing and series/season/episode hierarchy remain future increments.
- No previously passed test suite was rerun during this implementation. CI may run automatically after the commit; no result is claimed here.


## Story Engine scene editing v0.2

- Added full scene editing for slugline, location, time of day, summary, dramatic purpose, ordered beat list and screenplay body.
- Added scene reordering endpoint with strict permutation validation: the request must include every scene exactly once, and it uses story-level optimistic version checks.
- Scene edits and reorder operations create a new immutable full-story revision. Each edited scene also increments its own version.
- Workspace exposes edit, save, discard, move up/down and remove actions.
- No prior successful test suites were rerun. New commits may trigger normal automatic CI; results are only reported when observed.


## Character Bible and World Bible v0.1
- Story-scoped character profiles include role, age, structured appearance/psychology, backstory, goals, conflict, character arc and voice notes.
- Character relationship records validate both endpoints against the same story and reject self-links and duplicates.
- World locations contain structured geography and culture fields; categorized world rules are stored separately.
- Scenes can reference characters with presence type and world locations. Cross-story links are rejected.
- Character and location edits use optimistic version checks. Every Bible mutation stores an append-only full snapshot; history metadata is read-only.
- API routes: GET /api/v1/stories/{story_id}/bible; POST/PATCH character and location routes; relationship/rule creation; scene character/location links.
- Automated continuity inference, prop tracking, model sheets and a dedicated visual editor remain future increments. Prior passing test suites were not rerun.


## Character & World Bible UI v0.2
- Connected the Characters & Worlds workspace to the Story Engine and Character/World Bible APIs.
- Added character and location creation, optimistic-version edits, world-rule creation, directed character relationships and scene-level character/location linking.
- Added read views for canonical profiles, relationships, scene connections and immutable Bible revision history.
- The UI is a structured editor; appearance, psychology, geography and culture remain JSON-backed structured fields pending dedicated visual model-sheet editors.
- Continuity detection and prop/object state tracking remain the next implementation increment.
- No previously passing test suite was rerun for this UI increment.


## Continuity Engine backend v0.1
- Added scene-scoped continuity facts for characters, locations and props, including attribute/value, evidence note, transition explanation, optimistic version and soft deactivation.
- Deterministic analysis detects conflicting values for the same subject/attribute within one scene, unexplained state changes between ordered scenes, and character/location facts whose entities are not linked to that scene.
- Issues have stable fingerprints, severity, occurrence counts, first/last seen timestamps and human review states (accepted, dismissed, resolved).
- Analysis never edits story text or silently changes canonical facts. Transition notes explicitly distinguish intentional changes from possible continuity gaps.
- API: GET/POST/PATCH /api/v1/stories/{story_id}/continuity/facts; POST /analyze; GET /issues; PATCH /issues/{issue_id}.
- Scope limitation: scene position is used as narrative order, not an inferred in-world timestamp. Automatic screenplay NLP, object/prop identity resolution, cross-episode timeline reasoning and visual frame comparison are future increments.
- Previously passed test suites were not rerun. No manual test result is claimed for this increment.


## Continuity Ledger UI v0.2
- Added UI for recording character, location and prop state assertions against individual scenes.
- Added transition explanations and evidence/production notes; fact records can be versioned and soft-deactivated through the API.
- Added one-click deterministic analysis and a review queue to confirm, dismiss as false positive, or mark findings resolved.
- The interface distinguishes high/medium/low severity and displays the source scenes and fact history.


## Local Windows launch increment — 2026-11-19

- Added a production-style local serving path: when frontend/dist/index.html exists, FastAPI serves the compiled React application from the same process after registering API and health routes.
- Added scripts/start-studio-windows.bat. It checks the local virtual environment and frontend build, applies pending Alembic migrations, refuses to start when port 8000 is already occupied, starts Uvicorn bound to 127.0.0.1, waits for the expected health response and opens the browser.
- Updated the Windows guide and README to describe the one-command local browser launch workflow and distinguish it from development mode.
- This increment has been committed to implementation/bootstrap-001 as 459ffff41b09e905c2fa5f7fafe613a5b638957f.
- Verification for this increment: repository files and branch head were inspected after commit. No tests or builds were rerun. The launcher has not yet been executed on a Windows machine.
- This is not yet a native desktop installer. Tauri packaging, a bundled Python runtime/backend, Windows code signing, DPAPI-backed credential protection, update delivery, backup/restore and hands-on Windows acceptance remain outstanding.


## Timeline & Event Continuity v0.1 — 2026-11-19

- Added story-scoped in-world timeline events that can optionally reference a screenplay scene.
- Added explicit directed before/after ordering constraints, duplicate-edge idempotency, same-story ownership validation and cycle rejection.
- Added deterministic topological analysis. Events without a declared path remain unordered; screenplay scene position is never treated as in-world chronology.
- API routes: GET/POST /api/v1/stories/{sid}/timeline/events, PATCH /events/{event_id}, GET/POST /relations and POST /analyze.
- Migration 0016_timeline_events follows 0015_continuity_engine.
- Backend API implementation is committed but not yet covered by a verified CI result or a Windows runtime check. Timeline UI and dedicated prop registry remain outstanding.


### Timeline workspace UI — 2026-11-19

- Added a dedicated Timeline navigation item and workspace.
- The UI selects project/story, creates in-world events, optionally links events to screenplay scenes, records in-world time markers, sets explicit earlier/later constraints and displays the partial-order analysis.
- The UI does not infer event chronology from screenplay scene order. Unrelated events remain unordered.
- This UI increment is committed after the timeline backend increment; frontend build and browser interaction have not yet been verified for this commit.


## Story Prop Registry v0.1 — 2026-11-19

- Added stable story-scoped prop records with canonical name, category, description, origin, initial state, optional current character holder, lifecycle status and optimistic versioning.
- Added list/create/update API routes under /api/v1/stories/{sid}/props with story ownership checks and case-insensitive duplicate-name protection.
- Continuity facts now accept a registered prop ID and resolve its canonical name instead of treating every prop as a free-text identity.
- Migration 0017_story_prop_registry follows 0016_timeline_events.
- Backend registry and continuity integration are implemented; the Character & World UI still needs the prop creation/editor and registered-prop selector.


### Prop registry UI — 2026-11-19

- Character & Worlds now loads the story-scoped prop registry, creates canonical props, edits metadata/status/current holder and selects registered props when recording continuity facts.
- Free-text prop identity is no longer used by the UI continuity form; facts reference stable prop IDs.
- UI code is committed; latest frontend CI/browser verification is pending.


### Timeline partial-order presentation — 2026-11-19

- Timeline analysis now returns topological layers, not only a flattened topological ordering. Events in the same layer have no implied order relative to each other.
- This preserves non-linear story structure and avoids displaying unrelated events as if one necessarily happened first.


## Self-contained Windows installer milestone — 2026-11-19

- Added a Windows x64 packaging pipeline using PyInstaller and Inno Setup. The pipeline builds the React frontend, embeds the FastAPI application and Alembic migrations, and publishes an installer as a GitHub Actions artifact.
- Added a Windows launcher that applies Alembic migrations, binds the service exclusively to 127.0.0.1, opens the local UI and exposes Open/Exit actions in the system tray.
- User data is stored outside Program Files under %LOCALAPPDATA%\\Masoud AI Studio. The credential-encryption key is protected at rest using Windows DPAPI for the current Windows user.
- Added a runtime-only dependency manifest so the installer does not bundle pytest and development-only HTTP test dependencies.
- Backend test workflow now uses relevant path filters, avoiding automatic reruns for packaging-only or documentation-only changes. Existing passed tests are not manually rerun.
- The installer has not yet been built or run on a Windows machine. The Windows Actions workflow must complete successfully before an installer artifact exists. The package is not code-signed; Tauri-native windowing, automatic updates, backup/restore, creative Agent Runtime/tool sandbox and complete production handlers remain future work.


### Packaged document extraction helper — 2026-11-19

- The packaged Windows application now invokes a dedicated one-file `MasoudDocumentParser.exe` helper for PDF/DOCX extraction, preserving the existing bounded subprocess boundary when the main application is frozen.
- The Windows installer workflow builds the helper separately and includes a DOCX extraction smoke check before packaging the installer.
- The parser subprocess receives only a small environment allowlist and is launched without opening a console window.


## Windows installer verification detail

- Built installer: `Masoud-AI-Studio-Setup-0.3.0-x64.exe` inside the `Masoud-AI-Studio-Windows-x64` Actions artifact.
- Source commit: `1f7680f86cec7a8d34bad06dc5ac28f5ece7e6b8`.
- Artifact ZIP SHA-256: `c5e5b99033c2c3074d5fe261a0b37c8839c77a07423543599446db7ab6d532c1`.
- Installer EXE SHA-256: `6cb4f1ab87d9334ec93da47d7941e6f5d00927d607ecdb591d7ff35a2c4290e3`.
- This is an unsigned preview installer. The successful runner smoke test does not prove installation acceptance on the user's own Windows device.


## Packaged loopback request hardening — 2026-11-19

- Packaged desktop mode validates the incoming Host hostname and port against the configured loopback listener, rejecting arbitrary Host values used in DNS-rebinding attempts.
- Requests carrying an Origin header must originate from the same loopback origin and port; browser cross-origin requests are rejected. Origin-less local CLI clients remain supported.
- This is a browser-origin/Host boundary, not user authentication. Local processes running as the same Windows user can still access the API; authentication and authorization remain outstanding.
- Added focused regression tests for same-origin acceptance, DNS-rebinding Host rejection, cross-origin rejection and Origin-less CLI access. These new tests are part of the normal CI run; previously passing test suites were not manually rerun.


## Local Settings center v0.1 — 2026-11-19

- Added a read-only local system diagnostics endpoint at GET /api/v1/settings/system. It reports the resolved app-data, SQLite, asset-storage and backup paths; database/journal size; asset byte/file totals; backup count; disk capacity; upload limit; packaged desktop-mode flag; and only the presence (never contents) of the Windows DPAPI key file.
- Added a Settings center combining Backup & Restore with operational storage, disk-capacity, path and security panels. Path changes are intentionally not exposed as a UI toggle because moving a live SQLite database/content-addressed store requires a controlled migration and restart.
- Added focused regression coverage and a dedicated CI workflow that runs only the new diagnostics test. Previously passed suites are not manually rerun.
- The diagnostics endpoint is local operational visibility, not authentication. Packaged desktop mode remains loopback-bound; same-user local processes can still reach the API.


## Backup retention preferences v0.1 — 2026-11-19

- Added a locally persisted settings file (atomic write + fsync) for backup retention policy. Supported retention limits: 3, 5, 10, 20, 30, 50 or 100 archives; server validates 3–100.
- Backup creation verifies the newly written archive (manifest SHA-256 and SQLite integrity) before pruning older archives. At least three are retained. Existing archives are untouched when backup creation or verification fails.
- Settings UI exposes retention choice and explicit save action. Data-path changes remain disabled until a separate offline migration flow is implemented.


## Runtime diagnostics v0.1 — 2026-11-19

- Added a read-only runtime endpoint reporting backend version, live database connectivity, worker enabled/running state, worker ID and registered task handlers.
- Worker status is derived from the actual lifespan task rather than only the environment flag. The UI explains that only registered handlers can be claimed and the built-in healthcheck is not a creative production handler.
- No start/stop controls are exposed: the packaged launcher currently owns process lifecycle and the worker is disabled by default.


## Desktop data safety utilities

- A read-only integrity audit is available for SQLite and content-addressed asset storage.
- An offline Windows data migration utility copies the complete data directory to a new destination, verifies SQLite and registered asset hashes, compares source/copy file digests, and atomically switches the active data-directory setting.
- The source directory is never deleted by migration. The DPAPI credential key remains in the original per-user application profile, while database, storage, backups and studio preferences move together.
- The launcher and offline restore utility both honor the configured data directory. The system diagnostics endpoint reports the fixed DPAPI key location separately from the relocated data directory.
- Migration is offline-only and currently requires the app to be stopped and the destination path not to exist. Do not remove the source copy until the new location is confirmed and backed up.


## Screenplay export v0.1 — 2026-11-19

- Added a read-only Fountain screenplay export for each story dossier. It preserves scene order, explicit sluglines, script body text and editorial metadata comments (scene title, summary, dramatic purpose and beats).
- Export is generated from the current saved story state; it does not mutate the story or create a revision. The Story Engine exposes a direct download link for the .fountain file.
- Export uses a deterministic UTF-8 text renderer and a story-scoped attachment filename. Focused regression coverage is isolated from previously passing suites.


## Execution Orchestration v0.1 — 2026-11-21

- Added persisted workspace execution preferences: Auto / Local / Cloud, local estimated-time threshold (default 8 seconds) and payload-size threshold (default 2 MiB). Preferences remain in the existing atomic local settings file.
- Added deterministic task routing. Auto selects local for light work and cloud for known render/batch tasks, estimates above threshold or oversized payloads. Heavy work is not silently pushed onto the local device when no cloud executor is configured; the API returns a clear setup error. Explicit Local remains an intentional override.
- Extended the existing SQLAlchemy task queue without introducing a new broker or database migration. Execution mode, remote job ID, stage, progress and cost metadata are persisted inside a reserved task metadata object and hidden from the task's user payload.
- Added a generic HTTPS cloud executor adapter using HTTPX: idempotent submission, bounded async polling, timeouts, no redirects, response-size limits, sanitized errors, retry-safe job IDs and optional estimate/actual cost reporting.
- Worker claims local and cloud tasks separately. Cloud work runs in a worker thread while the task lease heartbeat continues; the desktop launcher enables the worker only when cloud endpoint and token are configured.
- Added task event history endpoint and an Execution Center that polls saved jobs while visible. Closing the UI does not erase queued jobs or remote IDs; a restarted client reloads them from the local database.
- Added focused regression tests and a dedicated workflow for execution routing and durable cloud-job metadata. Previously passing suites were not manually rerun.
- Android companion integration is documented against AndroidX WorkManager. This repository does not yet contain a native Android application module, so the API and integration contract are platform-neutral but the Android client implementation remains a later client-side phase.
- Cloud dispatch requires an administrator-provisioned HTTPS executor implementing the documented POST /v1/jobs and GET /v1/jobs/{job_id} contract. No cloud account, GPU capacity, provider URL or paid service is provisioned by this commit.


## Execution task API route correction — 2026-11-21

- Corrected the POST /api/v1/tasks route binding: the route decorator now applies to the task-creation handler rather than the cloud-readiness helper.
- The cloud-readiness helper remains an internal configuration check used by execution routing and is not exposed as a task-creation endpoint.
- Added a focused route-registration regression test and a dedicated workflow that runs only this new test; previously passing execution and backend suites are not rerun manually.


## Execution result retrieval — 2026-11-21

- Added `GET /api/v1/tasks/{task_id}/result` for completed tasks. It returns the saved structured result as a downloadable JSON attachment.
- Incomplete tasks return a stable `task_result_not_ready` conflict rather than an empty or partial download.
- Responses set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`; the endpoint reuses the existing task read path and introduces no new persistence schema.
- Execution Center now exposes a download action only after a task reaches `succeeded`.


## Execution artifact management v0.1 — 2026-11-21

- Added a task-to-asset association using the existing content-addressed asset store; binary media stays in storage while task/artifact metadata remains in SQLite.
- Task artifacts can only be attached to a succeeded task that belongs to a project. Uploads reuse the project's asset-ingestion limits, SHA-256 deduplication and safe filename normalization; arbitrary cloud result URLs are never fetched.
- Added task-scoped artifact listing and download endpoints. Every read verifies the artifact is associated with the requested task; storage paths are resolved under the configured root, symlink targets are rejected, and stored size is checked.
- Inline preview is limited to a fixed image/audio/video MIME allowlist. Other formats are served as attachments. Responses use no-store and nosniff headers.
- Detaching a task association does not delete the underlying project asset or blob. Automated orphan cleanup is intentionally not enabled.
- This increment does not add user authentication; it follows the existing loopback/local API trust boundary. A native Android client and remote worker direct-upload credential flow remain future work.
- Added a task-level artifact panel to Execution Center for attaching, listing, previewing and downloading completed-job files; preview/download links remain task-scoped.
- Added focused task-artifact API regression coverage and a dedicated workflow; no previously passing suite is manually rerun.


## AI-assisted Story Outline vertical slice — 2026-11-21

- Added `POST /api/v1/stories/{story_id}/outline-tasks`, an idempotent task-creation route scoped to an active story and its project.
- The local Worker now registers `story.generate_outline`. It calls the configured AI Gateway using the selected model, and the existing provider URL, credential encryption, request idempotency and response-size controls remain in force.
- The Story Engine UI can submit an outline request with a model identifier and creative direction. The task appears in Execution Center and its result is available through the existing result-download endpoint.
- Generation is review-first: the worker returns a structured proposal payload and never writes generated text into canonical story or scene records. Human review and explicit editing remain required.
- Added focused worker-handler regression tests and a dedicated GitHub Actions workflow. Previously passing suites are not manually rerun.
- Local execution requires the Worker to be enabled and at least one compatible AI provider/model to be configured in AI Gateway. The user's Windows installation has not been executed or verified from this hosted environment.


## Story outline validation and human approval — 2026-11-21

- AI outline output is now parsed and validated against bounded Pydantic schemas before task success; fenced JSON is normalized and malformed/incomplete output fails safely.
- Story Engine polls the queued task, presents a structured proposal, and requires an explicit human approval action.
- Applying a proposal checks task status/type, story and project scope, review-only metadata, proposal schema and expected story version.
- Approved scenes are appended, not substituted for existing work. Story logline/synopsis are updated and a new immutable revision is saved.
- Application is one-time: a conditional task-result update claims the proposal, and the applied marker plus story revision are committed in the same database transaction, preventing duplicate scene insertion on repeated requests. The proposal is also bound to the exact story version used when generation started; stale proposals are rejected.
- A 500-scene cap prevents oversized generated outlines from overwhelming a project.


## Storyboard and first media-engine adapter (2026-11-22)

- Storyboard shot editing/reordering and review-first AI prompt generation are implemented on the development branch.
- Added a local ComfyUI image-generation adapter using the existing worker/task lifecycle, versioned server-owned workflow pack, project Asset storage, and generated StoryboardTake records.
- Added a project-scoped asset preview endpoint and image previews for Storyboard takes.
- The ComfyUI adapter is optional and disabled until the local worker and ComfyUI/checkpoint settings are configured. No remote URL or arbitrary workflow JSON is accepted from the client.
- Targeted tests cover workflow mapping, output locator safety, task creation, prompt/version requirements, and project-scoped generated asset access. CI evidence is pending for the current branch head.
- This is the first real image-engine integration, not completion of video/audio generation, Animatic rendering, editing, QA, publishing, or desktop/Android clients.


## Storyboard Animatic v0.1 — implementation checkpoint

- Added a local FFmpeg renderer registered through the existing Worker Supervisor and central Task Manager; no separate queue, database, storage service or production orchestrator was introduced.
- Animatic creation is story-scoped and requires one current, approved image take for every storyboard shot. Scene order and shot position determine the sequence. Missing approvals, stale shot versions, changed take approvals, invalid image MIME types and cross-project asset references are rejected.
- The renderer supports approved still-image and generated video takes, 1280×720 and 1920×1080 at 24/25/30 fps, bounded to 120 shots, 30 minutes and 100 MB. It scales/pads picture sources consistently, preserves shot durations, supports an allowlist of dissolve/fade/wipe/slide transitions and emits a silent H.264 MP4.
- FFmpeg is invoked with an explicit argument vector and no shell, a bounded timeout, generated temporary inputs/filter script, output-size cap and sanitized public errors. The FFmpeg executable is resolved from PATH or MASOUD_STUDIO_FFMPEG_PATH.
- A companion OpenTimelineIO-compatible .otio document records picture clips, source asset URIs, source hashes, shot/take/scene provenance, timing, transitions and render metadata. Both MP4 and OTIO are saved as project assets and attached to the completed task in the same task-completion transaction.
- Storyboard UI now queues and refreshes animatic tasks, previews/downloads the MP4 and downloads the OTIO interchange file.
- This is **Implemented**, not yet **Tested** or **Verified**. Automated tests and full render validation are intentionally deferred to the user's requested test phase. Audio tracks, narration, SFX/music, captions, proxy workflows, interactive timeline editing, transition editor and video-generation adapters remain future increments.


## Storyboard image-to-video adapter v0.1 — implementation checkpoint

- Added a versioned, server-side ComfyUI Wan 2.1 image-to-video workflow pack and adapter. It uploads the approved start image through ComfyUI's local upload API, submits the API-format workflow, polls the existing ComfyUI task, retrieves only validated output video locators and accepts MP4/WebM outputs.
- Video generation is available per shot when a current approved image take and reviewed shot prompt exist. The output is stored as a new unapproved video take; the original image remains unchanged and the human review lifecycle is reused.
- The adapter reuses ComfyUI URL validation, pinned loopback DNS, disabled proxy/redirect behavior, the central Task Manager, Worker Supervisor and content-addressed project Asset store. Model filenames are server-configured; the browser cannot submit a workflow graph or arbitrary provider URL.
- The animatic renderer now accepts approved still-image or video takes in the same picture track and preserves the storyboard's scene/shot order, duration and supported transitions.
- The bundled Wan 2.1 workflow uses 832×480 and bounded 33/49/73-frame outputs at 16/24 fps. Model availability, VRAM and ComfyUI version/custom-node compatibility must be verified on the user's machine.
- This implementation is **Implemented**, not yet **Tested** or **Verified**. Automated tests and real ComfyUI generation/render validation remain deferred to the user's requested test phase.


## Open-source adoption and production references

- Added `docs/OPEN_SOURCE_CATALOG.md` as the maintained reference catalog for production-studio projects, media engines and interchange standards.
- The catalog separates product/design references from code/dependency adoption, records license caveats, and defines a repeatable security, compatibility and provenance gate.
- Priority patterns: workflow manifests and model requirements (OpenField/ComfyUI), take review and approval (StoryBored/Spool), OTIO interchange (OpenTimelineIO), strict preview/apply agent editing (OpenKatana/Drama Studio), deterministic media QA, and local transcription.
- No third-party application shell, queue, database, storage layer, model weights or GPL source code has been imported by this documentation increment.
- Automated verification is deferred to the dedicated test stage; this increment does not claim new test results.
