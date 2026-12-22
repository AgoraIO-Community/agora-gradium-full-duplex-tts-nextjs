# 05 Workflows

> Repeatable task recipes for common recipe changes and validation loops.

## Run Locally

1. `agora init my-full-duplex-tts-agent --recipe agora-gradium-full-duplex-tts-nextjs` (or clone the repo, `cp env.local.example .env.local`, then `agora project env write .env.local` or `agora quickstart env write .`)
2. Add `GRADIUM_API_KEY` to `.env.local`
3. `pnpm install`
4. `pnpm run doctor`
5. `pnpm run dev`

If start fails, run `agora project doctor --deep`.

## Change Agent Behavior

Target files: `lib/agent-config.ts` (prompt, greeting, model, env) and `lib/agent.ts` (vendor classes).

Typical edits:

- System prompt (`buildSystemPrompt`). Keep the `{Name}` format rules.
- Greeting (`buildGreeting`), tagged because the TTS speaks it.
- Shared agent UID (`DEFAULT_AGENT_UID` in `lib/agora.ts`).
- Managed LLM model (`MANAGED_LLM_MODEL`): one of `gpt-4o-mini`, `gpt-4.1-mini`, `gpt-5-nano`, `gpt-5-mini`.

Validation path:

1. `pnpm run lint`
2. `pnpm run typecheck`
3. `pnpm test`
4. `pnpm run verify:api`
4. `pnpm run build`

## Change Token or Session Bootstrap

Token behavior:

- Edit `app/api/generate-agora-token/route.ts`.
- Preserve RTM-capable token generation.

Bootstrap behavior:

- Edit `components/LandingPage.tsx`.
- Keep invite + RTM setup parallelized before conversation mount.

## Change Transcript Rendering

1. Update transforms in `lib/conversation.ts`, or tag stripping in `lib/speaker-tags.ts` (keep it identical across the Go, Python and Next.js recipes and extend `lib/speaker-tags.test.ts`).
2. Update wiring in `components/ConversationComponent.tsx`.
3. Ensure `IN_PROGRESS` is separated from history, `INTERRUPTED` retained in history.
4. Re-check [transcript_pipeline.md](L2/transcript_pipeline.md) for consistency.

## Ship-Readiness Workflow

1. Run `pnpm run verify`.
2. Confirm docs alignment (`README`, guides, `AGENTS`, `docs/ai`).
3. Use conventional commit and branch naming.

## Progressive Disclosure Doc Workflow

- `generate docs`: create `docs/ai/` tree when absent.
- `update docs`: refresh after workflow/interface/security changes.
- `test docs`: execute question-based validation and write `docs/ai/test-results.md`.
- `fix docs`: close findings from `docs/ai/test-results.md` or a docs review.

## Workflow: Implement a Baseline Recipe Repo

1. Treat this repo as the reference implementation of the Gradium Full-Duplex TTS recipe.
2. Do not recreate Agora ConvoAI integration from memory.
3. Follow [from_scratch_bootstrap.md](L2/from_scratch_bootstrap.md) for the implementation map and checklist.
4. Preserve the recipe invariants in `docs/ai/RECIPE.md`.
5. Run the verification commands before publishing a derivative.

## Workflow: Add a New API Route

1. Add route under `app/api/<route-name>/route.ts`.
2. Define payload types in `types/conversation.ts` if shared with client.
3. Add/update contract verification in `scripts/verify-api-contracts.ts`.
4. Run `pnpm run verify:api` and `pnpm run typecheck`.
5. Update `README.md` and `docs/ai/L1/06_interfaces.md`.

## Workflow: Modify Transcript UX

1. Update transforms in `lib/conversation.ts`, or tag stripping in `lib/speaker-tags.ts` (keep it identical across the Go, Python and Next.js recipes and extend `lib/speaker-tags.test.ts`).
2. Update render usage in transcript/layout components.
3. Validate edge states (`IN_PROGRESS`, `INTERRUPTED`, empty history).
4. Reconcile guidance in [transcript_pipeline.md](L2/transcript_pipeline.md).
5. Run `pnpm run lint` and `pnpm run build`.

## Workflow: Change the Voices or Speaker Names

1. The defaults are Sydney (`jtEKaLYNn6iif5PR`) and John (`KWJiFWu2O9nMPYcR`). Set `GRADIUM_VOICE_ID_1` and `GRADIUM_VOICE_ID_2` in `.env.local` to change the voices, or change `gradiumConfigFromEnv` in `lib/agent-config.ts` to pick them another way (per-user choice, database, UI picker).
2. Set `GRADIUM_SPEAKER_1_NAME` and `GRADIUM_SPEAKER_2_NAME` to rename the speakers. The prompt, greeting and Gradium `speakers` follow the configured names.
3. Keep `speakers` set on `GradiumTTS`: without them Gradium speaks every line in one voice. (They also make the session early access: the SDK starts it as an ephemeral session with `agora-feature: avatar-actions`.)
3. Re-run `pnpm run verify` before shipping.

## Workflow: Docs Refresh After Runtime Changes

1. Update L1 files matching changed subsystem.
2. Update or add L2 deep dives if L1 explanation exceeds concise bounds.
3. Bump `Last Reviewed` in `L0_repo_card.md`.
4. Re-run docs test and append retest notes for any fixes.

## Related Deep Dives

- [conversation_lifecycle.md](L2/conversation_lifecycle.md) — Full runtime sequence for bootstrap and teardown tasks.
- [from_scratch_bootstrap.md](L2/from_scratch_bootstrap.md) — Baseline implementation checklist for recipe consumers.
- [transcript_pipeline.md](L2/transcript_pipeline.md) — Required checks when editing transcript flow.
