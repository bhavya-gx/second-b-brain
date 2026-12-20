# Second B Brain

A free productivity tracker with three things in it:

- **Deep focus.** Start a timer when you sit down to work. It counts every minute, by category.
- **Heat maps.** Your history as a year of coloured days, a weekly chart, and the hours you work best.
- **Research.** A reading list that picks a random paper for you, asks one question at a time, and keeps your notes, quotes and citations.

New in 1.5: finishing a session saves straight away (with Undo), tabs at the bottom on phones, week / month / year views, weekly goals per category, a recap picture you can share, a searchable paper library, home-screen shortcuts, a backup reminder, and a feedback form that needs no account.

Also in the box: sample data to try it out, a chime when you reach your focus target, undo for anything you delete, a lighter look for slower phones, and paper details filled in from a DOI or arXiv link.

No account. No server. Everything you track is saved in your own browser, on your own device.

## Use it

Open the app in your browser, then install it so it sits on your home screen and works offline:

- **iPhone or iPad:** open it in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the menu, then **Install app**.
- **Mac or Windows:** open it in Chrome or Edge and click the install icon in the address bar, or use **Settings → Install** inside the app.

## Download it and run it yourself

1. Click **Code → Download ZIP** on GitHub and unzip it.
2. In that folder, run `python3 -m http.server 8000`.
3. Open `http://localhost:8000`.

There is nothing to build and nothing to install: it is plain HTML, CSS and JavaScript. To host your own copy, put the folder on any static host (GitHub Pages, Netlify, Vercel).

## Your data

- Saved in this browser's storage only. There is no tracking and no account.
- **Send feedback** sends only the message you type (plus the app version and any contact you choose to add) to a small private inbox; the code is in `feedback-server/`. Nothing from your tracker goes with it. If you host your own copy, set `FEEDBACK_API` in `app.js` to your own inbox or to `''` to use GitHub issues.
- Apart from that, the only time the app contacts another service is when you ask it to: **Fill in** on the add-paper form sends that DOI or arXiv id to Crossref or DataCite to fetch the title and authors.
- Sync between devices is optional, off by default and self-hosted: you run your own small server from `sync-server/` and enter its address in **Settings → Sync devices**. Everything is encrypted in your browser before it is sent. See [sync-server/README.md](sync-server/README.md).
- Clearing your browser data, or deleting the installed app, deletes your history. Use **Settings → Export backup** first, and **Restore backup** to bring it back or move to another device.
- Each device keeps its own copy. There is no sync between devices yet.

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css` | The page and its look |
| `core.js` | The logic with no screen attached: time parsing, heat map, streaks, paper picking |
| `app.js` | The screens, the timer and saving |
| `sw.js`, `manifest.json` | Offline support and installing |
| `tests/smoke.py` | A browser test that clicks through the whole app |

To run the test, serve the folder on port 8766, start Chrome with `--remote-debugging-port=9333`, then run `python3 tests/smoke.py`.

## Licence

MIT. The starter reading list links to papers by their own authors; delete or replace them freely.
