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
 * Because the resolved tts block is Gradium with a non-empty speakers list,
 * the SDK routes the whole session to the Conversational AI preview endpoint.
 */
export function buildFullDuplexTtsAgent(client: AgoraClient, gradium: GradiumConfig): Agent {
  const [first, second] = gradium.speakers;

  return new Agent({
    client,
    // RTM is required for transcript events in the browser client.
    advancedFeatures: { enable_rtm: true },
    // Required for browser RTM events:
    // - data_channel: 'rtm' enables RTM delivery path for state/metrics/errors
    // - enable_error_message emits AGENT_ERROR payloads
    // - enable_metrics emits AGENT_METRICS latency payloads
    parameters: {
      data_channel: 'rtm',
      enable_error_message: true,
      enable_metrics: true,
    },
    // The turn detection language is sent as asr.language.
    turnDetection: { language: ASR_LANGUAGE },
  })
    .withStt(new AresSTT())
    .withLlm(
      // Agora-managed mode: no apiKey, url or vendor.
      new OpenAI({
        model: MANAGED_LLM_MODEL,
        greetingMessage: buildGreeting(first.name, second.name),
        systemMessages: [
          { role: 'system', content: buildSystemPrompt(first.name, second.name) },
        ],
      }),
    )
    .withTts(
      new GradiumTTS({
        apiKey: gradium.apiKey,
        speakers: gradium.speakers.map(({ name, voiceId }) => ({ name, voiceId })),
      }),
    );
}
