# Story Engine

## Scope

The Story Engine stores versioned story dossiers, ordered scenes, immutable revision snapshots, and review-first AI outline proposals. AI-generated outlines are proposals until a user explicitly applies them against the expected story version.

## Editing and concurrency

- Story and scene updates require an `expected_version`.
- Version checks are enforced in the SQL UPDATE predicate, not only by checking an ORM object before writing. A stale or concurrent editor receives HTTP 409 and cannot overwrite a newer edit.
- Scene changes increment the parent story version atomically, preserving a monotonic version for the story dossier and its revision history.
- Required story, scene, and act titles/text are trimmed; whitespace-only values are rejected at schema validation.
- Reordering requires the expected story version and an exact permutation of all scene IDs; the version claim is enforced atomically before positions are changed.
- AI outline and scene-generation application claim the story version with an atomic SQL compare-and-swap before appending scenes. The task's one-time applied marker and story revision are committed in the same transaction. Generated content remains review-only until explicitly applied.

## Limits and acceptance

The API enforces bounded act structures, scene counts, field lengths, and proposal sizes. Backend CI covers schema validation, story-generation proposal handling, version conflicts, and migration-to-head. Concurrent multi-process editing and the full desktop editing flow remain part of local Windows acceptance.
