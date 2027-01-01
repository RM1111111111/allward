// https://docs.expo.dev/guides/using-eslint/
const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  // Build output, generated native projects, and the Supabase Edge Functions
  // (Deno code, checked with `deno check` instead).
  globalIgnores(['dist/*', 'preview/*', 'ios/*', 'android/*', 'targets/*', 'supabase/functions/*', 'modules/*/build/*']),
  expoConfig,
  {
    rules: {
      // These rules prepare code for the React Compiler, which ALLWARD doesn't
      // use (app.json has no `reactCompiler`). They flag patterns that are
      // correct without it, such as the "latest ref" pattern and Animated values
      // kept in a ref, so they're warnings to clear before the compiler is
      // switched on, not errors.
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/use-memo': 'warn',
    },
  },
  {
    // TypeScript already checks imported names (typecheck runs before every
    // release); this rule misreads enums re-exported from expo-notifications.
    files: ['**/*.ts', '**/*.tsx'],
    rules: { 'import/namespace': 'off' },
  },
]);
