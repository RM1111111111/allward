# ALLWARD — Integrations Plan (AI, food photos, wearables, banks)

> **Status (19 Dec 2026): ALLWARD AI and Apple Health / Health Connect are connected** (see `DEVELOPMENT_STATUS.md`). The rest are plans. This document explains how each one would work, what the founder has to set up, and the order we recommend. Nothing here is a working integration until it is built, tested and listed in `DEVELOPMENT_STATUS.md`.

Every integration follows the same rule: **the phone never holds a secret key.**

```
Phone app ──(signed-in user token)──► Supabase Edge Function ──(secret key)──► AI / WHOOP / bank provider
                                          │
                                          └─ checks permissions, limits, logs cost, validates the answer
```

The app only ever talks to our own server (Supabase). The server holds the keys in Supabase secrets, calls the outside service, checks the result, and sends back only what the user is allowed to see. If a key ever leaked from the app, anyone could run up bills or read data. This design prevents that.

---

## 1. ALLWARD AI (assistant, plans, weekly reports)

The full design is in `AI_SPEC.md`. In short:

- The AI tab sends the request to the `ai` Edge Function.
- The server reads **only** the features the user has allowed in *Settings → AI permissions*. These are already built and default to off. Journal and Templates are never sent.
- The model returns structured data (for example `{blocks:[…]}`), which the server checks against a schema.
- Anything that would change the user's data comes back as a **proposal card**: Approve, Edit or Reject. The AI never writes directly.
- Per-user daily limits and cost logging keep bills predictable.

**Provider.** Anthropic's Claude API. The model is set in server config, so it can change without an app update.

- **Default: Claude Opus 5.5** (`claude-opus-5-5`, $4 per million input tokens / $20 per million output tokens).
- Cheaper options are possible for simple, high-volume jobs, for example Claude Haiku 5.5 (`claude-haiku-5-5`, $0.10 / $0.50).
- Which model each feature uses is a **founder decision** to make after testing quality on real examples.
- These are list prices as of late 2026. Check the Anthropic pricing page before budgeting.

**What the founder sets up**
1. An Anthropic Console account (console.anthropic.com), with billing and a monthly spend limit.
2. A Supabase project for the backend.
3. The API key goes into Supabase secrets. **Never put it in the app, the repo, or chat.**

---

## 2. Photo calorie logging ("snap your meal")

How it would work for the user:

1. On the Nutrition screen they tap **Scan meal** and take or choose a photo. This uses the same camera and photo picker that Progress Photos already use.
2. The app shrinks the photo to about 1000 px and uploads it to the `ai` Edge Function's `nutrition_estimate` tool.
3. A vision model looks at the photo and returns a list, for example:
   `[{name:"grilled chicken breast", grams:[120,160], kcal:[200,265], protein_g:[37,49], confidence:"medium"}, …]`
4. The app shows an **editable review screen**. Every item is marked *Estimate*, portion sizes can be adjusted, wrong items can be removed and missing ones added.
5. Only when the user taps **Save** does it become a normal food log entry. It is saved through the same code as manual logging, so totals and statistics stay consistent.

**Honesty and safety rules**
- Values are always shown as **estimates**. A photo cannot reliably show oil, sauces or hidden ingredients, so the review step is required.
- No "good/bad food" language and no pushing restrictive targets, in line with the safety rules in `AI_SPEC.md`.
- The photo is **not kept** after the estimate unless the user chooses to attach it. Nutrition data is private by default.
- Better accuracy later: match the AI's item names against a food database (for example Open Food Facts or USDA FoodData Central) and use the database's per-100 g values. A barcode scanner is a natural companion feature.

**Rough cost**
- One meal photo is roughly 1,500–2,500 input tokens plus a few hundred output tokens.
- That is about **2–3 cents per scan on Opus 5.5**, and well under a cent on Haiku 5.5. These are rough estimates; we will measure real costs in testing.
- Free-plan scan limits (for example a few a day) keep costs controlled.

---

## 3. Health trackers: sleep score and recovery

ALLWARD already has Sleep and Recovery features that work from manual entries. Wearables would fill those in automatically. There are three routes.

### A. Phone health stores (best first step) — ✅ built Dec 2026, read-only
- **Apple Health (HealthKit)** on iPhone and **Health Connect** on Android.
- Many devices and apps already write sleep, heart rate, HRV, steps and workouts there, including Apple Watch, Oura, Garmin (via its app), Withings and others. One connection therefore covers a lot of devices.
- **No server or partner approval needed.** The data stays on the phone and the user grants permission per data type.
- **Needs a development build**, not Expo Go, because HealthKit is native code. Built with `@kingstinct/react-native-healthkit` and `react-native-health-connect`, each with its config plugin. Reads sleep, resting heart rate, HRV, steps, workouts, and daily food and water totals (last 30 days). Kept on the phone only.
- **Google Play:** apps that read Health Connect must complete the health apps declaration in the Play Console before release (approval can take about a week, then a few more days to take effect).
- Apple requires a clear privacy explanation and reviews health apps carefully. Health data must never be used for advertising.
- **Checked 24 Dec 2026: what each device puts into Apple Health** (each user turns this on in the device's own app):
  - **WHOOP:** sleep, workouts, heart rate, resting heart rate, respiratory rate, blood oxygen. Not HRV, Recovery or Strain scores, and no food data (WHOOP has none).
  - **Garmin Connect:** sleep, steps, heart rate, workouts, water, weight. Food data not confirmed.
  - **Fitbit:** since August 2026 the Google Health app (which replaced the Fitbit app in May 2026) syncs sleep, steps, heart rate, workouts and vitals to Apple Health. Food data not confirmed.
  - Sleep arrives in less detail than in the device's own app (for WHOOP, asleep/awake rather than its stages).
- **Food and water (built 25 Dec 2026, read-only):** daily totals of calories, protein, carbs, fat and water from Apple Health (dietary energy, protein, carbohydrates, total fat, water) and Health Connect (Nutrition and Hydration records). Food logging apps such as MyFitnessPal and Cronometer write these there. On the Nutrition screen, Home widget and Track, they fill in days with no food (or no water) logged in ALLWARD; anything logged in ALLWARD for a day replaces them, so nothing is counted twice. They stay in the phone-only health store, are never copied into the user's own food log, never backed up and never sent to ALLWARD AI. **Not built:** writing ALLWARD's food log into Apple Health / Health Connect (the app promises it never writes; that needs the founder's decision and new wording).

### B. Direct cloud APIs (for devices that don't share fully with the phone)
| Device | How | Notes |
|---|---|---|
| **WHOOP** | WHOOP Developer Platform: OAuth sign-in, then the server calls its API for **recovery score, HRV, resting HR, sleep performance and stages, strain** (no food data) | Register an app at WHOOP's developer site (needs a WHOOP membership). Starts as a sandbox limited to 10 connected members. Token exchange happens **on our server**. Webhooks can push new data. |
| **Fitbit** | **Google Health API** (OAuth through Google) for sleep with stages, and food logs (`nutrition-log`, added May 2026) | The old Fitbit Web API was switched off on 2 Nov 2026, so the Google Health API is the only direct route. Needs a Google Cloud project; every user signs in with Google. |
| **Oura** | Oura API v2 (OAuth) for readiness, sleep and HRV | Also syncs into Apple Health / Health Connect. |
| **Garmin** | Garmin Connect Developer Program (Health API) for sleep and daily health metrics | Business application and approval required, which needs a registered company. Reports in late 2026 say new applications were paused, then reopened with paid tiers: check Garmin's portal before planning on it. Garmin attribution required wherever its data is shown. |

### C. Aggregator (one integration, many devices)
- Services such as **Terra** or **Rook** connect WHOOP, Fitbit, Garmin, Oura, Polar and others through one API and webhook.
- This saves months of work but has a monthly fee per connected user, so check pricing.
- It is a sensible choice once enough users ask for several devices.

### What ALLWARD does with the data
- Imported nights become Sleep entries, marked with their source (for example "from WHOOP"). The user's own manual entries still win.
- Recovery readiness can use HRV and resting heart rate trends against the user's own baseline, alongside the training load ALLWARD already tracks.
- Device scores such as WHOOP Recovery are shown **as the device's own score**. We don't copy or re-badge their algorithms.
- Disconnecting stops syncing. The user chooses whether imported data is kept or deleted.
- No medical claims: "readiness" is guidance, not a diagnosis.

**Recommended order:** Apple Health and Health Connect first, then WHOOP direct (popular with athletes, good API), then an aggregator if demand grows.

---

## 4. Bank accounts (Finances)

- Read-only bank connections go through a licensed **open-banking intermediary**. ALLWARD never sees bank passwords.
  - **Australia:** the Consumer Data Right (CDR), through an accredited provider such as **Basiq**. ALLWARD would act as their CDR representative.
  - **UK/EU:** TrueLayer or similar.
  - **US/Canada:** Plaid.
- **How it works:**
  1. The user taps Connect bank and goes through the provider's own consent screen.
  2. The provider gives our **server** a token.
  3. The server fetches transactions.
  4. The app shows them as suggested entries, which the user confirms or auto-categorises.
- **Read-only:** ALLWARD will never move money.
- **Compliance is the main cost, not code.** This needs:
  - a provider contract and a privacy policy update;
  - CDR obligations (consent records, data deletion, complaint handling);
  - likely a legal review.
  
  **Do not launch this until that is done.** Until then, manual entry and CSV import are the honest options.
- Financial data stays private by default and is never sent to the AI unless the user allows Finances in AI permissions.

---

## 5. Suggested rollout

| Step | What | Needs from founder |
|---|---|---|
| 1 | Supabase backend live (accounts, sync, Edge Functions) | Supabase project |
| 2 | ALLWARD AI: assistant, plan my day, weekly report | Anthropic Console account + spend limit |
| 3 | Photo calorie logging | (same as step 2) |
| 4 | Apple Health / Health Connect sleep and workouts | Development build via EAS; Apple Developer account for TestFlight |
| 5 | WHOOP connection | WHOOP developer app registration |
| 6 | Bank connections | Provider contract + legal/compliance review |

Each step ships only after its tests pass (`TEST_PLAN.md`) and its privacy wording is updated.
