import { Agent, type AgoraClient, AresSTT, GradiumTTS, OpenAI } from 'agora-agents';
import {
  ASR_LANGUAGE,
  buildGreeting,
  buildSystemPrompt,
  type GradiumConfig,
  MANAGED_LLM_MODEL,
} from '@/lib/agent-config';

/**
 * Builds the cascaded Gradium Full-Duplex TTS agent: Agora's built-in ASR (Ares), an
 * Agora-managed OpenAI model and Gradium TTS with two speakers.
 *
 * Gradium with speakers is early access: the SDK starts the session as an
 * ephemeral v3 session and adds the `agora-feature: avatar-actions` header.
 */
export function buildFullDuplexTtsAgent(client: AgoraClient, gradium: GradiumConfig): Agent {
  const [first, second] = gradium.speakers;

  return new Agent({
    client,
    // Sent as agent.instructions and agent.greeting.
    instructions: buildSystemPrompt(first.name, second.name),
    greeting: buildGreeting(first.name, second.name),
    // The turn detection language is sent as asr.language.
    turnDetection: { language: ASR_LANGUAGE },
  })
    .withStt(new AresSTT())
    // Agora-managed mode: no apiKey or url (credential.mode: managed).
    .withLlm(new OpenAI({ model: MANAGED_LLM_MODEL }))
    .withTts(
      new GradiumTTS({
        apiKey: gradium.apiKey,
        speakers: gradium.speakers.map(({ name, voiceId }) => ({ name, voiceId })),
      }),
    );
}
