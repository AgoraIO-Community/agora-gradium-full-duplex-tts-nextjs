# Test results

Verification record, 2026-12-17.

- Recipe: `agora-gradium-two-voice-nextjs`
- SDK: `agora-agents` local build of the 2.21.0 Gradium speakers change, linked with `file:` (the 2.21.0 release is not published yet)

## Automated checks

| Command | Result |
| --- | --- |
| `pnpm run lint` | pass |
| `pnpm run typecheck` | pass |
| `pnpm test` | pass (16 tests; the dry run is skipped unless `DRY_RUN=1`) |
| `pnpm run verify:api` | pass |
| `pnpm run build` | pass |

## Startup without Gradium settings

`next start` with Agora values set and no Gradium values: `POST /api/invite-agent` returned `500` with `missing required Gradium settings: GRADIUM_API_KEY, GRADIUM_VOICE_ID_1, GRADIUM_VOICE_ID_2 (set them in .env.local)`.

## Not yet verified

- A live session with real Gradium credentials and voices.
- `agora init --recipe agora-gradium-two-voice-nextjs` against the recipes catalog.
