# ALLWARD AI — Specification

ALLWARD AI is an **intelligent interface to the user's authorised data**, not just a chatbot. Phase 5. Not yet implemented, except the **permission settings** (built in Phase 1) and the **deterministic availability engine** it will rely on.

## What is built (Dec 2026)
- **Chat** in the AI tab → Supabase Edge Function `supabase/functions/ai-chat` → Claude Haiku 5.5 (`claude-haiku-5-5`, effort `low`, max 1,500 output tokens) with the official `@anthropic-ai/sdk`. Settings are Supabase secrets: `ANTHROPIC_API_KEY` (required), `AI_PROVIDER` (only `anthropic` is built), `AI_MODEL`, `AI_EFFORT`.
- **Core rules** in `supabase/functions/_shared/ai-core.ts` (no imports, shared with Jest): request validation, history trimming (12 messages, 2,000 characters a message), a 6,000-character data summary, the fixed system prompt, the `<allward_data>` wrapper and reply reading (refusals reported, Markdown removed).
- **Data summary** built on the phone in `src/features/ai/context.ts` from features the person allowed. Names, dates and totals only.
- **Limits** in the database: `ai_plan_limits` (free 10 / trial 100 / premium 100 a day, UTC day) and `ai_usage`, through `ai_consume` / `ai_finish` (server only) and `ai_quota` (the person's own count).
- **Not built yet:** the tools below (structured outputs, proposals you approve, documents, quizzes, marking, food photos, weekly report) and other provider adapters.
- **Cost estimate (Haiku 5.5, $0.10 / $0.50 per million tokens in/out):** a typical message is about 3,000–5,000 tokens in and 300–600 out, so roughly US$0.0005–0.0008. A free user at the full 10 messages a day costs under US$0.01 a day.

## Architecture
```
App ──► Supabase Edge Function `ai` (auth required, rate-limited)
          ├─ 1. Classify the request → choose a TOOL
          ├─ 2. Context builder: fetch ONLY the fields that tool needs,
          │      ONLY from features the user has allowed in AI permissions
          ├─ 3. Provider adapter (Anthropic / OpenAI / …) — keys live only on the server
          ├─ 4. Structured output → validate against a JSON schema (zod)
          ├─ 5. Domain validation (e.g. the scheduler re-checks every slot with the availability engine)
          └─ 6. Store as `ai_proposals` (status: proposed) + log usage and cost
App ◄── proposal card → user Approves / Edits / Rejects → apply via normal store actions → confirm exactly what changed
```
- **Provider-independent:** one `generate(tool, input, schema)` interface. Adapters per provider. The model name lives in config.
- **Never trusted to write:** the AI produces *proposals*. Only approved proposals are applied, through the same validated code paths the user's own edits use, so the AI can never bypass RLS or validation.

## Tools
| Tool | Input (minimum) | Output schema | Writes? |
|---|---|---|---|
| plan_day / plan_week | free intervals (from engine), tasks with estimates & deadlines, habits due, protected free time, preferences | `{blocks:[{title,start,end,kind,reason}]}` | proposal |
| find_free_time | free intervals | explanation only | no |
| athlete_schedule | free intervals per day, training/match load, recovery prefs, exam dates | blocks + rationale | proposal |
| revision_plan | exams, subjects, weak topics, free intervals | sessions | proposal |
| quiz_from_document | document chunks (retrieved) | `{questions:[{type,stem,options?,answer,explanation,source_chunk}]}` | creates quiz on approval |
| practice_exam | chunks, syllabus, length | paper + marking guide | proposal |
| mark_answer | question, rubric, answer | `{score,max,feedback,model_answer}` labelled "AI feedback — not an official mark" | no |
| flashcards | chunks | `{cards:[{front,back,source_chunk}]}` | proposal |
| summarise_document | chunks | sections | no |
| goal_breakdown | goal | milestones + tasks | proposal |
| habit_insights / gym_summary / spending_summary / business_summary | aggregated stats only (no raw journal or transactions unless allowed) | text + numbers | no |
| nutrition_estimate | photo | items with ranges, `is_estimate=true`, editable | proposal |
| weekly_review | weekly aggregates | report | no |

## Scheduling rules (with the availability engine)
1. The deterministic engine computes free intervals (sleep, meals, buffers, fixed events and past time excluded).
2. The AI may place activities **only** inside those intervals; the server rejects any block that overlaps.
3. The protected daily free time (`schedule.protectedFreeMin`) and sleep window are never consumed.
4. Don't fill every minute; leave recovery after high-load training.
5. If there isn't enough time, say so, show the shortfall and offer options (shorter sessions, another day, drop a flexible item). Never invent time.
6. Supports training days, rest days, game days, exam season, busy weeks, moved matches and missed sessions (re-plan from the moment the session is missed).

## Permissions & privacy
- Per-feature AI permissions (`user_preferences.ai_permissions`) default to **off**. Built and stored today (Settings → AI permissions).
- Journal and Templates are never readable by AI (`aiReadable: false`).
- Sensitive categories are flagged in the UI and only sent when allowed *and* needed by the tool.
- **Uploaded documents are untrusted content.** They're wrapped as data in prompts, with system instructions saying to ignore instructions inside documents. Tool outputs are schema-validated, and documents can never change permissions or call other tools.
- Files: type allowlist (PDF, DOCX, TXT, images), size limit (provisionally 20 MB), virus/malware scan before processing, private storage bucket per user.

## Limits & cost
Per-user daily request and token limits by plan (`LIMITS` in `services/entitlements.ts`), a per-IP rate limit at the edge, cost logged per request in `ai_usage`, and global spending alerts. On failure the user sees a clear error and can retry. Never a fake answer.

## Safety
No medical diagnosis or clearance. Nutrition values are labelled estimates and are editable. No encouragement of restrictive eating, unsafe training or sleep deprivation; requests heading that way get a supportive refusal and a pointer to appropriate help. Age-appropriate behaviour for under-18 users.

## Tests required before release
Schema validation of every tool output · scheduler never overlaps engine-busy time (property tests) · prompt-injection fixtures in documents · permission gating (data from a disallowed feature never appears in the context) · rate-limit behaviour · failed-provider behaviour.
