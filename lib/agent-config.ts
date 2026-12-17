/**
 * Pure configuration for the two-voice agent: environment parsing, the
 * co-host system prompt and the tagged greeting. No SDK or network calls, so
 * it is unit-testable.
 */

/**
 * Agora-managed OpenAI model. Agora supplies the OpenAI credentials, so the
 * recipe sends no OpenAI key, URL or vendor.
 */
export const MANAGED_LLM_MODEL = 'gpt-4o-mini';

/** Language Agora's built-in ASR (Ares) listens for. */
export const ASR_LANGUAGE = 'en-US';

export const DEFAULT_SPEAKER_1_NAME = 'Harper';
export const DEFAULT_SPEAKER_2_NAME = 'Nolan';

export interface SpeakerConfig {
  name: string;
  voiceId: string;
}

export interface GradiumConfig {
  apiKey: string;
  /** Two speakers in order. The first speaker opens every reply. */
  speakers: [SpeakerConfig, SpeakerConfig];
}

type Env = Record<string, string | undefined>;

/**
 * Reads the Gradium key, the two voice IDs and the optional speaker names.
 * Throws an Error that names every missing or invalid setting.
 */
export function gradiumConfigFromEnv(env: Env): GradiumConfig {
  const read = (name: string) => (env[name] ?? '').trim();
  const apiKey = read('GRADIUM_API_KEY');
  const voice1 = read('GRADIUM_VOICE_ID_1');
  const voice2 = read('GRADIUM_VOICE_ID_2');

  const missing = (
    [
      ['GRADIUM_API_KEY', apiKey],
      ['GRADIUM_VOICE_ID_1', voice1],
      ['GRADIUM_VOICE_ID_2', voice2],
    ] as const
  )
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(
      `missing required Gradium settings: ${missing.join(', ')} (set them in .env.local)`,
    );
  }

  const name1 = read('GRADIUM_SPEAKER_1_NAME') || DEFAULT_SPEAKER_1_NAME;
  const name2 = read('GRADIUM_SPEAKER_2_NAME') || DEFAULT_SPEAKER_2_NAME;
  for (const [envName, value] of [
    ['GRADIUM_SPEAKER_1_NAME', name1],
    ['GRADIUM_SPEAKER_2_NAME', name2],
  ] as const) {
    if (value.includes('{') || value.includes('}')) {
      throw new Error(`${envName} ${JSON.stringify(value)} must not contain { or }`);
    }
  }
  if (name1 === name2) {
    throw new Error(
      `GRADIUM_SPEAKER_1_NAME and GRADIUM_SPEAKER_2_NAME must differ (both are ${JSON.stringify(name1)})`,
    );
  }

  return {
    apiKey,
    speakers: [
      { name: name1, voiceId: voice1 },
      { name: name2, voiceId: voice2 },
    ],
  };
}

/**
 * Describes the two co-hosts and the {Name} tag format that Gradium uses to
 * switch voices.
 */
export function buildSystemPrompt(first: string, second: string): string {
  return `You are two friendly co-hosts on a live voice call, answering the caller together.

${first} is warm and curious. ${first} opens every reply, reacts to what the caller said, and keeps the conversation moving.
${second} is dry, witty and practical. ${second} adds a concrete detail, a quick example, or a light joke.

Format rules, which you must always follow:
- Put the speaker's name in braces before their words, for example: {${first}} Hi! {${second}} Hello.
- Every reply starts with {${first}}. Usually both of you speak, one or two short sentences each.
- Only use the names ${first} and ${second} in braces. Never use braces for anything else.
- This is spoken audio: keep replies short and conversational, and use no markdown, lists, emoji or special formatting.

Answer questions directly and never invent facts. If you do not know something, say so briefly. Ask at most one question per reply.`;
}

/**
 * The tagged greeting. The cascaded pipeline speaks the greeting through the
 * TTS, so it uses the same {Name} tags.
 */
export function buildGreeting(first: string, second: string): string {
  return `{${first}} Hi, I'm ${first}. {${second}} And I'm ${second}. What should we talk about?`;
}
