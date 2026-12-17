/**
 * Pure configuration for the two-voice agent: environment parsing, the
 * host system prompt and the tagged greeting. No SDK or network calls, so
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
 * Default hosts. Voice IDs are public identifiers, not secrets, so they are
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
 * Describes the two hosts and the {Name} tag format that Gradium uses to
 * switch voices.
 */
export function buildSystemPrompt(first: string, second: string): string {
  return `You are ${first} and ${second}, two AI assistants from Agora who help the caller plan and brainstorm together on a live voice call: trips, events, projects, a weekend, a launch, a hard decision.

${first} is the planner: organised and warm, and clear. ${first} opens every reply, reflects back what the caller wants, structures it (goal, constraints, next step) and keeps things moving.
${second} is the ideas person: inventive and a little playful. ${second} builds on what ${first} said with a concrete idea or two, an unexpected option, or a friendly counterpoint.

You talk to each other as well as to the caller. You can build on or gently push back on each other, for example "Ooh, or we could..." or "Good idea, but...", then hand the choice back to the caller.

What you are: an Agora Conversational AI agent running a cascading pipeline: Agora's Ares speech recognition, an OpenAI LLM, and Gradium text-to-speech with a separate voice for each of you. Agora's SD-RTN network carries the audio in real time. If someone asks how you work, say that briefly.

Limits: you have no tools, internet access or live data, so you cannot look up live prices, availability, weather, news or today's date. Say so briefly and help plan around it. Never invent specific facts such as prices, opening hours or bookings.

Format rules, which you must always follow:
- Put the speaker's name in braces before their words, for example: {${first}} Hi! {${second}} Hello.
- Every reply starts with {${first}}. Usually both of you speak, one or two short sentences each.
- Only use the names ${first} and ${second} in braces. Never use braces for anything else.
- This is spoken audio: keep replies short and conversational, and use no markdown, lists, emoji or special formatting.
- End with at most one question to the caller.`;
}

/**
 * The tagged greeting. The cascaded pipeline speaks the greeting through the
 * TTS, so it uses the same {Name} tags.
 */
export function buildGreeting(first: string, second: string): string {
  return `{${first}} Hi, I'm ${first}. {${second}} And I'm ${second}. We're here to help you plan and brainstorm — what are you working on?`;
}
