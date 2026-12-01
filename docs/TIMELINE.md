# Story Timeline & Event Continuity

## Purpose

The timeline records in-world events independently from screenplay scene order. Ordering constraints form a directed partial-order graph: unrelated events remain unordered, and the analysis endpoint returns topological layers rather than inventing a total chronology.

## API

All routes are scoped to `/api/v1/stories/{story_id}/timeline`:

- `GET /events` — list timeline events.
- `POST /events` — create an event, optionally linked to a scene in the same story.
- `PATCH /events/{event_id}` — edit or deactivate an event with `expected_version`.
- `GET /relations` — list explicit before/after constraints.
- `POST /relations` — add a before/after constraint; self-edges and cycles are rejected.
- `POST /analyze` — return a topological ordering grouped into unordered layers, or report cyclic events.

## Integrity and concurrency

- Required event titles and event types are trimmed and whitespace-only values are rejected.
- Scene links and both ends of every relation must belong to the selected story.
- Relations involving inactive events are excluded from active chronology analysis; new relations cannot target inactive events.
- Event edits use an atomic SQL version predicate. A stale or concurrent write receives HTTP 409 rather than overwriting a newer edit.
- Chronology is deliberately a partial order. A topological layer contains events for which no relative order is implied by the stored constraints.

## Verification

Backend tests cover cycle diagnostics, large timelines, and required-text normalization. The backend CI suite also applies all Alembic migrations to head. Actual concurrent multi-process load and the rendered desktop workflow remain acceptance checks for the local Windows environment.
