# Repository Guidelines

## Project Structure & Module Organization
- Main UI: `index.html` contains the CAD sketch editor, inline CSS, and JavaScript drawing logic.
- Legacy prototypes: `archives/` stores older editor versions (`archive1.html`, `archive3.html`) for reference; avoid editing unless you are fixing a clear bug.
- Third‑party assets: `js/jquery.min.js` is the vendored jQuery dependency used by `index.html`.

## Build, Test, and Development Commands
- This is a static site. For local development, start a simple server from the repo root, e.g. `python -m http.server 8000` and open `http://localhost:8000/index.html`.
- There is no build step; changes to `.html` files take effect on refresh.
- Use a modern Chromium-based browser for consistent canvas behavior when testing.

## Coding Style & Naming Conventions
- Indent HTML, CSS, and JavaScript with 4 spaces; keep inline `<style>` and `<script>` blocks tidy.
- Use `camelCase` for JavaScript variables and functions (e.g. `cadCanvas`, `viewScale`), and kebab-case for CSS classes (e.g. `canvas-container`).
- Prefer small, focused helper functions near related logic; avoid introducing frameworks or build tooling without prior discussion.

## Testing Guidelines
- There is currently no automated test framework; rely on manual browser testing.
- When changing drawing logic, verify loading sample JSON, zoom/fit behavior, hover/selection, and the data tables in the right panel.
- If you add automated tests in the future, place them under a new `tests/` directory and document how to run them.

## Commit & Pull Request Guidelines
- Use clear, imperative commit messages, optionally with a Conventional Commits prefix, e.g. `feat: add zoom controls` or `fix: correct arc rendering`.
- Keep pull requests small and focused; include a short description, before/after notes, and screenshots or GIFs for any UI changes.
- Call out any breaking changes to JSON schema or rendering behavior in the PR description.

## Security & Configuration Tips
- Do not introduce `eval` or dynamic script injection; only parse and operate on JSON input.
- Keep external resource usage minimal; prefer local assets (like `js/jquery.min.js`) over new CDNs unless necessary.
