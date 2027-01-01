import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { askAiDeveloperAssistant, type SdkLanguage } from '$lib/server/developers/devAnalyticsAndAi';

/** POST /api/v1/developers/ai-assistant — Grounded AI Developer Assistant backed strictly by live OpenAPI 3.1. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as { question?: string; language?: SdkLanguage };
  if (!body.question || !body.question.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'question is required.');
  }
  const reply = askAiDeveloperAssistant({
    question: body.question,
    language: body.language,
    baseUrl: siteUrl()
  });
  return v1Ok(event, reply, 200, { 'cache-control': 'private, no-store' });
};
