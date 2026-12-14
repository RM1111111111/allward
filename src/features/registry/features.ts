/**
 * CENTRAL FEATURE REGISTRY
 *
 * Every ALLWARD feature is declared here exactly once. Onboarding, the Track
 * library, the dashboard, settings, entitlements and AI permissions all read
 * from this list — nothing is hard-coded per screen.
 *
 * `status` is honest build status:
 *   - 'available'  → implemented with real screens and data
 *   - 'planned'    → designed in the roadmap but not yet built; the user may
 *                    still select it so their app is ready when it ships
 */
import type { IconName } from '@/components/Icon';

export type FeatureId =
  | 'habits'
  | 'goals'
  | 'calendar'
  | 'study'
  | 'education'
  | 'focus'
  | 'journal'
  | 'gym'
  | 'nutrition'
  | 'sports'
  | 'recovery'
  | 'sleep'
  | 'finances'
  | 'business'
  | 'challenges'
  | 'customTrackers'
  | 'templates'
  | 'analytics';

export type FeatureCategory = 'Productivity' | 'Learning' | 'Health & Fitness' | 'Money' | 'Personal' | 'Social';

export type Tier = 'free' | 'premium';
export type FeatureStatus = 'available' | 'planned';

export interface FeatureDefinition {
  id: FeatureId;
  name: string;
  tagline: string;
  description: string;
  icon: IconName;
  color: string;
  category: FeatureCategory;
  status: FeatureStatus;
  /** Roadmap phase in which the full section ships (see ROADMAP.md). */
  phase: number;
  /** Tier required for the full feature. Some premium features keep a basic free version. */
  tier: Tier;
  /** Expo Router path for the feature's overview screen. */
  route: string;
  /** Whether ALLWARD AI may ever read this feature's data (user still has to grant it). */
  aiReadable: boolean;
  /** Sensitive categories are private by default and excluded from groups/leaderboards. */
  sensitive: boolean;
  /** Other features this one works best with (suggested, never forced). */
  related: FeatureId[];
  /** What the full section will contain — used on the "in development" screen and FEATURE_BANK.md. */
  scope: string[];
  /** Parts of the scope that are not built yet (shown honestly as "Coming later"). */
  later?: string[];
}

export const FEATURES: FeatureDefinition[] = [
  {
    id: 'habits', name: 'Habits', tagline: 'Routines, streaks and consistency',
    description: 'Build daily and weekly habits, keep streaks and see your consistency over time.',
    icon: 'repeat', color: '#39F58B', category: 'Productivity', status: 'available', phase: 1, tier: 'free',
    route: '/habits', aiReadable: true, sensitive: false, related: ['goals', 'challenges'],
    scope: ['Daily habits', 'Custom frequencies', 'Morning & evening routines', 'Reminders', 'Streaks', 'Completion history', 'Flexible rest days', 'Heatmaps', 'Linked tracker completion'],
  },
  {
    id: 'goals', name: 'Goals', tagline: 'Milestones, targets and deadlines',
    description: 'Set short and long-term goals, break them into milestones and tasks, and measure progress.',
    icon: 'target', color: '#FFB547', category: 'Productivity', status: 'available', phase: 1, tier: 'free',
    route: '/goals', aiReadable: true, sensitive: false, related: ['habits', 'calendar'],
    scope: ['Short & long-term goals', 'Milestones', 'Deadlines', 'Actionable tasks', 'Numerical goals', 'Habit-linked goals', 'Financial goals', 'AI goal breakdowns'],
  },
  {
    id: 'calendar', name: 'Calendar', tagline: 'Schedule, timetable and free time',
    description: 'Plan your days and weeks, keep a timetable and see real free time between commitments.',
    icon: 'calendar', color: '#4DA3FF', category: 'Productivity', status: 'available', phase: 1, tier: 'free',
    route: '/planner', aiReadable: true, sensitive: false, related: ['study', 'sports', 'gym'],
    scope: ['Daily, weekly & monthly views', 'School & university timetables', 'Tasks', 'Recurring events', 'Fixed & flexible commitments', 'Availability detection', 'Intelligent scheduling'],
  },
  {
    id: 'study', name: 'Study', tagline: 'Timers, subjects and exams',
    description: 'Track study time by subject, manage assignments and grades, and count down to exams.',
    icon: 'book', color: '#A78BFA', category: 'Learning', status: 'available', phase: 2, tier: 'free',
    route: '/study', aiReadable: true, sensitive: false, related: ['education', 'focus', 'calendar'],
    scope: ['Subjects', 'Active study timer', 'Pomodoro', 'Daily & weekly statistics', 'Assignments', 'Grades', 'Assessments', 'Exam countdowns', 'Revision planning'],
    later: ['Revision planning'],
  },
  {
    id: 'education', name: 'AI Study Tools', tagline: 'Quizzes, flashcards and practice exams',
    description: 'Upload notes to generate quizzes, flashcards, summaries and practice exams with feedback.',
    icon: 'sparkles', color: '#C084FC', category: 'Learning', status: 'planned', phase: 5, tier: 'premium',
    route: '/feature/education', aiReadable: true, sensitive: true, related: ['study'],
    scope: ['Document & note upload', 'Quizzes', 'Practice tests', 'Full practice exams', 'Flashcards', 'Revision summaries', 'Model answers', 'Marking feedback', 'Weak-topic identification', 'Spaced repetition'],
  },
  {
    id: 'focus', name: 'Focus', tagline: 'Deep work and Pomodoro',
    description: 'Run focus sessions with breaks and see when you do your best work.',
    icon: 'timer', color: '#22D3EE', category: 'Productivity', status: 'available', phase: 2, tier: 'free',
    route: '/focus', aiReadable: true, sensitive: false, related: ['study', 'business'],
    scope: ['Pomodoro timers', 'Focus sessions', 'Break reminders', 'Session history', 'Statistics', 'Screen-time / app blocking (platform permitting)'],
    later: ['Break reminders (installed app)', 'Screen-time / app blocking (platform permitting)'],
  },
  {
    id: 'journal', name: 'Journal', tagline: 'Reflection, gratitude and mood',
    description: 'Private journaling with prompts, gratitude and optional mood tracking.',
    icon: 'pen', color: '#F472B6', category: 'Personal', status: 'available', phase: 2, tier: 'free',
    route: '/journal', aiReadable: false, sensitive: true, related: ['sleep', 'habits'],
    scope: ['Private journaling', 'Reflections', 'Gratitude', 'Optional mood tracking', 'Custom prompts', 'Notes', 'Journal history'],
    later: ['Passcode / Face ID lock'],
  },
  {
    id: 'gym', name: 'Gym', tagline: 'Workouts, sets and personal records',
    description: 'Log workouts set by set, follow routines and watch your strength progress.',
    icon: 'dumbbell', color: '#39F58B', category: 'Health & Fitness', status: 'available', phase: 3, tier: 'premium',
    route: '/gym', aiReadable: true, sensitive: false, related: ['recovery', 'nutrition', 'sleep'],
    scope: ['Exercise library', 'Custom exercises', 'Workout routines', 'Sets, reps & weights', 'Rest timers', 'Workout history', 'Personal records', 'Strength progression', 'Progressive overload'],
    later: ['Exercise demo videos', 'Plate calculator', 'Health app sync', 'AI program suggestions'],
  },
  {
    id: 'nutrition', name: 'Nutrition', tagline: 'Meals, macros and hydration',
    description: 'Log meals by type and track calories, macros and water against your own targets.',
    icon: 'apple', color: '#FB923C', category: 'Health & Fitness', status: 'available', phase: 3, tier: 'premium',
    route: '/nutrition', aiReadable: true, sensitive: true, related: ['gym', 'sports'],
    scope: ['Food photography & AI recognition (estimates)', 'Barcode scanning', 'Food database', 'Meal diary', 'Calories & macros', 'Hydration', 'Saved meals', 'Nutrition statistics'],
    later: ['Food photography & AI recognition (estimates)', 'Barcode scanning', 'Food database', 'Health app sync'],
  },
  {
    id: 'sports', name: 'Sports', tagline: 'Training, matches and seasons',
    description: 'Manage training, fixtures and performance across every sport you play.',
    icon: 'trophy', color: '#34D399', category: 'Health & Fitness', status: 'available', phase: 3, tier: 'premium',
    route: '/sports', aiReadable: true, sensitive: false, related: ['calendar', 'recovery', 'gym'],
    scope: ['Athlete profiles', 'Multiple sports', 'Training schedules', 'Matches & fixtures', 'Season planning', 'Performance statistics', 'Training intensity & workload', 'Sporting goals', 'Teams', 'Athlete scheduling'],
    later: ['Teams', 'Season planning', 'Repeating training schedules (use the Planner for now)', 'Sport-specific statistics', 'Wearable data'],
  },
  {
    id: 'recovery', name: 'Recovery', tagline: 'Soreness, fatigue and rehab',
    description: 'Track how your body feels, manage workload and keep injury and rehab notes.',
    icon: 'heart', color: '#F87171', category: 'Health & Fitness', status: 'available', phase: 3, tier: 'premium',
    route: '/recovery', aiReadable: true, sensitive: true, related: ['sleep', 'sports', 'gym'],
    scope: ['Soreness, fatigue & energy', 'Rest days', 'Training workload', 'Rehabilitation exercises', 'Injury journal', 'Professional advice records (no diagnosis)'],
    later: ['Wearable heart-rate & HRV data', 'Workload warnings linked to your training plan'],
  },
  {
    id: 'sleep', name: 'Sleep', tagline: 'Bedtime, duration and consistency',
    description: 'Log sleep, see your consistency and protect your sleep window in the planner.',
    icon: 'moon', color: '#818CF8', category: 'Health & Fitness', status: 'available', phase: 3, tier: 'free',
    route: '/sleep', aiReadable: true, sensitive: true, related: ['recovery', 'calendar'],
    scope: ['Sleep logging', 'Bedtime & wake-up', 'Duration', 'Consistency', 'History', 'Recovery insights'],
    later: ['Automatic sleep from Health apps', 'Bedtime reminders (installed app)'],
  },
  {
    id: 'finances', name: 'Finances', tagline: 'Spending, budgets and savings',
    description: 'Record income and expenses, set budgets and grow your savings goals.',
    icon: 'wallet', color: '#FACC15', category: 'Money', status: 'available', phase: 4, tier: 'premium',
    route: '/finances', aiReadable: true, sensitive: true, related: ['business', 'goals'],
    scope: ['Income & expenses', 'Transaction history', 'Spending categories', 'Recurring payments', 'Subscriptions', 'Budgets', 'Savings goals', 'Cash-flow summaries', 'Financial analytics'],
    later: ['Bank connections (Open Banking / CDR)', 'Receipt scanning', 'Spreadsheet export', 'AI spending insights'],
  },
  {
    id: 'business', name: 'Business', tagline: 'Projects, revenue and profit',
    description: 'Run side hustles and businesses: revenue, expenses, profit, milestones and work sessions.',
    icon: 'briefcase', color: '#2DD4BF', category: 'Money', status: 'available', phase: 4, tier: 'premium',
    route: '/business', aiReadable: true, sensitive: true, related: ['finances', 'focus', 'goals'],
    scope: ['Multiple projects', 'Revenue, expenses & profit', 'Financial goals', 'Milestones', 'Business tasks', 'Work sessions', 'Historical performance'],
    later: ['Business task lists (use Planner tasks for now)', 'Invoices', 'Payment platform connections', 'Accountant export', 'Shared projects'],
  },
  {
    id: 'challenges', name: 'Challenges', tagline: '75-day, study, gym and savings challenges',
    description: 'Create personal challenges with your own daily rules, checklists and durations.',
    icon: 'flag', color: '#F59E0B', category: 'Social', status: 'available', phase: 6, tier: 'premium',
    route: '/challenges', aiReadable: true, sensitive: false, related: ['habits', 'goals'],
    scope: ['Individual & group challenges', 'Custom rules & durations', 'Linked trackers', 'Checklists', 'Progress statistics', 'Optional leaderboards (no sensitive health metrics)'],
    later: ['Group challenges with friends (with Groups)', 'Optional leaderboards', 'Auto-ticking rules from linked trackers'],
  },
  {
    id: 'customTrackers', name: 'Custom Trackers', tagline: 'Track anything',
    description: 'Build your own tracker with numbers, time, money, checkboxes, ratings and notes.',
    icon: 'sliders', color: '#94A3B8', category: 'Personal', status: 'available', phase: 7, tier: 'premium',
    route: '/trackers', aiReadable: true, sensitive: false, related: ['habits', 'goals'],
    scope: ['Numerical values', 'Time', 'Money', 'Checkboxes', 'Ratings', 'Custom units', 'Notes'],
    later: ['Link a tracker to a habit or goal', 'Tracker reminders (installed app)'],
  },
  {
    id: 'templates', name: 'Templates', tagline: 'Reusable plans and routines',
    description: 'Save and reuse routines, workouts, study plans, budgets and challenges.',
    icon: 'layers', color: '#60A5FA', category: 'Productivity', status: 'available', phase: 7, tier: 'premium',
    route: '/templates', aiReadable: false, sensitive: false, related: ['habits', 'gym', 'study'],
    scope: ['Routine templates', 'Workout templates', 'Study plans', 'Revision schedules', 'Budgets', 'Sport preparation', 'Challenge templates'],
    later: ['Study plan and revision schedule templates (with AI Study Tools)', 'Sport preparation templates', 'Community template sharing'],
  },
  {
    id: 'analytics', name: 'Analytics', tagline: 'Weekly reports and trends',
    description: 'Daily to yearly statistics, comparisons and a personal weekly life report.',
    icon: 'chart', color: '#A3E635', category: 'Personal', status: 'available', phase: 2, tier: 'premium',
    route: '/analytics', aiReadable: true, sensitive: false, related: ['habits', 'study', 'gym'],
    scope: ['Daily, weekly, monthly & yearly statistics', 'Historical comparisons', 'Per-tracker analytics', 'Personalised weekly life report'],
    later: ['AI insights and suggestions (with ALLWARD AI)', 'Yearly review', 'Export a report as PDF'],
  },
];

export const FEATURE_MAP: Record<FeatureId, FeatureDefinition> = Object.fromEntries(
  FEATURES.map((f) => [f.id, f]),
) as Record<FeatureId, FeatureDefinition>;

export const CATEGORY_ORDER: FeatureCategory[] = ['Productivity', 'Learning', 'Health & Fitness', 'Money', 'Personal', 'Social'];

export function getFeature(id: string): FeatureDefinition | undefined {
  return (FEATURE_MAP as Record<string, FeatureDefinition | undefined>)[id];
}

export function isFeatureId(id: string): id is FeatureId {
  return getFeature(id) !== undefined;
}

export function featuresByCategory(features: FeatureDefinition[] = FEATURES) {
  return CATEGORY_ORDER.map((category) => ({
    category,
    features: features.filter((f) => f.category === category),
  })).filter((g) => g.features.length > 0);
}

export function searchFeatures(query: string, features: FeatureDefinition[] = FEATURES): FeatureDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return features;
  return features.filter(
    (f) =>
      f.name.toLowerCase().includes(q) ||
      f.tagline.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q) ||
      f.scope.some((s) => s.toLowerCase().includes(q)),
  );
}

/** Sensible starting selection when a user skips choosing. */
export const DEFAULT_ENABLED: FeatureId[] = ['habits', 'goals', 'calendar'];
