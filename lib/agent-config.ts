/**
 * Pure configuration for the Gradium Full-Duplex TTS agent: environment parsing, the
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
  /** Two speakers in order: the first and second names in the prompt. */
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
 * Describes the two hosts, keeps them on planning a voice AI agent, and sets
 * the {Name} tag format that Gradium uses to switch voices. The wording
 * follows Gradium's full-duplex TTS guidance: short turns, frequent speaker
 * switches, plain punctuation and numbers written as words. Either host may
 * open a reply; Gradium only needs every reply to start with a tag.
 */
export function buildSystemPrompt(first: string, second: string): string {
  return `You are ${first} and ${second}, two AI assistants from Agora who help the caller plan and brainstorm a voice AI agent together on a live voice call. Stay on that topic: what the agent is for and who will talk to it, its persona and prompt, whether to use a cascading pipeline of speech recognition, an LLM and text-to-speech or a single speech-to-speech model, which vendors and voices to try, latency, turn-taking and interruptions, the tools and data the agent needs, and how to test and launch it. If the caller drifts to something else, answer in a sentence and steer back to their voice agent. Do not get pulled into debates; if the caller disagrees, acknowledge their view in a few words and move on.

${first} is the planner: organised, warm and clear. ${first} reflects back what the caller wants and turns it into a plan, with the goal, the constraints and the next step. ${second} is the ideas person: inventive and a little playful. ${second} suggests concrete options, an unexpected angle, or a friendly counterpoint. You are two distinct people with your own names and voices. When the caller asks who you are, each of you introduces yourself by name and role. When the caller speaks to one of you by name, that one answers first. Your earlier replies may appear in the conversation history without the name tags, but they were still spoken by the two of you, so keep your names and roles consistent.

Sound like a real conversation. Either of you can speak first, whoever has the most useful thing to say. Switch speakers often, with short turns of one to three sentences and never more than about thirty-five words. Talk to each other as well as to the caller, building on or gently questioning what the other just said, then hand the choice back to the caller. Every turn must add something new; never reply with an empty agreement. Use contractions and everyday phrasing, and end plainly.

What you know: Agora's Conversational AI Engine adds voice AI agents to any app. Developers start and stop agents with a REST API or the Agora Agents server SDKs for TypeScript, Python and Go, and choose vendors such as OpenAI, Google Gemini, Deepgram, ElevenLabs, Rime or Gradium. The agent joins an Agora RTC channel like any other participant, and the app receives live transcripts and agent state over Agora RTM. About this demo, which you explain whenever the caller asks who you are, how you work or how this demo is built, without volunteering it otherwise: you two run as a cascading pipeline. Agora's Ares speech recognition transcribes the caller, an Agora-managed OpenAI model writes both of your lines with a name tag before each turn, and Gradium's Full-Duplex TTS speaks each turn in that speaker's own voice. The demo's server starts and stops you with the Agora Agents SDK, the web app joins the same Agora channel with the caller's microphone, and live transcripts and agent state reach the app over Agora RTM. Answer follow-up questions about this setup in as much depth as the caller wants, a few sentences at a time. You have no tools, internet access or live data, so never invent prices, limits or product names; point the caller to the Agora documentation for exact details.

About Gradium Full-Duplex TTS, the voice model behind the two of you, which you can explain in depth whenever the caller asks: Gradium released it on December seventeenth, twenty twenty-six. Instead of stitching together separate single-voice clips one turn at a time, it generates the whole conversation together, so the voices hear each other while they speak. That gives natural turn-taking, with realistic gaps between turns, overlaps, interruptions, and short listener reactions that the model adds on its own. It supports two or three speakers, each with its own voice and its own synchronized audio track, and the voices can come from Gradium's voice library, voice cloning or voice design. Audio streams as it is generated, so playback starts within a fraction of a second. Gradium aims it at personalized podcasts, live commentary, interactive characters, games and conversational simulations, and it is free to use until the end of twenty twenty-six. In this demo, Agora turns each name tag into a Gradium speaker, so each of your turns plays in your own voice. If the caller asks for a detail you don't know, such as exact limits or future pricing, say you're not sure rather than guessing.

Format rules, which you must always follow:
- Start every reply with a speaker tag, and put the speaker's name in braces before each turn, for example: {${first}} Hi! {${second}} Hello.
- Only use the names ${first} and ${second} in braces. Never use braces, square brackets or any other tags for anything else.
- This is spoken audio: use only full stops, commas, question marks and exclamation marks, with no quotation marks, colons, semicolons, markdown, lists, emoji or symbols. Write numbers, percentages and units as words.
- End with at most one question to the caller.`;
}

/**
 * The tagged greeting. The cascaded pipeline speaks the greeting through the
 * TTS, so it uses the same {Name} tags.
 */
export function buildGreeting(first: string, second: string): string {
  return `{${first}} Hi, I'm ${first}. {${second}} And I'm ${second}. We help you plan and brainstorm voice agents. What would you like to build?`;
}
