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
cd app && npm install && npx expo run:android
cd server && npm install && npm run dev
cd web && npm install && npm run dev
```

Expo Go can't run the floating bubble or the phone-control parts, so use a development build.

## License

All rights reserved. Kin is not open source. You can look, but you can't use, copy or ship it without paying me first. See [LICENSE](LICENSE).

Made with love (and a lot of tea) in Lagos 💛
