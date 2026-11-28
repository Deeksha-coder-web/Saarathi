# Saarathi

**A voice-first ride assistant for auto drivers in Bengaluru.**

Auto drivers often run two or three ride apps (Namma Yatri, Rapido, Uber) at once. Offers pop up while they are driving and expire within seconds, so drivers look down and tap in traffic. Saarathi reads every offer into the driver's earpiece in Kannada, and the driver answers with one word: "accept" or "beda". Calls, the OTP and the fare are all handled by voice too. The driver never has to look at or touch the screen while moving.

This repository is a working **prototype**. Ride offers, customer calls and messages are simulated.

---

## Run it (one command)

```bash
docker compose up --build
```

Then open **http://localhost:8080** in **Google Chrome** and allow the microphone.

Stop it with `Ctrl + C` (or `docker compose down`).

Without Docker Compose:

```bash
docker build -t saarathi . && docker run --rm -p 8080:80 saarathi
```

Without Docker (needs Node.js):

```bash
npm start        # serves the app on http://localhost:8080
```

> Chrome is needed because Saarathi uses the browser's built-in speech recognition (Web Speech API). The microphone only works on `localhost` or `https`.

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

If the device has no Kannada text-to-speech voice, replies are spoken in Indian English and the Kannada text is still shown.

## Project structure

```
app/
  index.html   page layout
  style.css    dark, high-contrast, large-text design
  nlu.js       understanding what was said (commands, numbers, languages)
  app.js       voice flow, steps, timers, simulated offers, screen
tests/
  nlu.test.js  language tests (npm test)
Dockerfile, nginx.conf, docker-compose.yml
```

## Tests

```bash
npm test
```

Checks accents ("except" → accept), Kannada and Hindi words and script, OTPs spoken as number words, fares, the "ok beda" conflict, and that "offline" is never mistaken for "online".

## Limits of this prototype

- Offers, calls and messages are simulated; there is no connection to real ride apps yet. In a real launch Saarathi would start as a voice mode inside one app (Namma Yatri, on India's open mobility network) before linking others.
- Speech recognition quality depends on Chrome's online service and on road noise; this needs testing on real roads.
- Spoken fares are understood as digits or English number words; Kannada number words are supported for single digits (OTPs).
