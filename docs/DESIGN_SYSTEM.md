# ALLWARD — Design System

**Maximum functionality. Minimum visual clutter.** It combines the two references: a premium fitness app (deep black, emerald highlights, progress rings, floating navigation, rounded cards, big statistics) and a minimalist productivity app (elegant type, subtle gradients, clean calendars, timelines, generous space). It doesn't copy either.

## Tokens (`src/theme/tokens.ts`)
| Token | Dark (default) | Light |
|---|---|---|
| background | `#090B0A` | `#F6F7F6` |
| surface (cards) | `#171B19` | `#FFFFFF` (+ hairline border) |
| surfaceRaised / pressed | `#1F2421` / `#252B28` | `#FFFFFF` / `#EEF0EF` |
| border | `#292E2B` | `#E3E6E4` |
| text | `#F5F5F5` | `#0E1110` |
| textSecondary | `#8E9591` | `#5D6561` |
| textTertiary | `#5F6662` | `#9AA19D` |
| accent (default) | `#39F58B` Emerald | same, user-changeable |
| danger / warning | `#FF6B6B` / `#FFB547` | `#D93636` / `#B86E00` |

**Accent presets:** Emerald, Azure `#4DA3FF`, Violet `#A78BFA`, Amber `#FFB547`, Coral `#FF6B6B`, Rose `#F472B6`, Cyan `#22D3EE`, Silver `#D4D8D6`, plus any custom hex.
**Derived accent tokens:** `accentText` (≥ 3:1 on the background), `onAccent` (≥ 4.5:1 on the accent), `accentSoft` (14–16 % tint), `track` (empty part of rings and bars). Never hard-code colours in screens.

**Spacing:** 2 · 4 · 8 · 12 · 16 · 24 · 32 · 48. Screen gutters are 20.
**Radius:** sm 10 · md 16 (inputs) · lg 22 (cards) · xl 28 (sheets) · pill.
**Type (Inter):**
| Variant | Use | Spec |
|---|---|---|
| stat | Big numbers | 44/48 Light, −1.5 tracking |
| display | Screen titles | 32/38 SemiBold |
| title | Section heroes | 24/30 SemiBold |
| heading | Card titles | 18/24 SemiBold |
| body / bodyStrong | Content | 15/21 Regular / Medium |
| caption | Secondary | 13/18 |
| label | Section labels | 11/14 Medium, uppercase, +1.1 tracking |

**Icons:** lucide outlines at 1.6 px stroke (2.0 when active). Use them only through `<Icon name=…>`.

## Components (`src/components/`)
| Group | Components |
|---|---|
| Text & layout | `AppText`, `Screen` (safe area, scroll, header/footer slots, tab-bar spacing, optional glow), `ScreenHeader` (back, title, large title, actions), `SectionHeader`, `ListGroup`, `ListRow`, `Row`, `Card` |
| Actions | `Button` (primary / secondary / ghost / danger; sm/md/lg; loading), `IconButton` (plain / filled / accent; **label required**) |
| Inputs | `TextField` (label, hint, error, icon), `TimeField`, `DateField` (month-picker sheet) |
| Selection | `Toggle`, `SegmentedControl`, `Chip`/`ChipRow`, `ColorSwatches`, `WeekdayPicker` |
| Data viz | `ProgressRing`, `ProgressBar`, `Stat`, `BarChart`, `Heatmap` |
| Calendar | `WeekStrip`, `MonthGrid`, `MonthNav`, `DayAgenda` (feature-level) |
| Overlays | `Sheet` (bottom sheet), `ConfirmDialog` |
| States | `EmptyState`, `LoadingState`, `ErrorState`, `Notice` (honest status messages) |
| Brand | `Wordmark`, `AccentGlow` |
| Navigation | Floating pill tab bar (`src/app/(tabs)/_layout.tsx`) |

## Patterns
- **Progressive disclosure:** Home shows one number per idea (ring, free time, next item); detail lives one tap away.
- **Every widget and list has an empty state** with one clear action. No fake numbers, ever.
- **Honest status:** features that aren't built use `Notice` with their phase, never a dead button.
- **Feature-specific interfaces:** shared components, but the shape suits the job. The planner is a timeline with dashed free gaps; habits are check rows with a heatmap; goals use a hero ring. Upcoming: the gym logger is a dense set table, finance is an amount keypad with a ledger.
- **Destructive actions** always go through `ConfirmDialog` and say exactly what will be lost; prefer archive over delete.
- **Accessibility:** every pressable has a role and label; progress has `accessibilityValue`; touch targets ≥ 44 pt; contrast enforced by the theme builder.
- **Motion:** native stack slide; bottom sheets slide; press states scale to 0.985. Keep motion subtle.

## Not allowed
Hard-coded colours in screens · more than five tabs · crowded home screens · repeated identical cards · heavy borders in dark mode · stock fitness photography as decoration · desktop layouts squeezed onto mobile.
