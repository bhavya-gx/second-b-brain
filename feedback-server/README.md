# Feedback inbox (optional)

A tiny endpoint that lets people send written feedback from inside the app without an account.
Each message is saved as one private file in a Vercel Blob store. It keeps only what the person
typed (plus the app version and whether they used the installed app): no address, cookie or device details.

If you host your own copy of the app, deploy this folder as its own Vercel project (Root Directory
`feedback-server`), connect a **private** Blob store, set `ALLOWED_ORIGINS` to your app's address,
and put the endpoint's address in `FEEDBACK_API` in `app.js`. Leave `FEEDBACK_API` empty to send
people to GitHub issues instead.

Read the messages in the Vercel dashboard (Storage → your store → `feedback/`).
