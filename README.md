# ICISE Research Calendar 2027 — web edition ByBlackPhoenix

React calendar with the interactive research-network artwork.

- **Live site (Vercel):** static and read-only. No admin, no login, no API, so there is nothing online to break into.
- **Admin:** only on your own PC, through a small local server. Edits stay on your PC until you click
  **Publish**, which commits `public/data/calendar.json` to GitHub. Vercel then rebuilds automatically (~1 min).

```
Your PC: localhost:8081 (admin) ──Publish──▶ git commit + push ──▶ GitHub ──▶ Vercel rebuild ──▶ live site
```

## First-time setup

### 1. On your PC
1. Install **Node.js 18+** (https://nodejs.org) and **Git** (https://git-scm.com).
2. Double-click **`start-calendar.bat`**. The first run asks you to choose the admin password
   (it is stored hashed in `server\admin.json`, which is never committed).

### 2. Put the project on GitHub
In this folder (PowerShell or Git Bash):
```bash
git init -b main
git add .
git status            # CHECK: server/admin.json, server/data/, node_modules/, dist/ must NOT be listed
git commit -m "ICISE Calendar 2027"
```
Create an empty repository on GitHub (private is recommended), then:
```bash
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```
The first push opens a GitHub sign-in window. After that, Publish can push on its own.

### 3. Connect Vercel
1. vercel.com → **Add New → Project** → import the GitHub repo.
2. Project name: **`icise-byblackphoenix`** → your address becomes
   **`https://icise-byblackphoenix.vercel.app/ByBlackPhoenix/`** (the bare address redirects there).
3. Leave the build settings alone (`vercel.json` sets Vite, `npm run build` and `dist`). Click **Deploy**.

## Everyday use

1. Double-click `start-calendar.bat` and open **`http://localhost:8081/ByBlackPhoenix/`** → **Admin**.
2. Add, edit or delete entries and notes. A banner shows **"Unpublished changes"**.
3. Click **Publish** (in the banner or the Admin menu). After about a minute the live site shows the changes.

If Publish reports an error, the message says which step failed (not a git repo, no remote, sign-in).
Fix it and click Publish again; nothing is lost because the edits are already saved on your PC.

## How admin is locked down

- The Vercel build contains **no admin**: the site finds no API, switches to read-only mode and reads
  `data/calendar.json`. The Admin button never appears there.
- The local admin listens on `127.0.0.1:8081` only. It also rejects proxy/Cloudflare headers, foreign
  `Host`/`Origin` headers and cross-site requests.
- There is **no password change or reset in the website**. To change it, run `npm run set-password` on
  this PC (it asks for the current password). Forgot it? Delete `server\admin.json` and run it again.
- 5 wrong passwords lock login for 10 minutes. Sessions last 8 hours.

## Files that matter

| Path | What | In git? |
|------|------|---------|
| `server/data/calendar.json` | working copy of your edits (+ `.bak`) | no |
| `public/data/calendar.json` | **published** data the live site reads | **yes** (Publish updates it) |
| `server/admin.json` | admin password hash | **never** |
| `vercel.json` | build settings, `/ByBlackPhoenix/` path, security headers | yes |

Back up `server\data` occasionally. It's your only copy of anything not yet published.

## Optional: Cloudflare tunnel instead of / as well as Vercel
`start-tunnel-quick.bat` or `cloudflared/config.example.yml` share the local **read-only** port 8080.
Note: the tunnel shows edits instantly, Vercel only after Publish.

## Development
```bash
npm install
npm run build && npm start   # local server (ports 8080 public, 8081 admin)
npm run dev                  # http://localhost:5173/ByBlackPhoenix/ (API proxied to the admin port)
```
After changing anything in `src/`, run `npm run build` so the local server shows it. Vercel rebuilds on every push.
