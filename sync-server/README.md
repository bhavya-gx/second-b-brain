# Sync server (optional)

Second B Brain works without any server. This folder is only needed if you want
your phone and laptop to share the same history.

## How it works

- Turning on sync in the app creates a random **sync code** on your device.
- The app turns that code into an encryption key and a storage id, in the browser.
- It encrypts your sessions, papers and categories, and sends only the scrambled text.
- The server stores one encrypted blob per id. It never receives the code, so it cannot read anything.
- Another device with the same code downloads the blob, decrypts it and merges the two histories.

There are no accounts. Anyone who has a sync code can read that data, so codes should be kept private.

## Deploy it on Vercel

1. Create a new Vercel project from this repository and set its **Root Directory** to `sync-server`.
2. In the project, open **Storage**, create a **Blob** store and connect it to the project.
3. If the app is hosted somewhere other than `https://bhavya-gx.github.io`, add an
   `ALLOWED_ORIGINS` environment variable with the app's origin (comma-separated for several).
4. Deploy. The endpoint is `https://<your-project>.vercel.app/api/sync`.
5. In `app.js`, set `SYNC_URL` to that address, and bump the cache name in `sw.js`.

## Things to know before switching it on

- The endpoint is public: anyone can store up to 3 MB per id. Watch your Blob usage, and add
  rate limiting (for example Vercel Firewall rules) if the app gets popular.
- Stored blobs are never deleted automatically.
- This server code has been checked against a local stand-in with the same request format,
  not yet against a live Vercel deployment. Test with two devices before announcing it.
