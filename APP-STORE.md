# Ship StarGlobe to the stores

StarGlobe is an unofficial fan project. Do not use the SpaceX logo, wordmark, or spacecraft art as the app icon, splash, or store graphic. The in-app line is: "Unofficial fan project, not affiliated with SpaceX."

Bundle id and package name: `com.starglobe.live`. Display name: StarGlobe.

The app schedules local notifications only. There is no push server, no account, and no analytics SDK.

## Apple Developer ($99/year)

1. Enroll in the [Apple Developer Program](https://developer.apple.com/programs/) ($99 per year).
2. In App Store Connect, create an iOS app with bundle id `com.starglobe.live` and name StarGlobe.
3. From `apps/mobile`, install EAS CLI (`npm install -g eas-cli`), run `eas login`, then `eas init` if this project is not linked yet.
4. Build a store binary: `eas build -p ios --profile production`.
5. Submit it: `eas submit -p ios --profile production`.
6. Privacy nutrition label: **Data Not Collected**. The app does not track, and it does not send contacts, location, or identifiers to StarGlobe.
7. Export compliance is already answered in `app.json` (`ITSAppUsesNonExemptEncryption: false`).
8. Age rating: 4+. Category: Reference. Content rights: you do not own SpaceX media; the app links public launch records.

### TestFlight

1. After `eas submit`, wait until the build shows in App Store Connect under TestFlight.
2. Add yourself as an internal tester. Internal testing needs no Beta App Review.
3. For people outside the team, create an external group, add the build, and submit the beta for Beta App Review. Review usually wants the same disclaimer and a short note that reminders are local.
4. Install from the TestFlight email or public link. Local notifications need a real device; the simulator will not reliably fire them.
5. When the build looks right, add screenshots and submit the same build for App Review. Required iPhone 6.7-inch screenshots are 1290×2796. Because the app supports iPad, also add 13-inch iPad screenshots (2064×2752).

## Google Play ($25 once)

1. Pay the one-time [Play Console](https://play.google.com/console/signup) registration fee of $25.
2. Create an app named StarGlobe, package `com.starglobe.live`, default language English.
3. Build an Android App Bundle: `eas build -p android --profile production`.
4. Submit: `eas submit -p android --profile production`. A preview APK for side-load testing is `eas build -p android --profile preview`.
5. Data safety form: data is **not collected**. Declare that the app posts notifications. There is no advertising id.
6. Content rating questionnaire: everyone. Target audience is not children-directed.
7. Store listing needs a 512×512 icon, a 1024×500 feature graphic, and phone screenshots. Use the holographic globe, not a SpaceX mark.
8. Roll out to internal testing, then production. `SCHEDULE_EXACT_ALARM` is declared so a T-10 reminder can fire on time; Play may ask you to justify it as a user-chosen launch alarm.

## Draft listing

**Name:** StarGlobe

**Subtitle:** Live SpaceX launch map

**Promotional text:** A holographic Earth for upcoming SpaceX launches, with Starship in red and Falcon in cyan. Set a local reminder for T-1 hour or T-10 minutes.

**Description:**

StarGlobe is a fan-made map of upcoming SpaceX launches.

The home screen is a blue holographic globe. Starship flights are red. Falcon flights are cyan. Pads and approximate ground tracks are drawn from the public launch record. Tracks are estimates, not official trajectories.

Open Alerts to keep a reminder on your phone at T-1 hour and T-10 minutes for the launches you pick, or for every upcoming Starship. Reminders are scheduled locally. StarGlobe does not run a push server.

The registry lists integrated Starship flights. Launch times come from Launch Library 2 through the StarGlobe site.

Unofficial fan project, not affiliated with SpaceX.

**Keywords:** launch, Starship, Falcon, rocket, countdown, orbital, map

**What's new:** First release. Holographic launch globe and on-device T-1 hour and T-10 minute reminders.

## Privacy note

StarGlobe does not collect personal data.

- No account, no email, no advertising identifier, and no analytics or crash SDK.
- Launch lists are read from the public StarGlobe website (`EXPO_PUBLIC_API_BASE`, default `https://star-globe.vercel.app`). That request is a normal HTTPS GET. The app does not attach an account token.
- Reminder choices are stored on the device with AsyncStorage. The system notification center holds the scheduled alerts. They are not uploaded.
- Notification permission is requested only after you turn a reminder on.
- Android may restore local alerts after reboot through the system alarm. That still does not leave the phone.

If a store form asks "do you collect data?", answer no.
