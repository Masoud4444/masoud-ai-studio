# Creative Asset Lifecycle

Status: **Backend v0.4 and project library UI v0.3 implemented; broader production integration and recovery proof pending**
Date: 2026-12-01

## Purpose

Every durable creative output in a Studio project must be saved, discoverable, connected to the entity it describes, versioned where it evolves, and included in backup/restore. Uploading a binary file is not enough: the Studio must preserve what the file represents, which project/story/entity it belongs to, whether it is a draft or approved reference, and which later version supersedes it.

This design extends the existing local content-addressed Asset store. It must not create a second binary store or a parallel project system.

## Existing foundations to reuse

- `Asset` and `ProjectAsset`: immutable SHA-256-addressed binary storage and project ownership.
- `Story`, `StoryScene`, `Character`, `Location`, story props and their version/revision records: canonical creative entities.
- `StoryboardShot` and `StoryboardTake`: scene-linked shot plans, prompt snapshots, review states and asset references.
- `TaskArtifact`, Task Manager and production runs: generated deliverables and execution provenance.
- Existing backup/restore: SQLite plus content-addressed blobs.

Do not copy binary files into character folders, storyboard folders, or per-feature stores. Those are logical views over shared stored assets.

## Required asset families

The library must support extensible typed categories, including:

### Character visual packages
- Master / character reference sheet
- Face and detailed character sheet
- Turnaround
- Expression sheet
- Pose sheet
- Wardrobe / costume sheet
- Color and material sheet
- Animation / movement guide
- Consistency guide
- Production guide and rig/reference attachments

Each character package belongs to one canonical Character record and one Story. It must support multiple versions and multiple files per sheet where appropriate. An approved sheet remains retrievable after a newer draft is created.

### Other creative records
- World and location design sheets, maps, architecture and environment concepts
- Props and object reference sheets
- Story and scene reference boards
- Storyboard frames, shot takes, animatics and video outputs
- Moodboards, visual research, lighting, palette and cinematography references
- Audio, dialogue, voice references, music and sound effects
- Scripts, outlines, production documents, prompts, exports and final deliverables

The category registry must be extensible; adding a new creative asset type must not require a new binary storage implementation.

## Semantic ownership and relationships

A creative asset record must be scoped to a Project and may be linked to the appropriate canonical owner:
- Story
- Character
- World location
- Prop
- Scene
- Storyboard shot
- Production run or task

The backend must validate that every linked entity belongs to the same project/story scope. Cross-project or cross-story references must be rejected. Project-level references may have no narrower owner.

One stored binary may have multiple logical references where that is intentional. Detaching one reference must never delete the blob while another project, take, task, research record or creative-asset reference still uses it.

## Version, review and approval lifecycle

A logical asset family (for example, a character's Expression Sheet) must support:
- Draft / generated / in-review / approved / rejected / superseded / archived states.
- Monotonic revision numbers within the owner + category family.
- Immutable source file identity via Asset SHA-256.
- Prompt, model/provider, seed, workflow, generation task and source/reference provenance where available.
- Human review note, reviewer decision and timestamps.
- Explicit supersession links; new drafts must not silently replace an approved reference.
- Optimistic concurrency for edits and review transitions.
- A clear current-approved pointer or equivalent constraint that prevents two competing current approvals for the same logical slot.

A binary replacement creates a new immutable Asset record or reuses an identical hash; it never mutates an existing blob in place. Revisions and decisions remain queryable.

## UI expectations

The user should be able to:
- Open a Project Library and filter by category, story, character, location, scene, shot, task and status.
- Open a Character and see its complete visual package grouped by sheet type, with latest draft and current approved version clearly distinguished.
- Open a Scene or Shot and see all references, storyboard frames, takes and generated outputs connected to it.
- Compare versions, inspect provenance and approve/reject a candidate without losing prior work.
- Reuse an existing project asset as a reference instead of uploading duplicate binaries.
- Find all project deliverables from one place, even when they were created by different Studio workspaces.

The initial implementation may expose focused screens in Assets, Characters & Worlds and Storyboard; the data model must still be shared.

## Persistence, privacy and recovery

- Metadata and relationships live in SQLite; binaries remain in the existing content-addressed local storage.
- All creative records are project-scoped and remain private/local by default.
- Backup includes all linked blobs and their metadata. Restore verifies hashes and reports missing/corrupt files.
- No automatic garbage collection or destructive replacement is allowed until reference counting and a dry-run audit prove that a blob is unreferenced.
- Project files referenced by a creative record cannot be detached through the storage API; the API returns a conflict and preserves the project link.
- Project archive/restore must preserve all creative assets and their links.
- Export/import should preserve IDs or stable mappings, version history, provenance and approval state.

## Backend v0.4 delivered

- Alembic migration `0023_creative_asset_lifecycle` adds versioned semantic records and append-only review events.
- Existing project assets can be linked to project, story, character, location, prop, scene or storyboard shot owners after strict project/story ownership checks.
- Each owner + category family receives monotonic revisions; records retain immutable Asset SHA-256 identity, prompt snapshot, provenance, explicit supersession and human review notes.
- Review transitions use expected-version claims. Only one current approved record per owner/category is permitted by a partial unique index; a newer approval supersedes the previous approved revision.
- Project-scoped list, edit, review and history endpoints are available under `/api/v1/projects/{project_id}/creative-assets`.
- The original backend v0.1 slice passed the full backend suite: 230 passed, 1 warning on commit `4691f80` (run [46646844752](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46646844752)).
- The storage detach path now checks semantic creative references and refuses to detach a project file that is still used by a registered reference. Regression coverage verifies the link remains present after the rejected request.
- Backend tests and execution-artifact regression passed on commit `e446a6b` (run [46650196201](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46650196201), [46650196367](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46650196367)).
- Migration `0024_creative_asset_dependencies` adds a project-scoped directed dependency graph between semantic creative records. The API rejects cross-project links, duplicate edges, self-links and cycles.
- When an approved upstream reference is superseded, dependent draft/in-review/approved outputs are recursively marked `stale`, version-incremented and given review events. Stale records can be submitted for re-review.
- Storyboard take approval/supersession also propagates stale status to dependent creative records.
- Dependency-cycle and downstream-staleness regression tests passed in backend suite on `60167dc` (run [46653314543](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46653314543)).

## UI v0.3 delivered

- Characters & Worlds now lists project image assets for the selected project and lets the operator attach one to a canonical character under a typed sheet category.
- Initial categories include master, face, turnaround, expression, pose, wardrobe, color/material, animation, consistency and production guides.
- The UI lists each character's sheet revisions and supports submit/re-submit, approve and reject. Revisions remain in the backend history; approving a newer revision supersedes the prior approved one.
- The Assets workspace now shows a project-wide library view combining stored files and semantic creative-reference records.
- Operators can register uploaded files under typed categories (character sheets, story/world Bibles, storyboard frames/shots, audio, music, exports and more), attach them to project/story/character/location/prop/scene/shot owners, and retain title, description and prompt snapshot.
- The library shows revision, approval state, owner and review actions; it exposes revision history and the original stored binary. The existing Character & Worlds sheet workflow remains available.
- Generated storyboard image takes, generated storyboard video takes, and rendered animatic video/OTIO timeline outputs are automatically registered as semantic creative records; the binary remains in shared project storage.
- Manual storyboard takes are also registered. Selecting, approving or rejecting a take synchronizes its creative-reference review state and preserves review events; a previously approved take is marked superseded when another take is selected/approved.
- The UI build passed on commit `e74e5b8` (run [46650000223](https://github.com/Masoud4444/masoud-ai-studio/actions/runs/46650000223)).

## Remaining implementation sequence

1. Add thumbnails, preview and side-by-side version comparison to the Character Model Sheets workspace.
2. Improve library filters, previews, side-by-side revision comparison and canonical entity pickers (rather than manual owner-ID entry).
3. Connect remaining production outputs and task artifacts to shared library views without duplicating storage.
4. Add end-to-end tests for backup/restore, project switching and persistence across application restart.

## Acceptance criteria

- Every sheet and deliverable can be saved, listed and retrieved after restart.
- A Character's sheet package is grouped by canonical Character ID and sheet category, not merely filename.
- Drafts never overwrite approved references; version history and review decisions survive restart and backup/restore.
- A storyboard take remains connected to its Shot, Scene, Story and Project.
- Reusing a file does not duplicate the binary; detaching one logical link does not destroy shared data.
- Cross-project and cross-story attachment attempts fail safely.
- Concurrent stale edits/reviews cannot overwrite the accepted version.
- Tests prove that no creative record is silently lost by project archive, restore, backup or migration.
