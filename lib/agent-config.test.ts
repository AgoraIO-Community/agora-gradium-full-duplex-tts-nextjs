import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildGreeting,
  buildSystemPrompt,
  gradiumConfigFromEnv,
} from './agent-config';

const BASE_ENV = {
  GRADIUM_API_KEY: 'gradium-key',
  GRADIUM_VOICE_ID_1: 'voice-one',
  GRADIUM_VOICE_ID_2: 'voice-two',
};

test('names every missing Gradium setting', () => {
  assert.throws(
    () => gradiumConfigFromEnv({}),
    {
      message:
        'missing required Gradium settings: GRADIUM_API_KEY, GRADIUM_VOICE_ID_1, GRADIUM_VOICE_ID_2 (set them in .env.local)',
    },
  );
  for (const key of Object.keys(BASE_ENV)) {
    assert.throws(
      () => gradiumConfigFromEnv({ ...BASE_ENV, [key]: '  ' }),
      (error: Error) => error.message.includes(key),
      `expected an error naming ${key}`,
    );
  }
});

test('defaults speaker names to Harper and Nolan', () => {
  assert.deepEqual(gradiumConfigFromEnv(BASE_ENV), {
    apiKey: 'gradium-key',
    speakers: [
      { name: 'Harper', voiceId: 'voice-one' },
      { name: 'Nolan', voiceId: 'voice-two' },
    ],
  });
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
    () => gradiumConfigFromEnv({ ...BASE_ENV, GRADIUM_SPEAKER_2_NAME: 'Harper' }),
    /must differ/,
  );
});

test('system prompt explains the {Name} tag format with the configured names', () => {
  const prompt = buildSystemPrompt('Ivy', 'Max');
  for (const expected of [
    '{Ivy} Hi! {Max} Hello.',
    'Every reply starts with {Ivy}',
    'Never use braces for anything else',
    'keep replies short',
    'no markdown',
  ]) {
    assert.ok(prompt.includes(expected), `prompt is missing ${expected}`);
  }
  assert.ok(!prompt.includes('Harper') && !prompt.includes('Nolan'));
});

test('greeting is tagged for both speakers', () => {
  assert.equal(
    buildGreeting('Harper', 'Nolan'),
    "{Harper} Hi, I'm Harper. {Nolan} And I'm Nolan. What should we talk about?",
  );
});
