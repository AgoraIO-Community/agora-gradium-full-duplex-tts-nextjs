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
const client = new AgoraClient({ area: Area.US, appId, appCertificate });
const gradium = gradiumConfigFromEnv(process.env); // throws a clear error if settings are missing

const agent = new Agent({
  client,
  advancedFeatures: { enable_rtm: true },
  parameters: { data_channel: 'rtm', enable_error_message: true, enable_metrics: true },
  turnDetection: { language: 'en-US' },
})
  .withStt(new AresSTT())
  .withLlm(new OpenAI({ model: 'gpt-4o-mini', greetingMessage, systemMessages }))
  .withTts(new GradiumTTS({ apiKey: gradium.apiKey, speakers: gradium.speakers }));
```

The SDK sends the managed model as a top-level `preset: openai_gpt_4o_mini` and leaves `api_key`, `url`, `vendor` and `params` out of `llm`. `GradiumTTS` sends `tts.params.speakers` in order, as `[{ name, voice_id }]`, and no `voice_id`. A Gradium TTS with a non-empty `speakers` list makes the SDK route the session through the preview endpoint (`agora-feature` is `PreviewFeatures.GradiumSpeakers`), so `/api/stop-conversation` stops it with `createPreviewRoute(client, [PreviewFeatures.GradiumSpeakers])`.

## Session Options

```ts
const session = agent.createSession({
  channel: channel_name,
  agentUid,
  remoteUids: [requester_id],
  idleTimeout: 30,
  expiresIn: ExpiresIn.hours(1),
  debug: false,
});
const agentId = await session.start();
```

| Option        | Effect                                                                               |
| ------------- | ------------------------------------------------------------------------------------ |
| `channel`     | The RTC channel name the agent joins.                                                |
| `agentUid`    | The UID the agent occupies in the channel, shared through `lib/agora.ts`.             |
| `remoteUids`  | Restricts the agent to the requester's UID — protects against cross-channel sniping. |
| `idleTimeout` | Seconds of silence before the session ends.                                          |
| `expiresIn`   | Hard ceiling on session length, mirrors the 1-hour RTC token.                        |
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

- `lib/agent.test.ts` starts a session with the real SDK and a mocked `fetch`, and asserts the full start body and the preview route. `DRY_RUN=1 pnpm test` prints the body.
- `lib/agent-config.test.ts` covers env validation, the prompt (against `lib/testdata/system-prompt.txt`) and the greeting.
- `scripts/verify-api-contracts.ts` covers the route: `400` on missing fields, the join body, the missing-Gradium-settings `500` and the preview-routed stop.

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
| Agent state stuck on `IDLE` | `enable_rtm: true` missing or RTM client not subscribed yet. |

## See Also

- [Back to Workflows](../05_workflows.md)
- [Back to Interfaces](../06_interfaces.md)
- [Token Model](token_model.md)
