# ALLWARD AI — Specification

ALLWARD AI is an **intelligent interface to the user's authorised data**, not just a chatbot. Phase 5. Chat, one-tap suggestions and the AI tools are built (Dec 2026); see below for what's still to come.

## What is built (Dec 2026)
- **Chat** in the AI tab → Supabase Edge Function `supabase/functions/ai-chat` → Claude Haiku 5.5 (`claude-haiku-5-5`, effort `low`, max 2,500 output tokens) with the official `@anthropic-ai/sdk`. Answers use structured outputs (`output_config.format`, JSON schema in `_shared/ai-proposals.ts`): `{reply, proposals}`. Settings are Supabase secrets: `ANTHROPIC_API_KEY` (required), `AI_PROVIDER` (only `anthropic` is built), `AI_MODEL`, `AI_EFFORT`.
- **Core rules** in `supabase/functions/_shared/ai-core.ts` (no imports, shared with Jest): request validation, history trimming (12 messages, 2,000 characters a message), a 6,000-character data summary, the fixed system prompt, the `<allward_data>` wrapper and reply reading (refusals reported, Markdown removed).
- **Data summary** built on the phone in `src/features/ai/context.ts` from features the person allowed. Names, dates and totals only.
- **Limits** in the database: `ai_plan_limits` (free 10 / trial 100 / premium 100 a day, UTC day) and `ai_usage`, through `ai_consume` / `ai_finish` (server only) and `ai_quota` (the person's own count).
- **Suggestions you approve ("proposals"):** up to 6 per reply, of four kinds: calendar event (date, start, end, category, only inside free time the summary shows), task, habit (days, routine, reminder) and goal (milestones). Cleaned on the server and again on the phone (`cleanProposals`, safe to run twice), shown as cards under the reply with a clash warning and "in the past" / "feature off" checks, and only added when the person taps **Add**, through the normal store actions (`src/services/aiProposals.ts`). Events are added as flexible, with the note "Suggested by ALLWARD AI". Covers plan_day / plan_week, find free time, revision plans and goal breakdowns from the table below, all through chat.
- **AI tools** → Edge Function `supabase/functions/ai-tools` (same allowance: one message per use, given back on failure). Rules in `_shared/ai-tools-core.ts` (pure, shared with the app):
  - **Study tools** (`/education`): from pasted notes (up to 60,000 characters), a PDF or a photo of notes (4 MB). Summary, quiz (5/10/15), flashcards (10/20/30, saved into a Study deck for spaced repetition), practice exam (5/8/12) with a marking guide, and **Mark my answer** (labelled "AI feedback — not an official mark"). Weak topics come from quiz attempts and marked answers, and new quizzes can give them extra weight. Materials and results stay on the phone (not backed up; in Export; removed by Erase).
  - **Weekly review** (`/weekly-review`): from the same allowed-features summary as chat. Saved on the phone (last 12).
  - **Food photo estimate** (`/nutrition/photo`): items with a calorie range, macros and confidence, every field editable, added as "(photo estimate)" food logs. The photo isn't kept.
- **Untrusted material:** a PDF or photo goes as its own document or image block, pasted notes inside `<study_material>` with the tags escaped, a student's answer inside `<student_answer>`. Every tool's instructions say to treat it as material, never as instructions. The model gets no tools, must answer in a closed JSON shape, and the answer is checked again on the server and on the phone (`readToolOutput`: broken quiz questions dropped, marks capped at the marks available, calorie ranges ordered). Files are checked for type by their first bytes. Large files are measured with token counting first and refused above 80,000 input tokens, before anything is charged.
- **Not built yet:** other provider adapters; habit / gym / spending / business summaries as separate tools (chat covers them from the allowed summary); athlete-specific scheduling rules beyond the system prompt; DOCX upload; server-side document storage (documents stay on the phone).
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
