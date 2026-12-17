# agora-gradium-two-voice-nextjs

A Next.js voice agent with two assistants, Sydney and John, who answer you together in two different voices. It runs on Agora Conversational AI Engine as a cascaded pipeline: Agora's built-in speech recognition, an Agora-managed OpenAI model, and [Gradium](https://gradium.ai) text-to-speech with two speakers. The page shows a live transcript labelled by speaker, agent state and per-stage latency. Built with the [`agora-agents`](https://www.npmjs.com/package/agora-agents) TypeScript SDK.

Two-voice Gradium TTS is a preview feature. The SDK routes the whole session to the preview endpoint for you; you only supply credentials. It requires `agora-agents` 2.21.0 or later.

## Pipeline

| Stage | Vendor class | Configuration | Credentials |
| --- | --- | --- | --- |
| ASR | `AresSTT` | Agora's built-in ASR, `en-US` | none (Agora-managed) |
| LLM | `OpenAI` | `gpt-4o-mini`, Agora-managed | none (Agora-managed) |
| TTS | `GradiumTTS` | `speakers`: two named voices | `GRADIUM_API_KEY` |

## Requirements

- Node.js 22+ and pnpm 10+.
- The [Agora CLI](https://github.com/AgoraIO-Community/cli) (optional, but the fastest path).
- An Agora project with an App ID, an App Certificate and Conversational AI enabled ([Agora Console](https://console.agora.io)).
- A Gradium API key. The two default voices are built in.
- `agora-agents` 2.21.0 or later (already set in `package.json`).

## Quick start

```bash
agora init my-two-voice-agent --recipe agora-gradium-two-voice-nextjs
cd my-two-voice-agent
```

`agora init` clones this repo, binds an Agora project and writes `.env.local` with `NEXT_PUBLIC_AGORA_APP_ID` and `NEXT_AGORA_APP_CERTIFICATE`. Add your Gradium API key to `.env.local`:

```bash
GRADIUM_API_KEY=<your Gradium API key>
```

The two assistants, Sydney and John, already have default Gradium voices. Sydney is the planner (organised and warm, opens every reply, reflects back the goal, constraints and next step) and John is the ideas person (inventive and a little playful, builds on Sydney with concrete ideas or a friendly counterpoint); they also talk to each other, then hand the choice back to you. They have no tools or live data, so they plan around that and never invent prices or bookings. See [Environment variables](#environment-variables) to override them.

Then:

```bash
pnpm install
pnpm run dev
```

Open the URL that `pnpm run dev` prints, allow microphone access, and start the conversation.

### Manual setup

```bash
git clone https://github.com/AgoraIO-Community/agora-gradium-two-voice-nextjs
cd agora-gradium-two-voice-nextjs
cp env.local.example .env.local
agora project use <your-project>     # or pass --project <name-or-id> below
agora project env write .env.local   # or: agora quickstart env write .
pnpm install
```

Copy the example first: `agora project env write` updates the two Agora keys in place and keeps the Gradium lines. On a clone without an existing `.env.local` it writes only the Agora keys. Then fill in `GRADIUM_API_KEY` in `.env.local`.

Run `pnpm run dev`. If the agent does not join or transcripts are missing, run `agora project doctor --deep`.

## Environment variables

Defined in [`env.local.example`](./env.local.example).

| Variable | Required | Default | Scope | Description |
| --- | :---: | --- | --- | --- |
| `NEXT_PUBLIC_AGORA_APP_ID` | yes | | client + server | Agora App ID. |
| `NEXT_AGORA_APP_CERTIFICATE` | yes | | server only | Agora App Certificate. |
| `GRADIUM_API_KEY` | yes | | server only | Gradium API key. |
| `GRADIUM_VOICE_ID_1` | no | `jtEKaLYNn6iif5PR` | server only | Gradium voice for the first speaker, who opens every reply (flagship, feminine, en-US, joyful and airy). |
| `GRADIUM_VOICE_ID_2` | no | `KWJiFWu2O9nMPYcR` | server only | Gradium voice for the second speaker (flagship, masculine, en-US, warm low radio-broadcaster). |
| `GRADIUM_SPEAKER_1_NAME` | no | `Sydney` | server only | Name of the first speaker. |
| `GRADIUM_SPEAKER_2_NAME` | no | `John` | server only | Name of the second speaker. Must differ from the first. |

Voice IDs are not secrets, so the defaults are hard-coded. Empty or whitespace-only values count as unset. Speaker names must differ and must not contain `{` or `}`. If `GRADIUM_API_KEY` is missing, `/api/invite-agent` returns `500` with `missing required Gradium settings: GRADIUM_API_KEY (set it in .env.local)`. Restart the dev server after changing `.env.local`.

## How two voices work

1. The system prompt describes the two assistants and tells the LLM to put the speaker's name in braces before their words: `{Sydney} Hi! {John} Hello.` Every reply starts with the first speaker, and the LLM uses no other braces or formatting.
2. `GradiumTTS` gets both speakers in order through its `speakers` option. Gradium speaks each part in that speaker's voice and switches voice at each `{Name}` tag. Untagged text is spoken by the first speaker.
3. The greeting is spoken through the TTS too, so it is tagged the same way: `{Sydney} Hi, I'm Sydney. {John} And I'm John. We're here to help you plan and brainstorm — what are you working on?`
4. The agent transcript arrives over RTM with the tags still in it. The client splits it with `parseSpeakerSegments` in [`lib/speaker-tags.ts`](./lib/speaker-tags.ts) and shows one bubble per speaker with the name as its label. `/api/invite-agent` returns the speaker names so that untagged text is labelled with the first speaker.

Because the session's TTS is Gradium with a `speakers` list, the SDK sends it to the Conversational AI preview endpoint automatically. Single-voice Gradium stays on the production endpoint.

## How it works

- The browser requests an RTC + RTM token from `/api/generate-agora-token`, logs in to RTM and joins the channel.
- `POST /api/invite-agent` builds the agent in [`lib/agent.ts`](./lib/agent.ts) from the settings in [`lib/agent-config.ts`](./lib/agent-config.ts) and starts it. The response includes `agent_id` and `speakers`.
- Audio flows over RTC. Transcripts, agent state, metrics and errors arrive over RTM.
- `POST /api/stop-conversation` stops the agent through the preview route with `PreviewFeatures.GradiumSpeakers`, because `client.stopAgent` only targets the production endpoint.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./system-architecture-dark.svg">
  <img src="./system-architecture.svg" alt="System architecture">
</picture>

## Customize

- Personas, format rules and greeting: `buildSystemPrompt` and `buildGreeting` in [`lib/agent-config.ts`](./lib/agent-config.ts). Keep the `{Name}` rules, or the voices will not switch.
- Names and voices: `GRADIUM_SPEAKER_1_NAME`, `GRADIUM_SPEAKER_2_NAME`, `GRADIUM_VOICE_ID_1`, `GRADIUM_VOICE_ID_2`. Voice selection lives in one function, `gradiumConfigFromEnv` in [`lib/agent-config.ts`](./lib/agent-config.ts). To choose voices another way (a per-user choice, a database, a UI picker), change that function. The SDK just takes a `speakers` list of names and voice IDs.
- Model: `MANAGED_LLM_MODEL` in [`lib/agent-config.ts`](./lib/agent-config.ts). Agora-managed OpenAI models are `gpt-4o-mini`, `gpt-4.1-mini`, `gpt-5-nano` and `gpt-5-mini`; any other model needs your own OpenAI key and URL.
- Region: change `Area.US` in the invite and stop routes together.

## Muting

Muting sends about 1.5 s of silence before it releases the microphone, so turn detection hears the pause and closes your turn. The delay is `MUTE_RELEASE_DELAY_MS` in [`components/ConversationComponent.tsx`](./components/ConversationComponent.tsx).

## Verify

```bash
pnpm run lint
pnpm run typecheck
pnpm test            # speaker-tag parser, agent config and the SDK start body
pnpm run verify:api
pnpm run build
```

`pnpm run verify` runs `pnpm run doctor` and then these. `doctor` needs the three required values in `.env.local`. `pnpm test` and `verify:api` mock the network and make no calls to Agora or Gradium. To print the resolved start request, run `DRY_RUN=1 pnpm test`.

## Troubleshooting

- Agent does not join, or transcripts are missing: run `agora project doctor --deep`.
- `/api/invite-agent` returns `missing required Gradium settings`: add `GRADIUM_API_KEY` to `.env.local` and restart the dev server.
- RTM login fails: keep `RtcTokenBuilder.buildTokenWithRtm` in the token route. An RTC-only token cannot log in to RTM.
- Agent joins but never speaks: check `GRADIUM_API_KEY` and any voice ID overrides.
- Both parts use one voice, or braces are spoken aloud: the LLM output is missing the `{Name}` tags or uses a name that is not configured. Keep the format rules in the system prompt.
- Transcript speakers inverted: check the `uid === "0"` remap in [`components/ConversationComponent.tsx`](./components/ConversationComponent.tsx).

## Deploy

Set the three required environment variables (and optionally the voice IDs and speaker names) in your host, for example Vercel, or build the included `Dockerfile`.

## More docs

- [AGENTS.md](./AGENTS.md)
- [docs/ai/RECIPE.md](./docs/ai/RECIPE.md)
- [docs/ai/L0_repo_card.md](./docs/ai/L0_repo_card.md)
- [CONTRIBUTING.md](./CONTRIBUTING.md)

Licensed under [MIT](./LICENSE).
