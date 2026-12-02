# 🔥 Streak Duo

A simple daily habit tracker for two friends. Tick (`✓`) or cross (`✗`) your tasks each day,
build streaks, and see your friend's progress at the same time.

Everything runs on **your own computer** — no account, login, or internet required.
Both of you can use the same site over your local Wi-Fi.

---

## How to run

### Easiest way

Double-click **`Start Streak Duo.bat`**.

A black window opens and the site opens in your browser automatically.
Keep that window open while you use the site. To stop, press `Ctrl + C` in it
(or just close the window).

### From a terminal

```bash
python server.py
```

Use a different port:

```bash
python server.py --port 8080
```

Don't open the browser automatically:

```bash
python server.py --no-browser
```

If the site is already running, starting the server again just opens the existing
one instead of creating a second copy.

---

## Share with your friend

1. Start the server.
2. The black window shows a **"For your friend"** link, for example:
   `http://192.168.1.5:8000`
3. Send that link to your friend on WhatsApp.
4. **Important:** both devices must be on the same Wi-Fi or hotspot.
5. The first time, Windows Firewall may ask for permission — click **Allow access**.

The same link also appears at the bottom of the site, with a **Copy** button.

> On a phone, open the link and use the browser menu's **"Add to Home screen"**
> to make it feel like an app.

---

## Use it over the internet (temporary link)

If your friend is not on the same Wi-Fi, you can create a temporary public link.

1. Start the local server first: double-click **`Start Streak Duo.bat`**.
2. Double-click **`Start Public Link.bat`**.
3. Wait a few seconds. A link like
   `https://something-something.trycloudflare.com` appears in the window.
4. Send that HTTPS link to your friend. It works from anywhere.
5. Keep both windows open while the site is being used.
   Press `Ctrl + C` in the public-link window to stop it.

**Important things to know**

- The public link is **temporary**. It changes every time you restart it.
- It only works while this computer is on, the local server is running,
  and the public-link window is open.
- There is **no login**. Anyone who has the link can view and edit the data,
  so only share it with your friend.
- Your data still stays in `data.json` on this computer.
- For a permanent address, see the Render section below.

---

## Use it over the internet (permanent link) ✅

**Live site: https://streak-duo.onrender.com**

This copy of the project is deployed on [Render](https://render.com) as a free web
service, so it opens from any device — a phone on mobile data, your friend's
laptop, anywhere. It does not need your computer to be on.

- **Code:** public GitHub repo `ashu630yadav-crypto/streak-duo`
- **Data:** private GitHub repo `ashu630yadav-crypto/streak-duo-data`
  (your `data.json` is stored there, so it survives restarts and redeploys)
- **Region:** Singapore · **Plan:** Free
- **Health check:** `/api/health`

### How the hosted data works

When the `STREAK_DATA_REPO` and `STREAK_GITHUB_TOKEN` environment variables are
set, the server reads and writes `data.json` in the private GitHub repository
instead of only the local filesystem. Without those variables the app behaves
exactly as it does locally — same code, same `data.json`.

### Redeploying

Push a change to the `main` branch of `streak-duo` and Render redeploys
automatically. Env vars are set in the Render dashboard under *Environment*.

> **Note:** Render free services spin down after ~15 minutes of inactivity, so the
> first request after idle can take up to about a minute. There is **no login** —
> anyone with the link can view and edit the data, so only share it with your friend.

---

## What you can do

- **Add, edit, and delete tasks** — give each habit an emoji.
- **Daily tick / cross** — `✓` means done, `✗` means missed.
  Click the same button again to clear the mark.
- **Fill in past days** — use the date picker or the `‹` `›` arrows.
  Future dates can't be marked.
- **Streaks** — how many consecutive days you've completed a task (🔥).
- **Weekly heatmap** — the last 7 days at a glance, for both people.
- **Friendly competition** — weekly leader 👑, total ticks, and today's progress.
- **Edit names** — click the ⚙️ button.
- **Auto-sync** — your friend's changes appear within about 3.5 seconds.
- **Backup** — use `⬇ Backup` in the footer to download all data as a JSON file.

---

## Where is the data saved?

In `data.json` inside this folder.

- To back up: click `⬇ Backup`, or simply copy `data.json`.
- To reset everything: stop the server, delete `data.json`, and start the server again.
  Fresh default data will be created.

---

## Files

```
streak-duo/
├── server.py                # tiny Python server (no install needed)
├── Start Streak Duo.bat     # double-click local launcher
├── Start Public Link.bat    # double-click temporary public link
├── data.json                # your data (created automatically)
├── requirements.txt         # empty — Render runs pip install -r on it
├── render.yaml              # Render blueprint (free, Singapore)
├── README.md
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

---

## Troubleshooting

**The site won't open / "site can't be reached"**
- The black window may have been closed — start it again.
- If port 8000 is busy, the server automatically uses the next free port.
  Use the link printed in the window.

**My friend's link doesn't work**
- Are you both on the same Wi-Fi?
- Did you allow Python through Windows Firewall?
- A guest Wi-Fi network may isolate devices. Try a phone hotspot instead.

**The public link doesn't work**
- Start `Start Streak Duo.bat` first, then `Start Public Link.bat`.
- Keep both windows open. Closing either one stops the public link.
- The link is temporary — restarting the public link creates a new address.

**I lost my data**
- Check that `data.json` is still in this folder.
- If you have a backup, stop the server, replace `data.json`, and start it again.

**How do I add it to my phone's home screen?**
- Chrome: ⋮ menu → *Add to Home screen*
- Safari: Share → *Add to Home Screen*

---

Made for two people — a little progress, every day. 🔥
