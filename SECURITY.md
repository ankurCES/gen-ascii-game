# Security policy

## Supported versions

Only the latest commit on `main` gets fixes.

## Report a problem

Please do not open a public issue. Use [Report a vulnerability](https://github.com/ankurCES/gen-ascii-game/security/advisories/new) on this repository. If that page is not available, contact the maintainer through [their GitHub profile](https://github.com/ankurCES) and ask for a private channel.

Say what you did, what happened, and what someone could do with it. You will get a reply as soon as the maintainer can, and credit in the fix if you want it.

## What the server is for

`engine/server.mjs` is a local tool. It listens on `127.0.0.1`, refuses other hosts, serves only the game folders, and keeps the model key on the server side. It has no accounts and no rate limits, so do not put it on the open internet as it is.

These matter most:

- A way to read `.env`, the model key, or a file outside the served folders
- A way for another website to use the local API
- A generated or shared `.jsonl` game that runs code in the browser or on the server
- A plugin loading from somewhere other than `engine/plugins/`

Plugins are code and run with full access. Only install ones you have read.
