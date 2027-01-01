// ALLWARD — ai-tools Edge Function (ALLWARD AI tools)
//
// One request = one task: study summary, quiz, flashcards, practice exam,
// marking an answer, estimating food from a photo, or the weekly review. Each
// uses one message from the person's daily allowance, the same as a chat
// message. A failed, refused or unusable answer gives the message back.
//
// Security and privacy:
// * Signed-in users only; usage is charged to the verified token's user id.
// * The AI key is a Supabase secret and never reaches the app.
// * Documents, notes and photos are untrusted. They go to the model as their
//   own document or image blocks, the model gets no tools, its answer must fit
//   a fixed JSON shape, and that answer is checked again before it's returned
//   (see _shared/ai-tools-core.ts).
// * Nothing is stored: the material is passed to the AI provider for this one
//   request. Only counts (messages and tokens per day) are recorded.
// * Large documents are measured first (token counting, not billed) and
//   refused above MAX_INPUT_TOKENS, so one upload can't run up a big bill.
import { withSupabase } from 'npm:@supabase/server@1.10.0';
import {
  buildToolContent, MAX_INPUT_TOKENS, readToolOutput, TOOL_EFFORT, TOOL_MAX_TOKENS, TOOL_SCHEMAS, TOOL_SYSTEM, validateToolRequest,
} from '../_shared/ai-tools-core.ts';
import { claude, MODEL, withAllowance } from '../_shared/claude.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'method_not_allowed' }, { status: 405 });
    const userId = ctx.userClaims?.id;
    if (!userId) return Response.json({ error: 'not_signed_in' }, { status: 401 });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: 'invalid_request' }, { status: 400 });
    }
    const checked = validateToolRequest(body);
    if (!checked.ok) return Response.json({ error: checked.error }, { status: checked.error === 'file_too_large' || checked.error === 'material_too_long' ? 413 : 400 });
    const request = checked.value;

    const anthropic = claude();
    if (!anthropic) {
      console.error('ai-tools: AI provider not configured');
      return Response.json({ error: 'ai_not_configured' }, { status: 503 });
    }

    const system = TOOL_SYSTEM[request.task];
    const messages = [{ role: 'user' as const, content: buildToolContent(request) }];

    // Measure files and long notes before charging anything.
    if (request.file || request.text.length > 20_000) {
      try {
        const counted = await anthropic.messages.countTokens({ model: MODEL, system, messages });
        if (counted.input_tokens > MAX_INPUT_TOKENS) return Response.json({ error: 'material_too_long' }, { status: 413 });
      } catch {
        // A document Claude can't open (encrypted, damaged, too many pages).
        return Response.json({ error: 'material_unreadable' }, { status: 422 });
      }
    }

    return withAllowance(ctx.supabaseAdmin, userId, 'ai-tools', async () => {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: TOOL_MAX_TOKENS[request.task],
        system,
        output_config: { effort: TOOL_EFFORT[request.task], format: { type: 'json_schema', schema: TOOL_SCHEMAS[request.task] } },
        messages,
      });
      const usage = { input: response.usage.input_tokens, output: response.usage.output_tokens };
      if (response.stop_reason === 'refusal') return { ok: false, status: 422, error: 'refused', ...usage };
      const text = response.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('');
      let raw: unknown = null;
      try {
        raw = JSON.parse(text);
      } catch {
        raw = null;
      }
      const output = readToolOutput(request.task, raw, request);
      if (!output) return { ok: false, status: 422, error: 'empty_reply', ...usage };
      return { ok: true, body: { task: output.task, result: output.result, truncated: response.stop_reason === 'max_tokens' }, ...usage };
    });
  }),
};
