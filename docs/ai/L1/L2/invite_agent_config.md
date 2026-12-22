> **When to Read This:** Load this document when you are changing the agent's prompt, greeting, speakers, voices, or model.

# Invite Agent Config

## Where It Lives

- `lib/agent-config.ts`: pure configuration. `gradiumConfigFromEnv`, `buildSystemPrompt`, `buildGreeting`, `MANAGED_LLM_MODEL`, `ASR_LANGUAGE`.
- `lib/agent.ts`: `buildFullDuplexTtsAgent(client, gradium)` builds the `Agent` with the SDK vendor classes.
- `app/api/invite-agent/route.ts`: receives `{ requester_id, channel_name }` from `LandingPage`, reads the env, starts a session bound to the requester's RTC channel and returns the agent ID.

## Top-Level Settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `MANAGED_LLM_MODEL` | `gpt-4o-mini` | Agora-managed OpenAI model; no key, URL or vendor. |
| `ASR_LANGUAGE` | `en-US` | Sent as `turnDetection.language`, which the SDK writes to `asr.language`. |
| `GRADIUM_SPEAKER_1_NAME` | `Sydney` | First speaker. |
| `GRADIUM_VOICE_ID_1` | `jtEKaLYNn6iif5PR` | First speaker's Gradium voice. |
| `GRADIUM_SPEAKER_2_NAME` | `John` | Second speaker. |
| `GRADIUM_VOICE_ID_2` | `KWJiFWu2O9nMPYcR` | Second speaker's Gradium voice. |
| `buildSystemPrompt(first, second)` | Two assistants | Voice-agent planning topic, planner and ideas-person personas, and the `{Name}` format rules. |
| `buildGreeting(first, second)` | `{Sydney} Hi, I'm Sydney. {John} And I'm John. We help you plan and brainstorm voice agents. What would you like to build?` | Spoken through the TTS on session start, so it is tagged. |

## The Agent Builder Chain

```ts
const client = new AgoraClient({ appId, appCertificate }); // https://agents.api.agora.io
const gradium = gradiumConfigFromEnv(process.env); // throws a clear error if settings are missing
const [first, second] = gradium.speakers;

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

The SDK sends (`POST /v1/projects/{appid}/sessions/ephemeral` on `https://agents.api.agora.io`):

- `agent.instructions` and `agent.greeting: { mode: 'text', text }` from the prompt and greeting builders.
- `agent.pipeline.asr`: `{ vendor: 'ares', language: 'en-US' }`.
- `agent.pipeline.llm`: `{ vendor: 'openai', model: 'gpt-4o-mini', credential: { mode: 'managed' } }`, with no `api_key` or `url`.
- `agent.pipeline.tts`: `{ vendor: 'gradium', credential: { mode: 'byok', fields: { api_key } }, params: { speakers: [{ name, voice_id }, { name, voice_id }] } }`, in order, with no `voice_id`.
- `transport` (`channel`, `uid`, `subscribe_uids`, `token`, `audio_scenario: 'chorus'`) and `lifecycle` (`idle_timeout_ms`, `max_duration_ms`).
- Gradium with a non-empty `speakers` list is early access, so the SDK starts an ephemeral session and adds `agora-feature: avatar-actions` to the start request. You set no host or header.

## Session Options

```ts
const session = agent.createSession({
  channel: channel_name,
  agentUid,
  remoteUids: [requester_id],
  idleTimeout: 30,
  maxDuration: 3600, // seconds
  audioScenario: 'chorus',
  debug: false,
});
const sessionId = await session.start(); // returned to the browser as agent_id
```

| Option        | Effect                                                                               |
| ------------- | ------------------------------------------------------------------------------------ |
| `channel`     | The RTC channel name the agent joins.                                                |
| `agentUid`    | The UID the agent occupies in the channel, shared through `lib/agora.ts`.             |
| `remoteUids`  | Restricts the agent to the requester's UID — protects against cross-channel sniping. |
| `idleTimeout` | Seconds of silence before the session ends.                                          |
| `maxDuration` | Hard ceiling on session length in seconds, mirrors the 1-hour RTC token.             |
| `audioScenario` | `chorus`, sent as `transport.audio_scenario`.                                      |
| `debug`       | Logs Agora REST API calls to the console when `true`.                                |

## Editing Each Surface

### Change the personas or format rules

Edit `buildSystemPrompt`. Keep these rules: a `{Name}` tag at the start of every reply and before each speaker's words, plain punctuation, no other braces or markdown. Either speaker may open. Without the tags Gradium speaks everything in the first voice. Follow Gradium's full-duplex guidance (https://docs.gradium.ai/guides/full-duplex-tts): short turns, frequent switches, each line adds something, numbers as words, and no quoted example phrases. Update `lib/testdata/system-prompt.txt` with the new default; `lib/agent-config.test.ts` checks it.

### Change the greeting

Edit `buildGreeting`. Keep the `{Name}` tags; the TTS speaks the greeting.

### Change the voices or names

Set `GRADIUM_VOICE_ID_1`, `GRADIUM_VOICE_ID_2`, `GRADIUM_SPEAKER_1_NAME` and `GRADIUM_SPEAKER_2_NAME`, or change `gradiumConfigFromEnv` in `lib/agent-config.ts` to pick voices another way (per-user choice, database, UI picker). Names must differ and must not contain `{` or `}`.

### Change the model

Set `MANAGED_LLM_MODEL` to another Agora-managed model (`gpt-4.1-mini`, `gpt-5-nano`, `gpt-5-mini`). Other models need `apiKey` and `url` on `OpenAI`.

## Response Contract

On success the route returns `AgentResponse`:

```json
{
  "agent_id": "string",
  "create_ts": 1700000000,
  "state": "RUNNING"
}
```

`agent_id` is what `LandingPage` later passes to `/api/stop-conversation`. The response carries no speaker names: the transcript does not say which voice spoke, so the client labels every agent line `Agents`.

## Verification

- `lib/agent.test.ts` starts a session with the real SDK and a mocked `fetch`, and asserts the full ephemeral start body and the `avatar-actions` feature header. `DRY_RUN=1 pnpm test` prints the body.
- `lib/agent-config.test.ts` covers env validation, the prompt (against `lib/testdata/system-prompt.txt`) and the greeting.
- `scripts/verify-api-contracts.ts` covers the route: `400` on missing fields and over-limit input, the start body, the missing-Gradium-settings `500`, and the v3 stop (`sessions/{id}:stop`, already-stopped as success).

```bash
pnpm test
pnpm run verify:api
pnpm run typecheck
```

## Failure Modes

| Symptom | Cause |
| --- | --- |
| `400 channel_name and requester_id are required` | Browser sent an empty body or wrong field names. |
| `500 missing required Gradium settings: ...` | `GRADIUM_API_KEY` is not set. |
| `500 GRADIUM_SPEAKER_... must differ` or `must not contain { or }` | Invalid speaker names. |
| `500 Missing required environment variable: NEXT_AGORA_APP_CERTIFICATE` | Agora credentials missing in env. |
| Agent joins but never speaks | Invalid Gradium key or voice IDs. |
| Only one voice, or braces spoken aloud | The LLM output lacks `{Name}` tags or uses a name that is not configured. |
| Agent state stuck on `IDLE` | RTM client not logged in or not subscribed yet. |
| `400` from `/api/invite-agent` | Channel over 64 bytes, `requester_id` over 2147483647, or an SDK validation error. |

## See Also

- [Back to Workflows](../05_workflows.md)
- [Back to Interfaces](../06_interfaces.md)
- [Token Model](token_model.md)
