# Kin 🦊✨

Hi, I'm Bolaji, and this is **Kin**, my little golden fox with glowing moth wings who lives on your Android phone.

Kin is a pet first. You feed it, play with it and watch it grow from a tiny egg into a big fluffy fox. It gets sleepy, it gets hungry, it gets excited when you come back... but it never dies and it never makes you feel bad for being busy. Pinky promise.

Kin is also a helper. It floats on top of your screen and can:

- read your emails and draft replies (you still tap send)
- plan your day and set reminders
- post and reply on your socials
- answer when you say **"Hey Kin"**, even with the screen off
- remember the little things about you (and forget them when you ask)

It always asks before anything with money, passwords or private stuff. Always.

## How it's built

| Folder | What lives there |
| --- | --- |
| `app/` | The Android app (React Native + Expo) |
| `app/modules/kin-overlay` | Native Kotlin bits: floating Kin, "Hey Kin", phone control |
| `server/` | Small backend for accounts, sync and sign-ins (Railway) |
| `web/` | The website with the download page (Vercel) |

Kin thinks with Claude using **your own API key**. The key stays locked in Android Keystore on your phone and never touches my server.

## Two versions

- **Play Store**: email, calendar, socials, voice, the floating pet.
- **Full APK** (from the website): everything above plus WhatsApp, SMS, calls and tapping through apps for you.

## Running it locally

```bash
# the app (needs a development build, Expo Go can't do the floating bubble or "Hey Kin")
cd app && npm install && npx expo run:android

# the server (runs on memory if there's no DATABASE_URL, handy for poking around)
cd server && npm install && cp .env.example .env && npm run dev

# the website is plain HTML, any static server works
cd web && npx serve .
```

Tests: `npm test` in `app/` or `server/`. They also run on every push.

## Shipping it

**Server on Railway.** New project from this repo, root folder `server`, add a Postgres database, then set:

| Variable | What to put |
| --- | --- |
| `DATABASE_URL` | Railway fills this when you link Postgres |
| `JWT_SECRET` | any long random string (`openssl rand -hex 32`) |
| `ENCRYPTION_KEY` | `openssl rand -hex 32` (keep it safe, losing it means everyone reconnects Google) |
| `PUBLIC_URL` | the Railway URL, like `https://kin-api.up.railway.app` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from Google Cloud, redirect URL is `PUBLIC_URL/oauth/google/callback` |

**Website on Vercel.** Import the repo and set the root folder to `web`. That's it.

**The app with EAS.** From `app/`:

```bash
npx eas build -p android --profile play   # .aab for Google Play
npx eas build -p android --profile full   # .apk for the website
npx eas submit -p android --profile play  # sends the bundle to Play (internal track)
```

Change `KIN_API_URL` in `app/eas.json` to the Railway URL first. Put the full APK on a GitHub release named `kin-full.apk` and the website's download button finds it.

## License

All rights reserved. Kin is not open source. You can look, but you can't use, copy or ship it without paying me first. See [LICENSE](LICENSE).

Made with love (and a lot of tea) in Lagos 💛
