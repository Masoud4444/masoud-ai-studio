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

## Persistence and API

- Stored in the dedicated `projects.context_json` column. Alembic revision `0021_project_context` adds it conditionally: the `0001` adoption baseline creates core tables from current metadata on fresh databases, while previously stamped databases need the additive column operation.
- Read and written through the existing project endpoints; no parallel project or context service is introduced.
- Updates use the existing project `expected_version` contract. Stale writes return HTTP 409.
- Unknown context fields and oversized lists/strings are rejected by Pydantic validation.
- Existing projects receive an empty context object from the migration default; no existing project data is rewritten.

## Privacy and boundaries

- Context is stored in the local Studio database.
- Saving context does not invoke the AI Gateway, fetch URLs, or transmit project information to a provider.
- A later AI action must explicitly select the context it needs and pass it through its own reviewable prompt/provenance path.
- Authentication/authorization is still not implemented; keep the service bound to loopback as documented in the main security guidance.

## Verification

The focused project test suite covers create/read/update round-trips, optimistic conflicts, schema rejection, non-blank project names, case-insensitive search, literal SQL LIKE wildcard handling, pagination and archive visibility. CI results are recorded in the project status after the relevant workflow completes.
