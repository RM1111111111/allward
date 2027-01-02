# ALLWARD Privacy Policy — DRAFT

> **Draft for legal review. Not yet valid, not yet published.** Written to match what the app actually does in version 0.1 with optional accounts and cloud backup (December 2026). It must be reviewed by a qualified lawyer (e.g. against the Australian Privacy Act 1988 / APPs, GDPR if offered in the EU/UK, and Apple/Google rules) and updated before any public release, and again whenever cloud accounts, AI, Groups or payments go live. Items in [brackets] must be filled in by the founder.

**Last updated:** [date]
**Who we are:** ALLWARD is provided by [legal name of person or company, ABN if any], [address]. Contact: [privacy email].

## 1. The short version

- Everything you enter is stored on your device. **If you create an account and sign in**, a private backup copy is kept on our cloud provider so you can restore it on a new phone. Only your account can read it.
- Progress photos always stay **only on your device**.
- There is no advertising, no tracking across other apps or websites, and we do not sell personal information.
- You can export everything or erase everything at any time from **Settings → Privacy & data**.

## 2. What information the app handles

What you choose to enter, such as: your first name, the features you selected, appearance and schedule preferences, habits and their completions, goals and progress entries, calendar events and tasks.

**Progress photos (Gym):** if you choose to add them, they are stored only in the app's private storage on your device, together with the date, pose, optional body weight and optional note. The camera and photo library are used only when you tap to take or choose a progress photo. Photos are never uploaded, shared or sent to AI. Export my data includes photo details but not the images themselves.

**Account (optional):** your email address and password, and the name you give the app. Passwords are handled by our authentication provider and are never visible to us.

Sensitive categories, such as journal entries, nutrition, sleep, recovery and injuries, finances, progress photos, and later body measurements and educational documents, are **private by default**. They are never shared with other people. A summary of nutrition, sleep, recovery or money is sent to ALLWARD AI only if you turn on that feature in AI permissions; journal entries and photos never are. If you sign in, they are included in your private backup (except progress photos).

## 3. Where it is stored

On your device, in the app's private storage. If you delete the app, or use **Erase all data on this device**, it is removed from the device. Device backups made by your phone's operating system (e.g. iCloud or Google backups) are controlled by your device settings and the provider of that backup service.

**If you sign in:** your account and a backup of your app data (everything except progress photos) are stored with our cloud provider, Supabase, on servers in Sydney, Australia. Data is encrypted in transit. Database rules allow each account to read only its own data. You can turn automatic backup off in Settings → Account. [Founder and lawyer to confirm: which ALLWARD staff may access the database and when (e.g. only to fix a fault you report, or when required by law), and Supabase's own sub-processors.]

## 4. What we collect automatically

Only what is needed to run your account: when you sign in, our provider records sign-in events and basic technical information (such as IP address and device type) for security. Otherwise nothing is sent to us automatically. [Confirm before release: if crash reporting or analytics is added, describe it here and in the store privacy forms.]

**Reminders:** reminders are created by the app on your phone and delivered by your phone's own notification system. Their content is not sent to us or to a push-notification service. Notifications can appear on your lock screen, so payment reminders never show amounts, and they are off until you turn them on. You control reminders in Settings → Notifications and in your phone's settings.

The app stores (Apple App Store, Google Play) may give us aggregated statistics such as download counts and crash reports under their own privacy policies.

## 5. ALLWARD AI

ALLWARD AI is optional and off until you turn it on in the AI tab. It needs an account.

**What is sent:** when you send a message, your message, the earlier messages in that chat, your local date and time, and a short summary from the features you have allowed in **Settings → AI permissions** (for example habit names and streaks, upcoming events, workout names, totals). All permissions start switched off. Journal entries, notes you write on records, progress photos and text trackers are never sent.

**Who receives it:** the message goes to our server and then to Anthropic, PBC (the AI company that makes Claude), which writes the reply. [Founder and lawyer to confirm before release: Anthropic's commercial terms on data use and retention for API requests, where it processes data (outside Australia, e.g. the United States), and how this is disclosed under APP 8 (cross-border disclosure).]

**What we keep:** ALLWARD does not store your chats on its servers. We keep a daily count of AI messages and the amount of text processed, so we can apply daily limits and understand costs. Your chat is kept on your phone until you delete it (AI tab → New chat, or Settings → AI permissions → Delete this chat) and is not included in cloud backup. Turning ALLWARD AI off deletes the chat on your phone and stops all AI requests.

**Suggestions:** ALLWARD AI can suggest calendar events, tasks, habits and goals. Nothing is added to your data unless you tap Add, and it cannot change or delete anything.

**AI tools:** when you use a study tool, the notes, PDF or photo you chose (and, for marking, the question, marking guide and your answer) are sent to our server and to Anthropic for that one request, and are not kept on our servers. Your study material and what AI made from it are stored only on your phone, are not included in cloud backup, are included in Export my data, and are removed when you delete them or erase the app's data. A food photo is sent the same way for one estimate and is not kept anywhere; only the food entries you choose to add are saved in your food log. The weekly review uses the same summary as chat (only features you allowed) and is saved only on your phone. Each use counts as one AI message.

**Limits:** AI answers can be wrong. They are general information, not medical, dietary or financial advice. Marking feedback is practice feedback, not an official mark, and food estimates are estimates.

## 5a. Apple Health and Health Connect

This connection is optional and off until you choose **Connect** in Settings → Connections. Your phone then asks which data ALLWARD may read.

**What is read:** sleep, resting heart rate, heart rate variability, steps, workouts, and daily totals of food and water (calories, protein, carbohydrate, fat, water) logged by other apps, from the last 30 days. ALLWARD only reads this data; it never writes to Apple Health or Health Connect.

**Where it is kept:** only on your phone, for up to 90 days. It is not included in your cloud backup, it is not sent to ALLWARD AI, it is never shared with other people, and it is never used for advertising or sold.

**How it is used:** to fill in sleep nights you didn't log yourself, to show your resting heart rate, HRV, steps and workouts on Recovery (compared only with your own past readings), and to fill in your food and water totals on days you didn't log them in ALLWARD. Anything you log in ALLWARD for a day replaces what was read for that day. This is general information, not medical advice.

**Your choices:** Sync now, Disconnect (stops reading; you can keep or delete what was read), Delete data from Apple Health / Health Connect, and Erase all data. On iPhone you can also remove access in Settings → Health → Data Access & Devices → ALLWARD; on Android, in Health Connect. [Founder and lawyer to confirm before release: wording against Apple's HealthKit rules (App Store Review Guideline 5.1.3) and Google Play's Health Connect policy, and how health information is treated under the Australian Privacy Principles.]

## 5b. Phone lock during focus and study

**Stay in ALLWARD** is on unless you turn it off: it notes when you leave the app during a focus or study session (the time and how long), only on your phone, and can send you a notification to come back. **Block distracting apps** is off unless you turn it on. On Android, you choose the apps to block from the list of apps on your phone; to block them, ALLWARD needs Android's "Usage access" (to see which app is on screen during a session) and "Display over other apps" (to cover a blocked app). ALLWARD doesn't read, keep or send your usage history, and your list of chosen apps stays on your phone. On iPhone, it uses Apple's Screen Time: you choose the apps in Apple's own picker, and Apple keeps that choice private; ALLWARD only learns how many apps you chose, never which. None of this leaves your phone or is sent to ALLWARD AI.

## 5c. Groups

Optional, and only with an account. **Joining:** groups can't be searched; you join only with a code someone in the group gives you. Other members see your display name and your role.

**What members see:** nothing from your records unless you turn it on, one item and one group at a time. Only these weekly totals can be shared: study time, focus time, number of workouts, number of sport sessions and number of habit check-ins. Your phone works them out and sends just the totals for this week and last week. Finances, journal, nutrition, sleep, recovery, body measurements, progress photos, health data, study documents and notes can never be shared with a group. Turning sharing off, leaving a group or being removed deletes what you shared from that group; totals you no longer share with any group are deleted.

**Chat:** messages you send are stored on our servers and seen by the group's members until you or an admin delete them, the group is deleted, or you delete your account. Messages are checked automatically for harmful words. In groups where a member may be under 18, links, email addresses, phone numbers and social media handles are blocked.

**Safety and moderation:** you can report a message or a person. A report, with a copy of the reported message, goes to the ALLWARD team, who may review the group's recent activity, remove content or people, and keep a record of moderation actions (for example who removed a message and its text) to handle complaints and keep people safe. The person reported isn't told who reported them. Blocking someone hides their messages from you; they aren't told.

**Age:** we ask for your birth year (the year only) when you create an account, to apply the age rules in section 7. It isn't shown to anyone.

## 5d. Journal lock

Optional. If you turn it on, your phone's own Face ID, Touch ID, fingerprint or passcode check is used before your journal is shown. The check happens entirely on your phone: ALLWARD never receives or stores your face, fingerprint or passcode, only whether the check passed.

## 6. Sharing

We do not sell your information. Other group members see only what section 5c describes. Our cloud provider stores it on our behalf only to run the service. If you use **Export my data**, you choose where the exported copy goes.

## 7. Children

ALLWARD accounts are for people 13 and over, and ALLWARD is not directed at children under 13. People who might be under 18 (by birth year) get extra protection in Groups: they can only join with an invite code, and contact details are blocked in their groups' chats. If you believe a child under 13 has an account, report it in the app ("Someone under 13") or contact [privacy email] and we will delete the account. [Lawyer to confirm: the minimum age, parental-consent wording for 13–17, and whether Australia's social media minimum-age rules for under-16s apply to Groups chat.]

## 8. Your choices and rights

- **Access / copy:** Settings → Privacy & data → Export my data.
- **Delete:** Settings → Privacy & data → Erase all data on this device, or delete the app. To delete your account and its cloud backup, use **Settings → Account → Delete my account**; it is deleted from our servers straight away.
- **Correct:** edit any item in the app.
- Questions or complaints: [privacy email]. In Australia you may also contact the Office of the Australian Information Commissioner (oaic.gov.au).

## 9. Changes

We will update this policy when the app changes how it handles information, and show the new date above. Significant changes will be shown in the app.

## 10. Future versions (not active yet)

This policy will be rewritten and re-reviewed before bank connections or payments are released. The Apple Health / Health Connect section (5a), the phone lock section (5b), the Groups section (5c), the journal lock (5d), the children section (7) and the AI suggestions and tools parts of section 5 are new and need review before release.
