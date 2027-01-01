/**
 * Builds on app.json. Its one job: switch on iPhone app blocking (Screen Time) only for builds
 * made after Apple approves ALLWARD for the Family Controls entitlement.
 *
 * Until then, every build leaves the Screen Time extensions and entitlement out, because a build
 * that asks for an entitlement Apple hasn't granted can't be signed.
 *
 * To switch it on (see docs/APP_STORE_RELEASE.md → "Screen Time"):
 *   ALLWARD_SCREEN_TIME=1 APPLE_TEAM_ID=<team id> eas build --platform ios
 */
module.exports = ({ config }) => {
  const screenTime = process.env.ALLWARD_SCREEN_TIME === '1';
  const plugins = [...(config.plugins ?? [])];
  if (screenTime) {
    if (!process.env.APPLE_TEAM_ID) throw new Error('ALLWARD_SCREEN_TIME=1 needs APPLE_TEAM_ID (your Apple Developer team id).');
    plugins.push(['react-native-device-activity', { appleTeamId: process.env.APPLE_TEAM_ID, appGroup: 'group.app.allward.mobile' }]);
  }
  return {
    ...config,
    plugins,
    extra: { ...(config.extra ?? {}), screenTime },
  };
};
