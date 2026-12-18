# کارهای من · My To-Do

A personal, offline to-do app for Android. Persian/Dari (RTL, Afghan Solar Hijri calendar) by default, English on one switch. No account, no server: data stays on the phone.

## Install on your phone

1. Open the latest release: https://github.com/najiballahhaqmal568-hub/My-to-do/releases/latest
2. Download `my-to-do-<version>.apk` on your Android phone and open it.
3. If Android asks, allow installing apps from your browser or file manager, then tap **Install**.
4. On first use, allow notifications so reminders and the bedtime summary can arrive.

Newer releases install over the old one and keep your tasks. The app itself tells you when a new version is out.

## What it does

- **Dashboard**: today's progress ring, a card per category (ورزش، دوکان، مطالعه and your own), today's tasks with overdue ones first, and a preview of tomorrow.
- **Tasks**: notes, due date and time, priority, subtasks, a category or the Inbox, repeats (daily, weekly, monthly, yearly, specific weekdays, every n days) and one reminder.
- **Bedtime summary**: every evening (22:00 by default) a notification lists tomorrow's tasks.
- **Upcoming** (next 7 days), **search** with filters, **undo** after delete or complete, **backup** export and import.
- Bold card design with spring animations, swipe to complete, haptics and a celebration when the day is done. Dark mode follows the phone.

## Planning your day

Tap a day in the dashboard strip to see its open tasks and both Afghan Solar Hijri and Gregorian dates. Tap the plus next to the selected date to plan a task. **Lightest day** opens the editor on the earliest day with the fewest open occurrences in the next seven days. **Daily habit** creates a daily repeating task. The calendar buttons in the editor switch grids without changing the due date. Monthly and yearly repeats still use the Solar Hijri calendar.

Tap **Focus** to start a 25-minute session or a five-minute break. The timer uses a saved deadline and resumes on return. It does not schedule an alarm. In Statistics, choose a daily completion goal and tap a bar to explore the same date across categories. The goal, theme, and timer are local to this device.

On Android, long-press the launcher icon to add a task or search. Reminder actions include completion and snoozes of 15 minutes or one hour.

## Privacy and transfer

- For an encrypted copy, enter a passphrase of at least 12 characters in Settings and choose **Encrypted export**. Keep the passphrase safe. It cannot be recovered. To restore, enter it before selecting the file with **Import**. Restoring replaces the current data after confirmation. The pre-import recovery copy uses the same passphrase for encrypted imports.
- Encrypted exports use AES-256-GCM with a fresh 96-bit nonce and a key derived by PBKDF2-HMAC-SHA256 with 600,000 iterations and a random 128-bit salt. Regular exports, automatic backups, and the local database are not encrypted by this feature.
- On Android 11 or later with a secure screen lock, enable **App lock** to require strong biometrics or the device credential when reopening the app. Keep a device credential configured. The lock covers the app screen. Widgets, notification actions, and exported files remain accessible separately.

## Development

```bash
npm ci
npm run dev            # web preview at http://localhost:5173
npm test               # Task Core unit tests (Vitest)
npm run build && npx playwright test   # end-to-end tests
npm run android:sync   # copy the web build into the Android project
```

- `src/core`: the **Task Core**, every rule of the app, framework-free and fully unit-tested.
- `src/i18n`: translations and Afghan Solar Hijri date formatting.
- `src/platform`: IndexedDB storage, Android notifications, haptics, sharing, update check.
- `src/ui`: React screens and components.
- `android/`: the Capacitor Android project.

GitHub Actions (`.github/workflows/ci.yml`) runs the tests and builds a signed APK on every push. Pushing to `main`, or running the workflow by hand, publishes it as a GitHub Release.

See `CONTEXT.md` for the domain vocabulary and `docs/adr/` for decisions.

## Signing

Releases are signed with the public key in `android/app/public-release.keystore` (ADR 0001). To make updates impossible to forge, the repository also holds an encrypted private key; adding its passphrase as the GitHub secret `SIGNING_PASSPHRASE` switches releases to it without stranding installed apps (ADR 0003). Without the secret nothing changes.

