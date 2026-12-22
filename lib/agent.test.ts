import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { AgoraClient } from 'agora-agents';

import { buildFullDuplexTtsAgent } from './agent';
import {
  buildGreeting,
  buildSystemPrompt,
  gradiumConfigFromEnv,
} from './agent-config';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
type Recorded = { url: string; feature: string | null; body: Json };

const APP_ID = 'a'.repeat(32);
const originalFetch = globalThis.fetch;
const originalBaseUrl = process.env.AGORA_AGENTS_V3_BASE_URL;
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalBaseUrl === undefined) delete process.env.AGORA_AGENTS_V3_BASE_URL;
  else process.env.AGORA_AGENTS_V3_BASE_URL = originalBaseUrl;
});

/** Starts a session with the real SDK and records the v3 start request. */
async function startAndRecord(): Promise<Recorded> {
  // Check the SDK's default host, not one set in the shell.
  delete process.env.AGORA_AGENTS_V3_BASE_URL;
  const requests: Recorded[] = [];
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init);
    requests.push({
      url: request.url,
      feature: request.headers.get('agora-feature'),
      body: JSON.parse(await request.text()),
    });
    return Response.json({ agent_session_id: 'session-xyz', create_ts: 1, status: 'starting' });
  }) as typeof fetch;

  const client = new AgoraClient({ appId: APP_ID, appCertificate: 'b'.repeat(32) });
  const gradium = gradiumConfigFromEnv({ GRADIUM_API_KEY: 'gradium-key' });
  const session = buildFullDuplexTtsAgent(client, gradium).createSession({
    channel: 'room-1',
    agentUid: '1234',
    remoteUids: ['5678'],
    idleTimeout: 30,
    maxDuration: 3600,
    audioScenario: 'chorus',
  });
  assert.equal(await session.start(), 'session-xyz');
  assert.equal(requests.length, 1, 'expected one start request');
  return requests[0];
}

test('start body: ares asr, managed openai, gradium full-duplex tts as an ephemeral session', async () => {
  const start = await startAndRecord();

  // Early access: an ephemeral v3 session with the avatar-actions feature header.
  assert.equal(start.url, `https://agents.api.agora.io/v1/projects/${APP_ID}/sessions/ephemeral`);
  assert.equal(start.feature, 'avatar-actions');

  const { agent, transport, lifecycle } = start.body;
  assert.equal(agent.instructions, buildSystemPrompt('Sydney', 'John'));
  assert.deepEqual(agent.greeting, { mode: 'text', text: buildGreeting('Sydney', 'John') });

  const pipeline = agent.pipeline;
  assert.equal(pipeline.mode, 'cascaded');
  assert.ok(!('mllm' in pipeline), 'cascaded session must not send mllm');
  assert.equal(pipeline.asr.vendor, 'ares');
  assert.equal(pipeline.asr.language, 'en-US');

  // Managed OpenAI: no key or URL.
  assert.equal(pipeline.llm.vendor, 'openai');
  assert.equal(pipeline.llm.model, 'gpt-4o-mini');
  assert.deepEqual(pipeline.llm.credential, { mode: 'managed' });
  for (const key of ['api_key', 'url']) {
    assert.ok(!(key in pipeline.llm), `managed llm must not send ${key}`);
  }

  // Gradium: BYOK key, two speakers in order, no single voice_id.
  assert.equal(pipeline.tts.vendor, 'gradium');
  assert.deepEqual(pipeline.tts.credential, { mode: 'byok', fields: { api_key: 'gradium-key' } });
  assert.deepEqual(pipeline.tts.params.speakers, [
    { name: 'Sydney', voice_id: 'jtEKaLYNn6iif5PR' },
    { name: 'John', voice_id: 'KWJiFWu2O9nMPYcR' },
  ]);
  assert.ok(!('voice_id' in pipeline.tts.params), 'speakers replace voice_id');

  assert.equal(transport.type, 'rtc');
  assert.equal(transport.channel, 'room-1');
  assert.equal(transport.uid, '1234');
  assert.deepEqual(transport.subscribe_uids, ['5678']);
  assert.equal(transport.audio_scenario, 'chorus');
  assert.deepEqual(lifecycle, { idle_timeout_ms: 30000, max_duration_ms: 3600000 });

  // v2-only fields must not reach the v3 API.
  const raw = JSON.stringify(start.body);
  for (const field of ['enable_rtm', 'data_channel', 'enable_metrics', 'enable_error_message',
    'enable_string_uid', 'expires_in', 'properties', 'preset', 'greeting_message', 'system_messages']) {
    assert.ok(!raw.includes(`"${field}"`), `unexpected v2 field ${field}`);
  }
});

// Dry run: prints the resolved start request without calling Agora.
// Run with: DRY_RUN=1 pnpm test
test('dry run prints the resolved start body', { skip: !process.env.DRY_RUN }, async () => {
  const start = await startAndRecord();
  const body: Json = { ...start.body, transport: { ...start.body.transport, token: '<redacted>' } };
  body.agent.pipeline.tts.credential.fields.api_key = '<redacted>';
  console.log(`POST ${start.url}\nagora-feature: ${start.feature}\n${JSON.stringify(body, null, 2)}`);
});
