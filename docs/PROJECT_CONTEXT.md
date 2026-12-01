# Project Context

Status: Implemented as the first Project Context vertical slice  
Date: 2026-12-01

## Purpose

Project Context is the shared, project-level creative brief for the local Studio workspace. It complements (and does not replace) the short project description. Research, story, character/world, timeline and production workspaces can reference it as the project's stable intent and constraints.

## Fields

- Objective: intended project outcome.
- Target audience: intended audience or users.
- Format and genre: the project's medium and narrative/communication category.
- Primary language and tone: language and emotional/communication register.
- Visual direction: concise visual language and production direction.
- Constraints: up to 20 explicit rules, each up to 500 characters.
- Success criteria: up to 20 reviewable outcomes, each up to 500 characters.
- Reference notes: human-authored notes. URLs remain metadata; the application does not fetch them.

## Workspace integration

- A compact context summary with a direct edit path is shown in Production, Assets, Research Vault, Story Engine, Characters & Worlds and Timeline.
- Project selection is owned by the Studio shell and passed into each project-scoped workspace; saving the context refreshes the shared project record so these summaries stay in sync.
- Story outline and scene generation capture the current validated context when the user explicitly submits the AI request. The task snapshot is immutable and the generated content remains review-only until approval.

## Persistence and API

- Stored in the dedicated `projects.context_json` column. Alembic revision `0021_project_context` adds it conditionally: the `0001` adoption baseline creates core tables from current metadata on fresh databases, while previously stamped databases need the additive column operation.
- Read and written through the existing project endpoints; no parallel project or context service is introduced.
- Updates use the existing project `expected_version` contract. Stale writes return HTTP 409.
- Archive and restore accept an optional `expected_version`; the Studio UI always sends it. Stale lifecycle transitions return HTTP 409 with the current version. Repeating an already-applied transition is idempotent and does not increment the version. The optional body preserves compatibility with older local clients, but those clients do not receive stale-write protection for lifecycle transitions.
- Unknown context fields and oversized lists/strings are rejected by Pydantic validation.
- Existing projects receive an empty context object from the migration default; no existing project data is rewritten.

## Privacy and boundaries

- Context is stored in the local Studio database.
- Saving context does not invoke the AI Gateway, fetch URLs, or transmit project information to a provider.
- When the user explicitly requests Story Engine outline or scene generation, the task captures a bounded, immutable Project Context snapshot and passes it through the AI Gateway prompt. The resulting output remains a review-only proposal until the user approves it.
- Other AI actions must explicitly select the context they need and pass it through their own reviewable prompt/provenance path.
- Authentication/authorization is still not implemented; keep the service bound to loopback as documented in the main security guidance.

## Verification

The focused project test suite covers create/read/update round-trips, optimistic conflicts, schema rejection, non-blank project names, case-insensitive search, literal SQL LIKE wildcard handling, pagination and archive visibility. CI results are recorded in the project status after the relevant workflow completes.
