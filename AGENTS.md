# AGENTS.md

Guidance for AI coding agents and AI-assisted contributors working in this
repository.

## Project Priorities

Odysseus is moving quickly. Prefer small, focused changes that reduce
maintainer load and make the project easier to run, test, or understand.

High-value contributions include:

- Fresh install and first-run fixes.
- Docker, Windows, macOS, and Linux setup improvements.
- Clearer error messages and degraded-state reporting.
- Documentation for common self-hosting and provider setup traps.
- Small regression tests for bugs you fix.
- Narrow refactors that directly support the change you are making.

## Before Changing Code

- Read the nearby code and current docs before proposing a pattern.
- Search open issues and pull requests for overlap.
- Keep the PR scoped to one problem unless the fixes are tightly coupled.
- If the change is broad, risky, or touches core behavior, open an issue or
  ask for maintainer direction first.

## Areas That Need Extra Care

Avoid large changes here without prior discussion:

- `app.py`
- authentication, authorization, and user ownership
- shell, Python, file, email, calendar, and webhook tools
- agent loop, tool execution, and MCP wiring
- database migrations or changes to persisted user data
- large UI rewrites across unrelated screens
- new integrations that add major dependencies or external services

These areas can affect local files, credentials, user data, or server-side
execution. Treat them as security-sensitive even when the change looks small.

## Testing Expectations

For code changes, state exactly what you verified:

- operating system and version, if relevant
- Docker or manual install
- Python and Node versions, if relevant
- commands run
- feature area tested
- anything intentionally not tested

Do not claim full platform support from a narrow smoke test. For example,
"manual Windows startup and login verified" is better than "Windows supported."

For docs-only changes, say that no runtime tests were needed and briefly explain
how the docs were checked.

## Pull Request Style

- Keep titles specific and plain.
- Put the problem, fix, and verification in the PR body.
- Link related issues when there is a direct relationship.
- Call out compatibility limits or fallback behavior honestly.
- Do not bundle unrelated cleanup with a bug fix.

Good PRs are easy to review, easy to revert, and clear about what they do not
try to solve.

