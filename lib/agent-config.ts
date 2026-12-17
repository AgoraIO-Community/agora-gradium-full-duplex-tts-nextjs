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

/**
 * Default co-hosts. Voice IDs are public identifiers, not secrets, so they are
 * hard-coded here and can be overridden with GRADIUM_VOICE_ID_1/2 and
 * GRADIUM_SPEAKER_1_NAME/2_NAME.
 */
export const DEFAULT_SPEAKER_1_NAME = 'Sydney';
/** Flagship, feminine, en-US, joyful and airy. */
export const DEFAULT_SPEAKER_1_VOICE_ID = 'jtEKaLYNn6iif5PR';
export const DEFAULT_SPEAKER_2_NAME = 'John';
/** Flagship, masculine, en-US, warm low radio-broadcaster. */
export const DEFAULT_SPEAKER_2_VOICE_ID = 'KWJiFWu2O9nMPYcR';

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
 * Reads the Gradium key and picks the two speakers.
 *
 * This function is the one place that decides which voices the agent uses.
 * To pick voices another way (a per-user choice, a database lookup, a UI
 * picker), replace the speaker selection below: the SDK just takes a
 * `speakers` list, each entry with a name and a Gradium voice ID.
 *
 * Only GRADIUM_API_KEY is required. Empty or whitespace-only values count as
 * unset, so a blank line in .env.local falls back to the default.
 */
export function gradiumConfigFromEnv(env: Env): GradiumConfig {
  const read = (name: string, fallback = '') => (env[name] ?? '').trim() || fallback;
  const apiKey = read('GRADIUM_API_KEY');
  if (!apiKey) {
    throw new Error(
      'missing required Gradium settings: GRADIUM_API_KEY (set it in .env.local)',
    );
  }

  const name1 = read('GRADIUM_SPEAKER_1_NAME', DEFAULT_SPEAKER_1_NAME);
  const name2 = read('GRADIUM_SPEAKER_2_NAME', DEFAULT_SPEAKER_2_NAME);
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
      { name: name1, voiceId: read('GRADIUM_VOICE_ID_1', DEFAULT_SPEAKER_1_VOICE_ID) },
      { name: name2, voiceId: read('GRADIUM_VOICE_ID_2', DEFAULT_SPEAKER_2_VOICE_ID) },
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
