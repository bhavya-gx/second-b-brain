# Your own sync server

Second B Brain works without any server. Run one of these only if you want your phone and
laptop to share the same history. Each person (or family, or team) runs their own, so nobody
else holds your data.

## How it works

- You enter your server's address in the app: **Settings → Sync devices**.
- **Turn on sync** creates a random sync code on your device.
- The app turns that code into an encryption key, in your browser, and sends only scrambled text.
- The server keeps one encrypted file per code. It never receives the code, so it cannot read anything.
- On your other device, paste what **Copy setup** gave you. It downloads, decrypts and merges the two histories.

There are no accounts. Anyone who has your sync code and server address can read that data, so keep them private.

## Pick one way to run it

The app is served over HTTPS, so your server needs an HTTPS address too. Options A and C give you one automatically.

### A. Vercel (free tier, no computer to keep running)

**Quickest:** [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fbhavya-gx%2Fsecond-b-brain&root-directory=sync-server&project-name=second-b-brain-sync&repository-name=second-b-brain-sync&stores=%5B%7B%22type%22%3A%22blob%22%2C%22access%22%3A%22private%22%7D%5D)

The button copies this repo to your GitHub account, sets the folder to `sync-server` and creates the private Blob store for you. When it finishes, your address is `https://<your-project>.vercel.app/api/sync`. (The button link follows Vercel's deploy-button docs; it has not been clicked through end to end, so if it misbehaves use the manual steps below.)

Or by hand:

1. Fork this repository on GitHub.
2. In Vercel, **Add New → Project**, pick your fork, and set **Root Directory** to `sync-server`.
3. In the new project open **Storage**, create a **Blob** store and connect it to the project, then redeploy.
4. Your address is `https://<your-project>.vercel.app/api/sync`.

### B. Any computer or server with Python 3.8+

```bash
python3 server.py
```

It listens on port 8787 and keeps its files in `data/`. Nothing to install. Put it behind HTTPS
with whatever you already use (a reverse proxy such as Caddy or nginx, or a tunnel), then use
`https://<your-domain>/api/sync` as the address.

Settings are environment variables: `PORT`, `HOST`, `DATA_DIR`, `ALLOWED_ORIGINS`,
`RATE_PER_MINUTE`, `TRUST_PROXY`. They are described at the top of `server.py`.

### C. Docker (Fly.io, Render, Railway, a NAS, a VPS…)

```bash
docker build -t sbb-sync .
```

```bash
docker run -d -p 8787:8787 -v sbb-sync-data:/data sbb-sync
```

Most container hosts will build the `Dockerfile` directly and give you an HTTPS address.

## If you host your own copy of the app

By default the server only answers the public app at `https://bhavya-gx.github.io`. If you serve
the app from somewhere else, set `ALLOWED_ORIGINS` to that address (comma-separated for several).

To pre-fill your server for everyone who uses your copy of the app, set `DEFAULT_SYNC_URL` in
`app.js` and bump the cache name in `sw.js`.

## Good to know

- The address is public: anyone who finds it can store up to 3 MB per code. The Python server
  limits each visitor to 120 requests a minute; on Vercel, add a firewall rule if you need one.
- Stored files are never deleted automatically. To wipe one device group, delete its file
  (Python/Docker: in `data/`; Vercel: in the Blob store under `sbb/`).
- Back up the `data/` folder if you rely on it. Every device also keeps its own full copy.
- The Python server is what the app's automated tests run against. The Vercel function has been checked on a live deployment with two devices syncing through it.
