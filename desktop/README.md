# Kin for your laptop 🦊

Hi, I'm Kin! On your laptop I sit in the corner of the screen and wait for you (or your phone) to need me.

## What I can do

**Click me** and pick:

- **Tell me what to do…** ask me anything.
- **Act on this, Draft a reply, Copy this, Analyze this, Solve this, Translate this**: about the text you selected, or the whole screen if nothing is selected. Answers land on your clipboard too.
- **Do it on the screen for me**: type a job ("open YouTube and play lo-fi") and I click and type until it's done.
- **Send clipboard, Send the screen, Send files to phone**.
- **Clipboard sync**: copy on the laptop, paste on the phone, and back.

**From your phone** (Kin › Laptop) you can ask me to open a site or an app, type, play/pause music, change the volume, take a screenshot, find a file and send it to you, ring the laptop so you can find it, lock it, put it to sleep, shut it down (I always ask first), or do any job on the screen.

## Things I will never do on my own

Pay or buy anything, type or change passwords, delete things, or change security settings. Those stay with you, always.

## When the laptop is asleep or off

- **Asleep:** if your phone is on the same Wi-Fi, Kin on the phone can wake it (Wake-on-LAN). Turn on "Wake on LAN" / "Wake on magic packet" for your network card in the laptop's settings once. It works best on a cable.
- **Off or offline:** jobs wait 15 minutes, and clipboard, links and files wait a whole day, then arrive as soon as I wake up. Nothing can start a laptop that's fully switched off from far away; that needs its power button.

## Install

1. Get the installer from kinmi.me (Windows `.exe`, Mac `.dmg`, Linux `.AppImage` or `.deb`).
2. Open it. Windows may say the app isn't recognised: choose **More info › Run anyway**.
3. Click the fox, then on your phone go to **Kin › Laptop › Link a laptop** and type the 6 numbers.

Extra steps, once:

- **Mac:** System Settings › Privacy & Security › allow Kin under **Accessibility** (to click and type) and **Screen Recording** (to see the screen).
- **Linux:** `sudo apt install xdotool playerctl` so I can click, type and control music.

## For developers

```
cd desktop
npm ci
npm test
npm start
```

Installers are built by the `desktop` workflow in GitHub Actions (Run workflow, then download from Artifacts).
