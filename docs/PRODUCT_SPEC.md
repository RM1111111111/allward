# ALLWARD — Product Specification

> **Source of truth.** This document captures the approved product decisions from the founder's
> *Master Development Plan* (Dec 2026). The separate **35-section Master App Development
> Specification** has not yet been added to the repository — see "Pending input" below.
> Where the two differ, ask the founder before changing anything.

## Brand
| | |
|---|---|
| Name | **ALLWARD** (ALL + FORWARD) — replaces the earlier working name, which must not appear anywhere in the app |
| Slogan | *Your life. Your app. Your potential.* |
| Assistant | **ALLWARD AI** |
| Personality | Premium, ambitious, sophisticated, modern, empowering, personal |
| Design philosophy | **Maximum functionality. Minimum visual clutter.** |
| Status | Name chosen; trademark, domain and store-name availability **not yet verified** |

## Mission
Help people become the best version of themselves by giving them everything they need to manage and improve their lives in one application.

## Audience
Primary: high-school students, university students, student athletes.
Also: athletes, gym-goers, young entrepreneurs, business owners, young professionals, personal-development enthusiasts — anyone managing their whole lifestyle. ALLWARD must stay useful from school → university → work → adulthood and must never feel like "just a study app" or "just a gym app".

## The problem
People juggle separate apps for gym, nutrition, study, flashcards, calendar, habits, budgeting, AI, journaling and sleep. None understands the whole picture.

## The advantage
Not "many features" — **features that talk to each other**. Adding football training to the calendar changes available study time, gym time, recovery and free time. Interconnection is fundamental (see ARCHITECTURE.md → Interconnection).

## Non-negotiable product rules
1. **One app.** No student/athlete/entrepreneur modes or packages (explicitly rejected).
2. Users **build their own app** during onboarding by picking individual features, and can change it any time.
3. **Hiding a feature never deletes its data.**
4. Users control: enabled features, widgets, widget order and size, colours, themes, notifications, goals, habits, challenges, what groups see, and what ALLWARD AI may read.
5. ALLWARD adapts to the person — not the other way round.
6. No decorative placeholders pretending to be features; no dummy statistics presented as real.
7. Progressive disclosure: the most important information first, details on demand.

## Navigation (fixed)
Five floating bottom tabs — **Home · Track · Planner · Groups · AI**. Settings via the profile avatar. Never more tabs.

## Business model (provisional — configurable in `src/config/pricing.ts`)
- Free tier: basic habits, basic study timer, basic calendar, limited goals, basic group participation.
- Premium: full tracker library, ALLWARD AI, AI study tools, AI food scanning, intelligent scheduling, advanced analytics, custom group challenges.
- 14-day free trial · **$14.99 AUD / month** · **$99.99 AUD / year** · no ads.
- One subscription for everything — never per-tracker subscriptions.

## Safety commitments
Private by default; explicit sharing; no public rankings of body weight, calories or sensitive health data; no encouragement of unsafe exercise, restrictive eating, sleep deprivation or harmful competitions; AI nutrition values are editable estimates; AI marks are not official assessments; AI never diagnoses injuries or gives medical clearance. See SECURITY.md.

## Pending input from the founder
- [ ] Add the 35-section *Master App Development Specification* to `docs/MASTER_SPEC.md`. Its detailed per-feature requirements will be reconciled against FEATURE_BANK.md and SCREEN_REGISTRY.md.
- [ ] Add the two design reference images to `docs/design-references/`.
