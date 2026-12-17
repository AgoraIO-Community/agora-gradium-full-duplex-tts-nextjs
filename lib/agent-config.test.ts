import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  buildGreeting,
  buildSystemPrompt,
  gradiumConfigFromEnv,
} from './agent-config';

const BASE_ENV = {
  GRADIUM_API_KEY: 'gradium-key',
};

const DEFAULT_SPEAKERS = [
  { name: 'Sydney', voiceId: 'jtEKaLYNn6iif5PR' },
  { name: 'John', voiceId: 'KWJiFWu2O9nMPYcR' },
];

test('requires only GRADIUM_API_KEY', () => {
  const message =
    'missing required Gradium settings: GRADIUM_API_KEY (set it in .env.local)';
  assert.throws(() => gradiumConfigFromEnv({}), { message });
  assert.throws(() => gradiumConfigFromEnv({ GRADIUM_API_KEY: '  ' }), { message });
  assert.throws(() => gradiumConfigFromEnv({ GRADIUM_API_KEY: '' }), { message });
});

test('defaults to Sydney and John with their Gradium voices when unset', () => {
  assert.deepEqual(gradiumConfigFromEnv(BASE_ENV), {
    apiKey: 'gradium-key',
    speakers: DEFAULT_SPEAKERS,
  });
});

test('treats empty and whitespace-only overrides as unset', () => {
  for (const blank of ['', '   ']) {
    assert.deepEqual(
      gradiumConfigFromEnv({
        ...BASE_ENV,
        GRADIUM_VOICE_ID_1: blank,
        GRADIUM_VOICE_ID_2: blank,
        GRADIUM_SPEAKER_1_NAME: blank,
        GRADIUM_SPEAKER_2_NAME: blank,
      }).speakers,
      DEFAULT_SPEAKERS,
    );
  }
});

test('applies voice ID and name overrides, trimmed', () => {
  assert.deepEqual(
    gradiumConfigFromEnv({
      ...BASE_ENV,
      GRADIUM_VOICE_ID_1: ' voice-one ',
      GRADIUM_VOICE_ID_2: 'voice-two',
      GRADIUM_SPEAKER_1_NAME: ' Ivy ',
      GRADIUM_SPEAKER_2_NAME: 'Max',
    }).speakers,
    [
      { name: 'Ivy', voiceId: 'voice-one' },
      { name: 'Max', voiceId: 'voice-two' },
    ],
  );
});

test('overrides are independent of each other', () => {
  assert.deepEqual(
    gradiumConfigFromEnv({ ...BASE_ENV, GRADIUM_VOICE_ID_2: 'voice-two' }).speakers,
    [DEFAULT_SPEAKERS[0], { name: 'John', voiceId: 'voice-two' }],
  );
});

test('uses trimmed custom speaker names', () => {
  const config = gradiumConfigFromEnv({
    ...BASE_ENV,
    GRADIUM_SPEAKER_1_NAME: ' Ivy ',
    GRADIUM_SPEAKER_2_NAME: 'Max',
  });
  assert.deepEqual(
    config.speakers.map((speaker) => speaker.name),
    ['Ivy', 'Max'],
  );
});

test('rejects braces and duplicate speaker names', () => {
  assert.throws(
    () => gradiumConfigFromEnv({ ...BASE_ENV, GRADIUM_SPEAKER_1_NAME: '{Ivy}' }),
    /GRADIUM_SPEAKER_1_NAME/,
  );
  assert.throws(
    () =>
      gradiumConfigFromEnv({
        ...BASE_ENV,
        GRADIUM_SPEAKER_1_NAME: 'Max',
        GRADIUM_SPEAKER_2_NAME: 'Max',
      }),
    /must differ/,
  );
  assert.throws(
    () => gradiumConfigFromEnv({ ...BASE_ENV, GRADIUM_SPEAKER_2_NAME: 'Sydney' }),
    /must differ/,
  );
});

test('system prompt explains the {Name} tag format with the configured names', () => {
  const prompt = buildSystemPrompt('Ivy', 'Max');
  for (const expected of [
    'You are Ivy and Max,',
    'plan and brainstorm a voice AI agent',
    'Either of you can speak first',
    '{Ivy} Hi! {Max} Hello.',
    'Start every reply with a speaker tag',
    'Only use the names Ivy and Max in braces.',
    'Write numbers, percentages and units as words.',
  ]) {
    assert.ok(prompt.includes(expected), `prompt is missing ${expected}`);
  }
  assert.ok(!prompt.includes('Sydney') && !prompt.includes('John'));
});

// Pins the exact default prompt. The Go and Python recipes keep a
// byte-identical copy of lib/testdata/system-prompt.txt.
test('system prompt matches the golden file', () => {
  const golden = readFileSync(
    new URL('./testdata/system-prompt.txt', import.meta.url),
    'utf8',
  );
  assert.equal(buildSystemPrompt('Sydney', 'John'), golden);
});

test('greeting is tagged for both speakers', () => {
  assert.equal(
    buildGreeting('Sydney', 'John'),
    "{Sydney} Hi, I'm Sydney. {John} And I'm John. We help you plan and brainstorm voice agents. What would you like to build?",
  );
});
