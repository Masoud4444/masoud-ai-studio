# Storyboard & Shot Planning

## Workflow

Storyboard shots are linked to an existing story scene and retain a verbatim evidence excerpt from that scene's screenplay body, summary, or beats. Optional source offsets must match the exact excerpt. Shots can reference project assets as takes; approval is explicit and an edit invalidates the previously approved take.

## Editing integrity

- Shot edits require `expected_version` and enforce it in the SQL UPDATE predicate. Stale or concurrent edits return HTTP 409.
- Shot titles are trimmed and whitespace-only titles are rejected. Take selection, approval and rejection are also bound to the shot's expected version, serializing review decisions and preventing stale reviewers from approving or rejecting an outdated take.
- Every shot retains its source excerpt and optional exact source offsets.
- Image/video generation is task-backed and requires a compatible configured ComfyUI workflow. Generated media remains a take for human review.
- Animatic export uses approved takes only; stale or unapproved takes are excluded.

## Verification and local acceptance

Backend tests cover evidence validation, source offsets, optimistic shot edits and stale-writer rejection. CI builds the application and installer. Actual ComfyUI model/node availability, GPU rendering, media quality, and the native Windows editing experience require local acceptance on the target machine.
