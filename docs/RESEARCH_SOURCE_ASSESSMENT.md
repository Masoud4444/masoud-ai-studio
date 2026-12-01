# Research Vault — Source Quality Assessment

Status: Implemented as a human-reviewed v0.1 slice  
Date: 2026-12-01

## Why this exists

A source's usefulness depends on the question being asked. A single automated credibility score would hide important context and could imply a level of certainty the Studio cannot establish. The first assessment slice therefore records explicit, reviewable dimensions without calculating a universal score.

## Assessment dimensions

- **Source tier:** primary, secondary, tertiary or unknown.
- **Author identity:** verified, named but unverified, anonymous, not applicable or unknown.
- **Methodology:** transparent, partial, not reported, not applicable or unknown.
- **Independence:** independent, affiliated/sponsored or unknown.
- **Recency:** current for the topic, historical/dated or unknown.
- **Known limitations:** bounded human-authored notes.
- **Reviewer note:** why the assessment was chosen and what remains to verify.

Unknown is a valid value. The form does not infer a value from a URL, publisher name or source type. Assessments are not proof that a claim is true; claims still require linked evidence and human review.

## Persistence and API

- Stored in `research_sources.assessment_json` with `assessment_version`.
- Alembic revision `0022_research_source_assessment` adds the columns conditionally to support both fresh bootstrap databases and previously stamped databases.
- `PATCH /api/v1/research/sources/{source_id}/assessment` requires `expected_version`.
- Stale writes return HTTP 409 and do not overwrite the current assessment. The version predicate is enforced atomically in the SQL `UPDATE`, so concurrent writers cannot both commit from the same expected version.
- Each successful update appends a `source_assessment_updated` ResearchEvent. The event records the assessment version and selected high-level dimensions, not the free-form reviewer note.
- No external URL fetch, AI Gateway call, new dependency or third-party source code is involved.

## Verification

Unit and HTTP integration tests cover defaults, version increments, audit events, stale-write rejection and round-trip persistence. CI migration and Windows package smoke tests verify the additive schema path.
