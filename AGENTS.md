# Agent notes

Palimpsest is a static "git time machine": paste a GitHub repository and watch its history play back. Read [README.md](README.md) for the layout and [docs/PALIMPSEST.md](docs/PALIMPSEST.md) for the full brief (design, data rules, screens, tokens, decisions). This file only holds what you need to work in the repository without breaking things.

## Layout

- `core/`: the Rust library. Reads history (gix natively, its own pack reader in the browser), works out authors, clips, lines and release tags, and writes the data format (`core/src/format.rs`).
- `cli/`: `palimpsest build-data`, used for the demo data.
- `wasm/`: the core for the browser (wasm-bindgen 0.2.130).
- `web/`: the React/TypeScript/Vite app. The worker that fetches and reads pasted repositories is `web/src/worker/`; the canvas timeline is `web/src/timeline/`.
- `proxy/`: the Cloudflare Worker that forwards git's read-only requests to GitHub.
- `docs/`: the brief, logo, and design mockups (`docs/design/`).

## Commands

Run the web commands from `web/`.

```sh
cargo test --workspace --locked   # Rust tests
pnpm wasm                         # rebuild the core for the browser
pnpm typecheck
pnpm test                         # unit tests (vitest)
pnpm test:e2e                     # browser tests (Playwright, installed Google Chrome)
pnpm dev                          # http://localhost:5173
pnpm build                        # wasm + typecheck + production build
```

`../scripts/build-demo-data.sh` (from the root: `./scripts/build-demo-data.sh`) rebuilds `web/public/data/` from pinned commits of the three demo repositories. `web/scripts/record-demo.mjs` records the README GIF against `pnpm preview`.

CI (`.github/workflows/deploy.yml`) runs the Rust, unit and browser tests on every push to `main` and every pull request, then deploys `main`.

## Rules

- **Never push** unless the user says so, each time. A push to `main` deploys to production.
- Commit in small, focused commits, not one big one, and only when asked. End each commit message with the attribution line the session gives you.
- American English everywhere: code, comments, UI text, docs, commit messages (color, behavior, gray, canceled).
- Ask before installing new tools or dependencies.
- Never print or commit tokens; the user handles credentials.

## Things that are easy to get wrong

- **After changing `core/` or `wasm/`, run `pnpm wasm`.** Saved data files and line histories in the browser (OPFS, `web/src/worker/cache.ts`) are stamped with a hash of the wasm bytes (`reader.worker.ts`), so stale ones are ignored automatically, but the app won't see your change until the wasm is rebuilt.
- **The data format must stay backward compatible.** New fields in `core/src/format.rs` are optional (`#[serde(default)]`) and optional in `web/src/data/format.ts`. If the output changes, rebuild the demo data and commit it with the change.
- **e2e tests replay recorded GitHub answers** for BurntSushi/walkdir from `web/e2e/fixtures/` (`ls-refs.bin`, `fetch.bin`, `commits.bin`, `fetch-since.bin`); they never hit the network.
- **In Playwright, `toBeVisible` doesn't mean on screen.** Use `toBeInViewport` for anything inside a scrolled or virtualized list.
- **Vite HMR can serve stale modules** after big worker or wasm changes; restart the dev server before chasing a ghost bug.
- History is first-parent; merged work is credited file by file to whoever changed it on the merged branch (`MergeCredits` in `core/src/build.rs`). Check `docs/PALIMPSEST.md` ("Data and rules", "Decisions already made") before changing how authors, clips or windows are worked out.
- Measure before claiming performance: the brief's "Measurements" section has the reference numbers (rust's last year, the 50,000-commit limit).
