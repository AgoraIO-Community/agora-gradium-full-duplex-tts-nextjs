---
recipe_version: 0.1.0
recipe_status: experimental
recipe_slug: agora-gradium-full-duplex-tts-nextjs
recipe_name: Gradium Full-Duplex TTS Agent (Next.js)
extension_points:
  - api.routes
  - prompts.system
  - pipeline.providers
  - ui.conversation
invariants:
  - baseline.sample-derived
  - tokens.rtc-rtm
  - lifecycle.strict-mode
  - transcript.uid-remap
  - transcript.agents-label
  - gradium.speakers-ephemeral-session
  - audio.mute-sends-silence
  - secrets.server-only
stable_contracts:
  - env.required
  - api.token
  - api.invite-agent
  - api.stop-conversation
---

# Build a Gradium Full-Duplex TTS agent with Next.js

## Goal

Add a voice agent with two assistants who answer together in two voices to a Node/Next.js app, or to any TypeScript server. In this repo they help the caller plan and brainstorm a voice AI agent. The browser joins an Agora RTC channel and publishes the microphone. A server route starts an Agora Conversational AI agent with a cascaded pipeline: Agora's built-in ASR (`AresSTT`), an Agora-managed OpenAI model (`OpenAI`, no key) and Gradium TTS (`GradiumTTS`) with two `speakers`. The LLM writes `{Name}` before each speaker's words; Gradium switches voice on those tags. The page shows a live transcript, agent state and latency metrics. The transcript does not say which voice spoke, so agent lines are labelled Agents.

| Item | Value |
| --- | --- |
| Slug | `agora-gradium-full-duplex-tts-nextjs` |
| Repository | https://github.com/AgoraIO-Community/agora-gradium-full-duplex-tts-nextjs |
| Agent SDK | `agora-agents` 3.0.0 or later (v3 platform, `https://agents.api.agora.io`) |
| ASR | `AresSTT`, `en-US` (Agora-managed) |
| LLM | `OpenAI`, `gpt-4o-mini` (Agora-managed) |
| TTS | `GradiumTTS` with two `speakers` (early access) |
| Data channel | RTM (transcripts, state, metrics, errors) |

## Stack and prerequisites

- Node.js 22 or newer and pnpm 10 or newer (npm works for your own app). Next.js 16 App Router, React 19, TypeScript 5.
- Server package: `agora-agents` 3.0.0+ (`generateClientToken` replaces `agora-token` for the browser token).
- Browser packages: `agora-rtc-sdk-ng`, `agora-rtc-react`, `agora-rtm`, `agora-agent-client-toolkit` 2.10.0, `agora-agent-uikit` 1.1.0.
- An Agora project with an App ID, an App Certificate and Conversational AI enabled.
- A Gradium API key. The two default voices are built in.

```bash
npm install agora-agents@^3.0.0
```

## Quick start

Run this recipe as is:

```bash
agora init my-full-duplex-tts-agent --recipe agora-gradium-full-duplex-tts-nextjs
cd my-full-duplex-tts-agent
# add GRADIUM_API_KEY to .env.local
pnpm install
pnpm run dev
```

`agora init` writes `NEXT_PUBLIC_AGORA_APP_ID` and `NEXT_AGORA_APP_CERTIFICATE` to `.env.local`. Without the CLI, clone https://github.com/AgoraIO-Community/agora-gradium-full-duplex-tts-nextjs, then `cp env.local.example .env.local`, then `agora project env write .env.local` (or `agora quickstart env write .`) and fill in the Gradium values.

Environment variables (all server-side except the App ID):

| Variable | Required | Scope | Value |
| --- | :---: | --- | --- |
| `NEXT_PUBLIC_AGORA_APP_ID` | yes | client + server | Agora App ID |
| `NEXT_AGORA_APP_CERTIFICATE` | yes | server only | Agora App Certificate |
| `GRADIUM_API_KEY` | yes | server only | Gradium API key |
| `GRADIUM_VOICE_ID_1` | no | server only | Voice of the first speaker, default `jtEKaLYNn6iif5PR` |
| `GRADIUM_VOICE_ID_2` | no | server only | Voice of the second speaker, default `KWJiFWu2O9nMPYcR` |
| `GRADIUM_SPEAKER_1_NAME` | no | server only | First speaker name, default `Sydney` |
| `GRADIUM_SPEAKER_2_NAME` | no | server only | Second speaker name, default `John` |

To add the agent to your own app, copy the three route handlers, `lib/agent-config.ts`, `lib/agent.ts`, `lib/speaker-tags.ts` and the client files listed under Architecture, install the packages above, and set the same variables.

## Architecture

- Browser: `components/LandingPage.tsx` fetches the token, logs in to RTM, and calls the invite and stop routes. `components/ConversationComponent.tsx` joins RTC, publishes the microphone, and subscribes to transcript, state, metrics and error events through `AgoraVoiceAI`. `components/QuickstartTranscriptPanel.tsx` labels every agent line Agents.
- Server routes under `app/api/`: `generate-agora-token`, `invite-agent`, `stop-conversation`.
- Agora: RTC carries audio, RTM carries events, Conversational AI Engine runs the agent. Gradium Full-Duplex TTS is early access and runs as an ephemeral v3 session.

Flow:

1. The browser calls `GET /api/generate-agora-token` and gets `{ token, uid, channel }`. One token covers RTC and RTM.
2. The browser logs in to RTM, subscribes to the channel, joins RTC and publishes the microphone.
3. The browser calls `POST /api/invite-agent` with `{ requester_id, channel_name }`.
4. The route builds the agent with `AresSTT`, `OpenAI` and `GradiumTTS` and starts a session that listens only to the requesting UID. It returns the agent ID.
5. Transcript, state, metrics and error events arrive over RTM. The transcript does not say which voice spoke, so the client labels every agent line Agents and strips any `{Name}` tags.
6. On end, the browser calls `POST /api/stop-conversation` with the `agent_id`.

Key files: `app/api/generate-agora-token/route.ts`, `app/api/invite-agent/route.ts`, `app/api/stop-conversation/route.ts`, `lib/agent-config.ts`, `lib/agent.ts`, `lib/speaker-tags.ts`, `lib/agora.ts` (`DEFAULT_AGENT_UID` = 123456, shared by the invite route and the browser), `lib/conversation.ts` (transcript normalization and the `uid="0"` remap), `types/conversation.ts`, `components/LandingPage.tsx`, `components/ConversationComponent.tsx`.

## How the agent is configured

### Tokens

The user needs one token for RTC and RTM. Use `generateClientToken` from `agora-agents`: it signs RTC and RTM only, with no Conversational AI REST privilege. An RTC-only token cannot log in to RTM, so transcripts break.

```ts
import { generateClientToken } from 'agora-agents';

// channel over 64 UTF-8 bytes or uid over 2147483647 -> 400
const token = generateClientToken({
  appId: APP_ID,
  appCertificate: APP_CERTIFICATE,
  channelName,
  uid, // the RTM user ID is the same value
  tokenExpire: 3600,
});
// respond { token, uid: uid.toString(), channel: channelName }
```

The route replaces missing, non-numeric or zero UIDs with a random one and generates a channel name when none is given.

### The agent (`lib/agent.ts`, `lib/agent-config.ts`, `app/api/invite-agent/route.ts`)

```ts
import { Agent, AresSTT, GradiumTTS, OpenAI } from 'agora-agents';

// lib/agent-config.ts requires GRADIUM_API_KEY and picks the two speakers. Voices
// default to Sydney and John; GRADIUM_VOICE_ID_1/2 and GRADIUM_SPEAKER_1/2_NAME
// override them. This function is the one place to swap in another source
// (per-user choice, database, UI picker): the SDK just takes a `speakers` list.
// It throws "missing required Gradium settings: GRADIUM_API_KEY (set it in .env.local)".
const gradium = gradiumConfigFromEnv(process.env);
const [first, second] = gradium.speakers; // Sydney, John by default

const agent = new Agent({
  client,
  instructions: buildSystemPrompt(first.name, second.name), // agent.instructions
  greeting: buildGreeting(first.name, second.name),         // agent.greeting
  turnDetection: { language: 'en-US' },                     // sent as asr.language
})
  .withStt(new AresSTT())
  .withLlm(new OpenAI({ model: 'gpt-4o-mini' })) // Agora-managed: no apiKey or url
  .withTts(new GradiumTTS({ apiKey: gradium.apiKey, speakers: gradium.speakers }));
```

What the SDK sends (`POST /v1/projects/{appid}/sessions/ephemeral` on `https://agents.api.agora.io`):

- `agent.instructions` and `agent.greeting: { mode: 'text', text }` from the prompt and greeting builders.
- `agent.pipeline.asr`: `{ vendor: 'ares', language: 'en-US' }`.
- `agent.pipeline.llm`: `{ vendor: 'openai', model: 'gpt-4o-mini', credential: { mode: 'managed' } }`, with no `api_key` or `url`.
- `agent.pipeline.tts`: `{ vendor: 'gradium', credential: { mode: 'byok', fields: { api_key } }, params: { speakers: [{ name, voice_id }, { name, voice_id }] } }`, in order, with no `voice_id`.
- `transport` (`channel`, `uid`, `subscribe_uids`, `token`, `audio_scenario: 'chorus'`) and `lifecycle` (`idle_timeout_ms`, `max_duration_ms`).
- Gradium with a non-empty `speakers` list is early access, so the SDK starts an ephemeral session and adds `agora-feature: avatar-actions` to the start request. You set no host or header.

### The Full-Duplex TTS prompt format

The system prompt keeps both speakers on helping the caller plan and brainstorm a voice AI agent: its purpose and users, persona and prompt, cascading pipeline or speech-to-speech, vendors and voices, latency and turn-taking, tools and data, and testing and launch. If the caller drifts, they answer in a sentence and steer back, and they do not get pulled into debates. The first speaker is the planner, who turns what the caller wants into a goal, constraints and a next step; the second is the ideas person, who suggests concrete options, an unexpected angle or a friendly counterpoint. Either can speak first. They know a short summary of Agora's Conversational AI Engine, and since they have no tools or live data they point to the Agora documentation instead of inventing prices or limits. It must also tell the LLM to:

- start every reply with a speaker tag and put the speaker's name in braces before each turn, for example `{Sydney} Hi! {John} Hello.`;
- use only the two names in braces, and no other braces, square brackets or tags;
- use only full stops, commas, question marks and exclamation marks, with numbers, percentages and units written as words;
- end with at most one question to the caller.

The greeting is spoken through the TTS, so it is tagged too: `{Sydney} Hi, I'm Sydney. {John} And I'm John. We help you plan and brainstorm voice agents. What would you like to build?`

`lib/testdata/system-prompt.txt` holds the default prompt rendered with Sydney and John. The Go and Python versions of this recipe keep a byte-identical copy, and each repo's tests check the builder against it.

### Prompting two voices

The prompt follows Gradium's [full-duplex TTS guidance](https://docs.gradium.ai/guides/full-duplex-tts):

- Short turns, and switch speakers often: one to three sentences, no more than about thirty-five words a turn.
- Every line adds something; no empty agreement.
- Plain punctuation (full stops, commas, question marks and exclamation marks), contractions, and a plain ending.
- Numbers, percentages and units written as words.
- No quoted example phrases in the prompt, because the model tends to repeat them.

Gradium only needs each reply to start with a tag, so either speaker may open. That makes the hand-offs more fluid than always starting with the same voice.

### Transcripts

Caller transcripts arrive once per completed turn. Agent transcripts stream per sentence, and the text does not say which voice spoke. The transcript panel shows each agent message as one bubble labelled `AGENT_LABEL` (`Agents`). If `{Name}` tags ever appear in the text, `stripSpeakerTags(text)` in `lib/speaker-tags.ts` removes them, along with an unfinished tag at the end of a streaming turn and stray braces, so braces never show.

### Stopping (`app/api/stop-conversation/route.ts`)

Stop by session ID. The stop needs no feature header: it is the same `POST /v1/projects/{appid}/sessions/{id}:stop` as for any session.

```ts
import { AgoraClient, V3Error } from 'agora-agents';

const client = new AgoraClient({ appId, appCertificate });
// agent_id carries the session ID returned by /api/invite-agent.
await client.sessions.stop({ agentSessionId: agent_id });
```

The route treats a `V3Error` 404 `TaskNotFound` or 409 `TaskNotRunning`/`TaskConflict` as success and returns `{ success: true, state: 'already-stopping' }`.

## API contract

- `GET /api/generate-agora-token?uid=<int>&channel=<name>` returns `{ token, uid, channel }`. Both parameters are optional. `500` if the Agora variables are missing.
- `POST /api/invite-agent` takes `{ requester_id, channel_name }` and returns `{ agent_id, create_ts, state }` (`agent_id` is the v3 session ID; `state` is the SDK session status). Missing fields, a channel over 64 bytes, a `requester_id` over 2147483647 or an SDK validation error (`V3ValidationError`) return `400`. A missing `GRADIUM_API_KEY`, invalid speaker names or SDK errors return `500` with an `error` message.
- `POST /api/stop-conversation` takes `{ agent_id }` and returns `{ success: true }` or `{ success: true, state: "already-stopping" }`. A missing `agent_id` returns `400`.

## The client

- Fetch the token, then create the RTM client with the App ID and the token's `uid`, then `rtm.login({ token })` and `rtm.subscribe(channel)`. Do this before mounting the conversation so `AgoraVoiceAI` can subscribe immediately.
- Join RTC with `useJoin` from `agora-rtc-react` using the same token, channel and numeric UID, and publish with `useLocalMicrophoneTrack` and `usePublish`.
- After joining, call `AgoraVoiceAI.init({ rtcEngine, rtmEngine, renderMode: TranscriptHelperMode.TEXT })`, register `TRANSCRIPT_UPDATED`, `AGENT_STATE_CHANGED`, `AGENT_METRICS`, `MESSAGE_ERROR` and `AGENT_ERROR` handlers, then call `ai.subscribeMessage(channel)`.
- StrictMode guards (from `AGENTS.md`):
  - Gate `useJoin`, `useLocalMicrophoneTrack` and `AgoraVoiceAI.init` on an `isReady` flag set by a `setTimeout(..., 0)` that the effect cleanup cancels. Initialize `AgoraVoiceAI` on `isReady && joinSuccess`.
  - Never call `client.leave()` or close the microphone track manually. The hooks own that cleanup.
  - Mute with `track.setEnabled()` after sending silence first (see Gotchas); do not unpublish.
  - Create the RTC client with `useRef`, not `useMemo`.
  - Do not set `reactStrictMode: false`.
- Remap the toolkit's `uid="0"` (the local user) to the local RTC UID, and keep `INTERRUPTED` turns in the message list; filter only `IN_PROGRESS`.
- Label every agent line Agents, because the transcript does not say which voice spoke, and pass agent text through `stripSpeakerTags` so braces never show.
- Renew tokens by fetching a fresh token and calling `client.renewToken` and `rtmClient.renewToken`.

## Customize

- Personas, topic, format rules and greeting: `buildSystemPrompt` and `buildGreeting` in `lib/agent-config.ts`. Keep the `{Name}` rules, and update `lib/testdata/system-prompt.txt`.
- Names and voices: `GRADIUM_SPEAKER_1_NAME`, `GRADIUM_SPEAKER_2_NAME`, `GRADIUM_VOICE_ID_1`, `GRADIUM_VOICE_ID_2`, or edit `gradiumConfigFromEnv`.
- Model: `MANAGED_LLM_MODEL` in `lib/agent-config.ts` (`gpt-4o-mini`, `gpt-4.1-mini`, `gpt-5-nano` or `gpt-5-mini` are Agora-managed).
- Agent UID: `DEFAULT_AGENT_UID` in `lib/agora.ts`.
- UI: edit the layout, transcript, metrics and pre-call components under `components/`.
- After changing routes or contracts, update `scripts/verify-api-contracts.ts`, the tests in `lib/` and the files in `docs/ai/`.

## Verify

```bash
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run verify:api
pnpm run build
```

`pnpm run verify` runs `doctor`, `lint`, `typecheck`, `test`, `verify:api` and `build`. `doctor` needs the three required variables in `.env.local`. `pnpm test` and `verify:api` mock the network and make no calls. `DRY_RUN=1 pnpm test` prints the resolved start request.

In the running app:

1. Allow microphone access and start the conversation. Both speakers say the greeting, each in their own voice.
2. Speak. A user turn appears after you finish, and the reply streams in labelled Agents.
3. Latency chips fill in from `AGENT_METRICS`.
4. End the conversation. The stop route returns `{ "success": true }`.

## Gotchas

- Keep `speakers` on `GradiumTTS`. Without them the session is plain single-voice Gradium and the `{Name}` tags are not turned into voices.
- `speakers` and `voiceId` cannot be combined. Speaker names must be unique and must not contain `{` or `}`.
- The system prompt must keep the `{Name}` rules. Without tags, everything is spoken in the first voice; with an unknown name the tag may be spoken aloud.
- Managed OpenAI takes only `model` plus prompt options. Adding `apiKey`, `url` or `vendor` leaves managed mode.
- Never expose `NEXT_AGORA_APP_CERTIFICATE` or `GRADIUM_API_KEY` to the client. Only `NEXT_PUBLIC_AGORA_APP_ID` is public. Keep `agora-agents` out of client bundles.
- Gradium speakers run only as an ephemeral session, never as a saved agent. Stop by session ID with `client.sessions.stop`; no feature header is needed.
- If you add `temperature` or `topP` to the LLM, use at most one decimal place; the v3 API rejects more.
- Keep `generateClientToken` (RTC + RTM). An RTC-only token breaks RTM login and transcripts.
- Keep `DEFAULT_AGENT_UID` the same in the invite route and the browser.
- Gradium Full-Duplex TTS is early access and needs `agora-agents` 3.0.0 or later. Its availability and behavior can change. The v2 recipe lives on the `v2` branch.
- Keep the `isReady` guard and the `uid="0"` remap; see The client.
- A mute control must not stop or unpublish the mic track immediately. Send silence first (`track.setVolume(0)` for about 1.5 s), then call `track.setEnabled(false)` to release the device. Otherwise the user's turn never ends if they mute mid-sentence, because turn detection never hears the pause. Clear the pending release timer on unmute and on unmount. Do not unpublish to mute. See `components/ConversationComponent.tsx`:

```ts
const MUTE_RELEASE_DELAY_MS = 1500;

// mute
track.setVolume(0); // still published, so silence is sent
muteReleaseTimer.current = setTimeout(() => {
  muteReleaseTimer.current = null;
  track.setEnabled(false).catch((error) => {
    console.error('Failed to release microphone:', error);
  });
}, MUTE_RELEASE_DELAY_MS);

// unmute (also clear any pending release timer first)
await track.setEnabled(true);
track.setVolume(100);
```

## Related docs

- [L0 repo card](L0_repo_card.md)
- [L1 setup](L1/01_setup.md)
- [L1 architecture](L1/02_architecture.md)
- [L1 code map](L1/03_code_map.md)
- [L1 conventions](L1/04_conventions.md)
- [L1 workflows](L1/05_workflows.md)
- [L1 interfaces](L1/06_interfaces.md)
- [L1 gotchas](L1/07_gotchas.md)
- [L1 security](L1/08_security.md)
- [Rebuild from scratch](L1/L2/from_scratch_bootstrap.md)
- [Invite agent config](L1/L2/invite_agent_config.md)
- [Token model](L1/L2/token_model.md)
- [Transcript pipeline](L1/L2/transcript_pipeline.md)
