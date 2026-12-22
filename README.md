# agora-gradium-full-duplex-tts-nextjs

A Next.js voice agent with two assistants, Sydney and John, who help you plan and brainstorm a voice AI agent of your own, talking together in two different voices. It runs on Agora Conversational AI Engine as a cascaded pipeline: Agora's built-in speech recognition, an Agora-managed OpenAI model, and [Gradium](https://gradium.ai) text-to-speech with two speakers. The page shows a live transcript, agent state and per-stage latency. Built with the [`agora-agents`](https://www.npmjs.com/package/agora-agents) TypeScript SDK.

This recipe runs on the Agora Conversational AI **v3** platform (`https://agents.api.agora.io`) with `agora-agents` 3.0.0 or later. Gradium Full-Duplex TTS is early access: the SDK starts each session as an ephemeral session and adds the `agora-feature: avatar-actions` header for you; you only supply credentials. The v2 version of this recipe is on the [`v2` branch](https://github.com/AgoraIO-Community/agora-gradium-full-duplex-tts-nextjs/tree/v2).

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
- `agora-agents` 3.0.0 or later (already set in `package.json`).

## Quick start

```bash
agora init my-full-duplex-tts-agent --recipe agora-gradium-full-duplex-tts-nextjs
cd my-full-duplex-tts-agent
```

`agora init` clones this repo, binds an Agora project and writes `.env.local` with `NEXT_PUBLIC_AGORA_APP_ID` and `NEXT_AGORA_APP_CERTIFICATE`. Add your Gradium API key to `.env.local`:

```bash
GRADIUM_API_KEY=<your Gradium API key>
```

The two assistants, Sydney and John, already have default Gradium voices. They help you plan a voice AI agent: what it is for, its persona and prompt, a cascading pipeline or a speech-to-speech model, vendors and voices, latency and turn-taking, tools, and testing. Sydney is the planner (organised and warm, turns what you want into a goal, constraints and a next step) and John is the ideas person (inventive and a little playful, suggests concrete options or a friendly counterpoint). Either of them can speak first. They talk to each other in short turns, then hand the choice back to you. They have no tools or live data, so they never invent prices or limits and point you to the Agora documentation instead. See [Environment variables](#environment-variables) to override them.

Then:

```bash
pnpm install
pnpm run dev
```

Open the URL that `pnpm run dev` prints, allow microphone access, and start the conversation.

### Manual setup

```bash
git clone https://github.com/AgoraIO-Community/agora-gradium-full-duplex-tts-nextjs
cd agora-gradium-full-duplex-tts-nextjs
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
| `GRADIUM_VOICE_ID_1` | no | `jtEKaLYNn6iif5PR` | server only | Gradium voice for the first speaker (flagship, feminine, en-US, joyful and airy). |
| `GRADIUM_VOICE_ID_2` | no | `KWJiFWu2O9nMPYcR` | server only | Gradium voice for the second speaker (flagship, masculine, en-US, warm low radio-broadcaster). |
| `GRADIUM_SPEAKER_1_NAME` | no | `Sydney` | server only | Name of the first speaker. |
| `GRADIUM_SPEAKER_2_NAME` | no | `John` | server only | Name of the second speaker. Must differ from the first. |

Voice IDs are not secrets, so the defaults are hard-coded. Empty or whitespace-only values count as unset. Speaker names must differ and must not contain `{` or `}`. If `GRADIUM_API_KEY` is missing, `/api/invite-agent` returns `500` with `missing required Gradium settings: GRADIUM_API_KEY (set it in .env.local)`. Restart the dev server after changing `.env.local`.

## How two voices work

1. The system prompt keeps the two assistants on planning your voice agent and tells the LLM to put the speaker's name in braces before each turn: `{Sydney} Hi! {John} Hello.` Every reply starts with a tag, and either assistant can open, whoever has the most useful thing to say, which keeps the hand-offs natural. The LLM uses no other braces or formatting.
2. `GradiumTTS` gets both speakers in order through its `speakers` option. Gradium speaks each part in that speaker's voice and switches voice at each `{Name}` tag. Untagged text is spoken in the first speaker's voice, which is why the prompt asks for a tag at the start of every reply.
3. The greeting is spoken through the TTS too, so it is tagged the same way: `{Sydney} Hi, I'm Sydney. {John} And I'm John. We help you plan and brainstorm voice agents. What would you like to build?`
4. The agent transcript arrives over RTM, but the text does not say which voice spoke, so the client labels every agent line **Agents**. `stripSpeakerTags` in [`lib/speaker-tags.ts`](./lib/speaker-tags.ts) removes any `{Name}` tags that do reach the client, so braces never show.

### Prompting two voices

The prompt follows Gradium's [full-duplex TTS guidance](https://docs.gradium.ai/guides/full-duplex-tts). Keep these in mind if you edit it:

- Keep turns short and switch speakers often: one to three sentences, no more than about thirty-five words a turn.
- Make every line add something. A reply that only agrees sounds empty when spoken.
- Use plain punctuation (full stops, commas, question marks and exclamation marks), contractions, and a plain ending.
- Write numbers, percentages and units as words.
- Avoid quoted example phrases in the prompt, because the model tends to repeat them word for word.
- Give the hosts a clear identity. The prompt tells them to introduce themselves by name and role when asked, lets the host the caller names answer first, and reminds them that earlier replies may appear in the history without the name tags.
- Let them explain the demo. Whenever the caller asks who they are, how they work or how the demo is built, they describe the setup: Ares speech recognition, the Agora-managed OpenAI model writing tagged turns, Gradium Full-Duplex TTS, the Agora Agents SDK server, and RTM transcripts.
- Teach them about the voice model. The prompt includes a short factual summary of Gradium's Full-Duplex TTS (released December 17, 2026): it generates the whole conversation together so the voices hear each other, supports two or three speakers with natural gaps, overlaps and reactions, and streams audio as it is generated. Callers can ask about it without being sent to the docs. See Gradium's [launch post](https://gradium.ai/blog/full-duplex-tts-dec-2026).

Because the session's TTS is Gradium with a `speakers` list, the SDK starts it as an ephemeral v3 session and adds `agora-feature: avatar-actions` automatically.

## How it works

- The browser requests an RTC + RTM token from `/api/generate-agora-token`, logs in to RTM and joins the channel.
- `POST /api/invite-agent` builds the agent in [`lib/agent.ts`](./lib/agent.ts) from the settings in [`lib/agent-config.ts`](./lib/agent-config.ts) and starts it. The response includes `agent_id`.
- Audio flows over RTC. Transcripts, agent state, metrics and errors arrive over RTM.
- `POST /api/stop-conversation` stops the session by ID with `client.sessions.stop` (`sessions/{id}:stop`, no feature header). A session that already ended (404, or 409 `TaskNotRunning`) counts as stopped.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./system-architecture-dark.svg">
  <img src="./system-architecture.svg" alt="System architecture">
</picture>

## Customize

- Personas, topic, format rules and greeting: `buildSystemPrompt` and `buildGreeting` in [`lib/agent-config.ts`](./lib/agent-config.ts). Keep the `{Name}` rules, or the voices will not switch, and update `lib/testdata/system-prompt.txt` when you change the prompt.
- Names and voices: `GRADIUM_SPEAKER_1_NAME`, `GRADIUM_SPEAKER_2_NAME`, `GRADIUM_VOICE_ID_1`, `GRADIUM_VOICE_ID_2`. Voice selection lives in one function, `gradiumConfigFromEnv` in [`lib/agent-config.ts`](./lib/agent-config.ts). To choose voices another way (a per-user choice, a database, a UI picker), change that function. The SDK just takes a `speakers` list of names and voice IDs.
- Model: `MANAGED_LLM_MODEL` in [`lib/agent-config.ts`](./lib/agent-config.ts). Agora-managed OpenAI models are `gpt-4o-mini`, `gpt-4.1-mini`, `gpt-5-nano` and `gpt-5-mini`; any other model needs your own OpenAI key and URL.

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
- RTM login fails: keep `generateClientToken` (RTC + RTM) in the token route. An RTC-only token cannot log in to RTM.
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
