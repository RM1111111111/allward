# ALLWARD — Launch checklist

One list, in order, from "built" to "in the App Store and Google Play". Status: ✅ done · 🟡 founder action (needs your accounts or decisions) · 🔧 Claude · ⏳ after launch.

Nothing here claims ALLWARD is legally compliant. That needs the lawyer's review in step 6.

## 1. The app (built and tested)
- ✅ Every feature in the plan is built, except the parts labelled "Coming later" in the app (see `FEATURE_BANK.md`).
- ✅ Accounts, backup, delete account, password reset (link or code), birth year at sign-up (13+).
- ✅ Journal lock (Face ID / Touch ID / fingerprint / passcode), focus and study phone lock, reminders, Apple Health / Health Connect, ALLWARD AI, Groups.
- ✅ Checks before every release: `npm run typecheck && npm run lint && npm test && npm run test:e2e` and `npm run test:db`. Lint has no errors; its warnings are React Compiler rules (the compiler is off).
- 🟡 **Not yet run on a real phone.** See step 7.

## 2. Accounts to create (in your name)
- ✅ GitHub, Expo, Supabase, Anthropic.
- 🟡 **Apple Developer Program** (about A$149/year): needed for TestFlight, Face ID, Apple Health and Screen Time. Enrol at developer.apple.com.
- 🟡 **Google Play Console** (about US$25 once): new personal accounts must run a closed test with testers before release. Check the current rules when you enrol.
- 🟡 **An email sender for sign-up and password-reset emails**, for example a free Resend account with your own domain. Without it, Supabase's built-in sender only reaches the project team's own addresses.
- 🟡 **A domain and a simple website** with the privacy policy, terms and a support email. Both stores need these links.
- ⏳ RevenueCat and App Store Connect / Play subscriptions, for Premium (built, switched off; see step 9).

## 3. Supabase settings (dashboard → your project)
- 🟡 **Authentication → URL Configuration:** set **Site URL** to your website, and add these **Redirect URLs**:
  - `allward://**` (the app, so the password-reset link opens ALLWARD)
  - for testing in Expo Go only: the `exp://…` address Expo shows when you start the app
- 🟡 **Authentication → Emails → SMTP settings:** connect your email sender (step 2).
- 🟡 **Authentication → Emails → Templates:**
  - "Reset password": keep the link and add the code line `Or enter this code in ALLWARD: {{ .Token }}`, so people who open the email on a computer can still reset on their phone.
  - "Confirm signup": add the ALLWARD name and wording.
- 🟡 **Authentication → Passwords:** turn on leaked-password protection if your plan offers it.
- 🟡 **Plan:** check the free plan's limits (projects can be paused when inactive, and backups are limited). A paid plan is safer once real people rely on it.
- 🟡 **Moderation:** open the `moderation_queue` view (Table editor) **every day** once Groups is live. There's no alert email yet.
- ✅ Database rules, Groups and AI functions are live and tested.

## 4. ALLWARD AI
- 🟡 Set a **monthly spend limit** in the Anthropic Console.
- 🟡 **First live try on your own account:** a chat suggestion, a quiz from a PDF, marking an answer, a weekly review, a food photo. Tell Claude, who'll check the function logs.
- 🟡 Confirm the daily allowances (see `AI_SPEC.md`).

## 5. Apple and Google approvals (start early, they take time)
- 🟡 **Screen Time (iPhone app blocking):** fill in Apple's Family Controls request **four times** (steps in `APP_STORE_RELEASE.md`). This can take weeks. Until it's approved, iPhones use "Stay in ALLWARD".
- 🟡 **Health Connect declaration** in the Play Console (about a week).
- 🟡 **Foreground service declaration** in the Play Console for Android app blocking ("special use", with a short screen recording). Details in `APP_STORE_RELEASE.md`.
- 🔧 Claude drafts Apple's **App Privacy** answers and Google's **Data safety** form from the code; you check and submit them.
- 🔧 Claude drafts the **age rating** answers. The questionnaires ask about chat and user-generated content, which Groups has.

## 6. Legal (before anyone outside the team signs up)
- 🟡 A lawyer reviews `docs/legal/PRIVACY_POLICY_DRAFT.md`, including:
  - the Groups section and the 13+ age rule with extra safety under 18;
  - whether Australia's social media minimum-age rules for under-16s apply to Groups chat (the minimum age can be raised from the dashboard without an app update: `app_settings.groups_min_age`);
  - sending AI requests to Anthropic (outside Australia);
  - Apple Health / Health Connect wording.
- 🟡 Terms of use (Claude can draft them for the lawyer).
- 🟡 Trademark and domain checks for "ALLWARD".
- 🟡 Publish the reviewed policy at a public web address and put the link in both stores.

## 7. Real-phone testing (development build)
ALLWARD has native code (Health, Face ID, phone lock), so it needs an EAS **development build**, not Expo Go. Steps are in `APP_STORE_RELEASE.md`.

Try each of these on an iPhone and an Android phone:
- 🟡 Sign up (with birth year), confirm the email, sign in, **forgot password** (link on the phone, and the code).
- 🟡 Reminders arrive with the phone locked; the "Send a test notification" button.
- 🟡 Apple Health / Health Connect: sleep, steps, workouts and nutrition appear.
- 🟡 Focus: leaving during a session brings the nudge. **Android app blocking:** turn on Block distracting apps, allow Usage access and Display over other apps, pick Instagram/TikTok, start a session, open a blocked app (the ALLWARD screen should cover it), check calls and Settings still open, and check apps unblock when the session ends (also after closing ALLWARD).
- 🟡 **Journal lock:** turn it on in Settings → Data & privacy, leave the app, come back, and check Face ID is asked.
- 🟡 Groups with **two accounts on two phones:** create, invite with a code, join, share study time, chat, report, block.
- 🟡 ALLWARD AI (step 4).
- 🟡 Exercise demos play smoothly.

## 8. Beta testers
- 🟡 TestFlight (iPhone) and a Play closed test (Android) with a small group of friends.
- 🔧 Claude fixes what testers find, and keeps the checks passing.

## 9. Premium (after testing, before or after launch: your choice)
- 🔧 Build the Premium screen and RevenueCat purchases **switched off** (your decision, Jan 2027).
- 🟡 Set up products in App Store Connect and Play, link RevenueCat, and make one **sandbox purchase** before switching it on.

## 10. Store listing and release
- 🔧 Screenshots (6.9" iPhone, Android phone) and listing text (`STORE_LISTING.md`).
- 🟡 Support email and website links, review notes for Apple (explain Health, Face ID and Groups safety), and a **test account** for Apple's reviewers.
- 🟡 Submit for review.

## After launch
- ⏳ Alert email to you when a report arrives; a simple reviewer screen.
- ⏳ Sign in with Apple and Google (Apple requires Sign in with Apple once any other social sign-in is offered).
- ⏳ Shared files and group challenges; notifications for new chat messages.
