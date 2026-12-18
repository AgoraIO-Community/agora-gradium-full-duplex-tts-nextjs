# Test results

Verification record, 2026-12-17.

- Recipe: `agora-gradium-full-duplex-tts-nextjs`
- SDK: `agora-agents` local build of the 2.21.0 Gradium speakers change, linked with `file:` (the 2.21.0 release is not published yet)
- Update, 2026-12-17: the recipe now builds against the published `agora-agents` 2.21.0 from npm (`"agora-agents": "^2.21.0"`); the installed version is 2.21.0

## Automated checks

| Command | Result |
| --- | --- |
| `pnpm run lint` | pass |
| `pnpm run typecheck` | pass |
| `pnpm test` | pass (18 tests, including the golden prompt check; the dry run is skipped unless `DRY_RUN=1`) |
| `DRY_RUN=1 pnpm test` | pass (19 tests); the printed start body carries the voice-agent planning prompt and greeting |
| `pnpm run verify:api` | pass |
| `pnpm run build` | pass |

## Startup without Gradium settings

`next start` with Agora values set and no Gradium values: `POST /api/invite-agent` returned `500` with `missing required Gradium settings: GRADIUM_API_KEY (set it in .env.local)`.

## Live session (Go version)

The Go version of this recipe was live-tested with a microphone on 2026-12-17: both hosts spoke in their own Gradium voices and the session ran on the preview route. That test found that every agent line in the transcript was labelled with the first speaker's name, because the transcript text the client receives does not carry the `{Name}` tags. The same fix is applied here: every agent line is labelled `Agents`, and `/api/invite-agent` no longer returns `speakers`.

## Not yet verified

- A live session of this Next.js version with real Gradium credentials and voices.
- `agora init --recipe agora-gradium-full-duplex-tts-nextjs` against the recipes catalog.
