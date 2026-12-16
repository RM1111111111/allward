# ALLWARD
**Your life. Your app. Your potential.**

ALLWARD is one app for your whole life: habits, goals, calendar, study, training, money and more. You build it yourself by choosing your features, and the features talk to each other.

> **Status:** 17 of 18 features are built and tested on-device. Optional accounts with private cloud backup (Supabase) are live; AI, reminders delivery and integrations are next. See [`docs/DEVELOPMENT_STATUS.md`](docs/DEVELOPMENT_STATUS.md).

## See it without installing anything

A browser preview of the current build is published as a private link (shared in the build chat). It runs the real app code; data is kept only in that browser. Rebuild it after changes with `npm run build:preview` (output: `preview/`, git-ignored), then republish that folder.

## Run it on your phone (easiest)
You need **Node.js 20+** ([nodejs.org](https://nodejs.org)) on your computer, and the free **Expo Go** app on your iPhone or Android phone.

1. Open a terminal in this folder and install dependencies (first time only):
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npx expo start
   ```
3. A QR code appears. **iPhone:** scan it with the Camera app. **Android:** scan it from inside Expo Go. Keep your phone and computer on the same Wi-Fi.

Changes you save on the computer appear on the phone straight away.

**In a browser instead:** run `npx expo start --web`, or press `w` after `npx expo start`. The browser version is for quick previews and automated tests; the phone is the real experience.

## Commands
| Command | What it does |
|---|---|
| `npx expo start` | Start the dev server (phone / web) |
| `npm run typecheck` | Check TypeScript types |
| `npm test` | Run unit tests |
| `npm run test:e2e` | Build the web version and run the full user-journey test (needs Playwright — see TEST_PLAN) |
| `npm run test:db` | Test the database schema and security rules on local PostgreSQL |
| `npm run export:web` | Production web build into `dist/` |

## Project map
- `src/app/` — every screen (file = route)
- `src/components/` — the design system
- `src/features/` — feature logic (registry, habits, goals, planner, dashboard…)
- `src/state/` — saved data (stores)
- `supabase/` — cloud database schema and security tests
- `docs/` — **everything about the product and its build** ⬇

## Documentation

- **Getting onto the App Store / Google Play:** `docs/APP_STORE_RELEASE.md`
| Doc | What's in it |
|---|---|
| [PRODUCT_SPEC](docs/PRODUCT_SPEC.md) | Approved product decisions and rules |
| [FEATURE_BANK](docs/FEATURE_BANK.md) | Every planned feature and its status |
| [ROADMAP](docs/ROADMAP.md) | Phases and order |
| [SCREEN_REGISTRY](docs/SCREEN_REGISTRY.md) | All 154 screens with routes and status |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Technical design and decisions |
| [DATABASE](docs/DATABASE.md) | Tables, relationships and access rules |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) | Colours, type, spacing, components |
| [AI_SPEC](docs/AI_SPEC.md) | ALLWARD AI tools, permissions, approval flow |
| [SECURITY](docs/SECURITY.md) | Privacy, security and safety |
| [TEST_PLAN](docs/TEST_PLAN.md) | How it's tested, and results |
| [DEVELOPMENT_STATUS](docs/DEVELOPMENT_STATUS.md) | What's done, what's next, what's needed from you |
| [CHANGELOG](CHANGELOG.md) | Notable changes |

## Environment variables
None needed for Phase 1. From Phase 1b, copy `.env.example` to `.env.local` and fill in the Supabase URL and anon key. **Never put secret keys in `EXPO_PUBLIC_*` variables.** They are bundled into the app and anyone can read them.

## Founder actions
See the checklist in [`docs/DEVELOPMENT_STATUS.md`](docs/DEVELOPMENT_STATUS.md#founder-actions-required).
