# Saarathi

**A voice-first ride assistant for auto drivers in Bengaluru.**

Auto drivers often run two or three ride apps (Namma Yatri, Rapido, Uber) at once. Offers pop up while they are driving and expire within seconds, so drivers look down and tap in traffic. Saarathi reads every offer into the driver's earpiece in Kannada, and the driver answers with one word: "accept" or "beda". Calls, the OTP and the fare are all handled by voice too. The driver never has to look at or touch the screen while moving.

![Saarathi web app: a ride offer, going to pickup, and the OTP step](docs/screens.png)

This repository has two parts:

| Part | What it is | Ride offers |
|---|---|---|
| **Web prototype** (`app/`, `server/`) | The full voice flow in Chrome, started with one Docker command. Natural Kannada speech through Sarvam AI. | Simulated |
| **Android app** (`android/`) | Runs on the driver's phone. Reads **real** ride-offer notifications from Namma Yatri, Rapido and Uber aloud and listens for "accept" or "beda". | Real |

---

## Run it (one command)

```bash
docker compose up --build
```

Then open **http://localhost:8080** in **Google Chrome** and allow the microphone.

### Natural Kannada voices (recommended)

Saarathi uses [Sarvam AI](https://www.sarvam.ai) for speech when a key is present: **Saaras** speech-to-text (built for Indian accents and mixed Kannada-English) and a **Bulbul** Kannada voice. The key stays on the server and is never sent to the browser.

```bash
cp .env.example .env     # then paste your key from https://dashboard.sarvam.ai
docker compose up --build
```

Without a key, Saarathi still works with the browser's built-in voices. Settings (⚙) shows which voice engine is in use and lets you switch.

Stop it with `Ctrl + C` (or `docker compose down`).

Without Docker Compose:

```bash
docker build -t saarathi . && docker run --rm -p 8080:80 saarathi
```

Without Docker (needs Node.js 18+, no packages to install):

```bash
npm start        # serves the app on http://localhost:8080 (reads SARVAM_API_KEY from the environment)
```

> Use Chrome. The microphone only works on `localhost` or `https`.

## Try it

1. Press the big mic button (or **Space**, which stands in for the earpiece button) and say **"online"**.
2. A ride offer arrives within a few seconds and is read aloud. Say **"accept"** or **"beda"**.
3. On the way: **"call customer"**, **"tell customer 2 minutes"**, **"reached"**.
4. Say the OTP in any language, e.g. **"4 7 2 9"** or **"naalku elu eradu ombattu"**, then **"howdu"** to confirm.
5. At the drop: **"ride complete, cash 80"**, then **"haan"**.
6. Any time: **"earnings"**, **"going home to Banashankari"**, **"home off"**, **"offline"**, **"help"**.

No microphone? Open **Settings (⚙)** and use the typing box. It goes through exactly the same logic as speech. Settings also has the voice language (Kannada / English), a **Simulate offer** button and a live log.

## The voice flow

| Step | Driver says | Saarathi says / does |
|---|---|---|
| Go online | "online" | "ಆನ್‌ಲೈನ್. ರೈಡ್ ಬಂದ್ರೆ ಹೇಳ್ತೀನಿ." |
| Offer | — | "Rapido. ಪಿಕಪ್ 600 ಮೀಟರ್. Jayanagar ಇಂದ BTM, 3 ಕಿಲೋಮೀಟರ್, 78 ರೂಪಾಯಿ. ಅಕ್ಸೆಪ್ಟಾ, ಬೇಡ್ವಾ?" with a 15-second countdown |
| Accept | "accept" / "ok" / "sari" | "ಅಕ್ಸೆಪ್ಟ್ ಆಯ್ತು. ತಪ್ಪಾದ್ರೆ ಕ್ಯಾನ್ಸಲ್ ಅನ್ನಿ." 3 seconds to undo; other apps pause |
| Reject | "beda" / "no" / "nahi" | "ಸರಿ, ಬಿಟ್ಟೆ." |
| No answer in 15 s | — | "ರೈಡ್ ಹೋಯ್ತು." Never auto-accepts |
| Pickup | "call customer", "tell customer 2 minutes", "reached" | Simulated call and message; asks for the OTP |
| OTP | "naalku elu eradu ombattu" | Reads back "4 7 2 9. ಸರಿನಾ?" and checks it |
| Drop | "ride complete, cash 80" | Reads back the fare, saves it, gives today's total |

## When things go wrong

| Situation | What Saarathi does |
|---|---|
| Accent or misrecognition ("except", "acceptu", "cancal") | Every command has variants, checks all 3 recogniser alternatives, then allows up to 2 spelling edits for longer words. A real command word is never "corrected" into a different command ("offline" is never read as "online"). |
| Mixed languages | Kannada, Hindi and English words are understood together, in Latin, Kannada or Devanagari script, including Kannada and Devanagari digits. |
| Silence or unclear answer | "ಕೇಳಿಸ್ಲಿಲ್ಲ, ಮತ್ತೆ ಹೇಳಿ." and the question is asked again. |
| Fails twice | "ಗಾಡಿ ನಿಲ್ಲಿಸಿ ಸ್ಕ್ರೀನ್ ನೋಡಿ." (stop and check the screen) and large buttons appear. This is the only time the driver is asked to look. |
| Noise (3 unclear results in a row) | "ತುಂಬಾ ಶಬ್ದ. ಬಟನ್ ಒತ್ತಿ, ಹತ್ತಿರ ಮಾತಾಡಿ." and it switches to press-to-talk only until a command works. |
| Mixed signals ("ok beda") | "ಅಕ್ಸೆಪ್ಟಾ ಬೇಡ್ವಾ? ಒಂದೇ ಪದ ಹೇಳಿ." It never guesses. |
| Misheard OTP or fare | Always read back and confirmed. A fare more than 20% away from the offer is questioned. |
| Two offers at once | Queued and read one at a time. |
| Offer during a ride | Not read out; auto-skipped and logged. |

With Sarvam, every answer is recorded until the driver stops talking (simple voice-activity detection, at most 8 seconds) and transcribed in code-mix mode, with ride words such as "accept", "beda" and area names given as key terms. Without Sarvam, if the device has no Kannada voice, replies are spoken in Indian English and the Kannada text is still shown.

## Android app: real ride offers

The Android app is the version a driver would actually use. With the driver's permission it reads the notifications that ride apps post for new ride requests:

1. **Notification access** lets Saarathi see offers from Namma Yatri Driver Partner (`in.juspay.nammayatripartner`), Rapido Captain (`com.rapido.rider`) and Uber Driver (`com.ubercab.driver`). The driver picks which apps.
2. **Driving mode** (a foreground service with a permanent notification) reads each offer aloud in Kannada: app, pickup distance, trip distance and fare when the notification includes them, otherwise the notification's own text.
3. The driver says **"accept"** or **"beda"**. If the ride app's notification has an Accept or Reject button, Saarathi presses it. If not, Saarathi opens the ride app and says so, and the driver taps Accept once stopped. It never presses anything on its own: no answer in 15 seconds means the offer is missed.
4. The same error handling as the web app: "ok beda" is asked again, two failed answers ask the driver to stop and check the screen.

Nothing is stored or sent anywhere: speech uses the phone's own Google speech services, and offers stay on the phone.

**Get the APK:** every change is built automatically by GitHub Actions. Download `saarathi.apk` from the [android-latest release](https://github.com/Deeksha-coder-web/Saarathi/releases/tag/android-latest), install it on Android 8 or newer, then:

1. Tap **Allow notification access** and switch on Saarathi.
2. Tap **Allow microphone**.
3. Choose Kannada or English and the ride apps to listen to.
4. Tap **Start driving mode**.
5. Tap **Send a test ride offer** to try the whole flow with a fake offer that has Accept and Reject buttons.

For Kannada speech, install the Kannada voice in Android Settings › Text-to-speech (Google). **Build it yourself:** open `android/` in Android Studio, or run `./gradlew assembleRelease` (or `./gradlew assembleDebug`) inside `android/` with JDK 17.

> **Note on Google Play Protect during sideloading:**
> Because the APK is sideloaded directly from GitHub Releases rather than downloaded from Google Play, Play Protect may display an "Unrecognized app" prompt upon installation. Tap **More details** › **Install anyway**. Saarathi requests only the permissions necessary for notification reading and voice recognition, and keeps all data on-device.

## Project structure

```
app/                 web prototype (browser)
  index.html, style.css
  nlu.js             understanding what was said (commands, numbers, languages)
  app.js             voice flow, steps, timers, simulated offers, Sarvam and browser speech
server/server.js     serves the app; proxies Sarvam speech-to-text and text-to-speech (key stays here)
android/             Android app: notification listener + driving-mode voice loop (Kotlin)
tests/               nlu.test.js (language), server.test.js (speech proxy against a fake Sarvam API)
Dockerfile, docker-compose.yml, .env.example
.github/workflows/android.yml   builds and tests the Android app, publishes the APK
```

## Tests

```bash
npm test
```

Checks accents ("except" → accept), Kannada and Hindi words and script, OTPs spoken as number words, fares, the "ok beda" conflict, that "offline" is never mistaken for "online", and the Sarvam proxy (key never reaches the browser, retries without refused options, works with no key). The Android unit tests run in GitHub Actions.

## Limits of this prototype

- The web prototype simulates offers, calls and messages. The Android app reads real offers, but ride apps decide what their notifications contain: some show the fare and an Accept button, some only say "new ride request". Pressing Accept for the driver works only when the notification has that button.
- The best long-term route is a voice mode built into one ride app (Namma Yatri, on India's open mobility network) so accepting never depends on notifications.
- Speech quality on real roads, in traffic noise, still needs field testing.
- Spoken fares are understood as digits or English number words; Kannada number words are supported for single digits (OTPs).
