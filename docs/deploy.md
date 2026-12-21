# Deploying Chashma (making it live)

Three hosted parts, all on free plans:

| Part | Host | What it gives |
| --- | --- | --- |
| Fix library (backend, Gemini key) | Vercel, Python function, root folder `backend` | `https://<your-api>.vercel.app` |
| Database | Supabase PostgreSQL | private; only the backend connects |
| Landing page + privacy policy | Vercel, static, root folder `website` | `https://<your-site>.vercel.app` (the live link to submit) |
| Extension download | GitHub Release asset `chashma-extension.zip` | the landing page's download button |

Secrets (database password, Gemini key, admin password) are typed only into Supabase and Vercel. Never into chat, code, or commits.

## Step 0: before making the repo public

1. Check the licence in `LICENSE` (currently "All rights reserved"). Change it if the team prefers an open-source licence.
2. Confirm no secrets are in the history: `git log -p | findstr AIza` should print nothing.
3. GitHub → the Chashma repo → **Settings** → **General** → **Danger Zone** → **Change visibility** → **Public**.

## Step 1: Supabase (database)

1. Go to https://supabase.com and sign in with GitHub.
2. **New project**. Name: `chashma`. Database password: click **Generate**, then copy it into a safe place (a password manager). Region: **South Asia (Mumbai)**. Free plan.
3. When it's ready, click **Connect** (top of the project page).
4. Choose **Transaction pooler** and copy the **URI**. It looks like
   `postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`
5. Replace `[YOUR-PASSWORD]` with the database password. This full line is your `DATABASE_URL`. Keep it secret.

You don't need to create any tables: the backend creates them on its first request.

Free Supabase projects pause after a week with no activity. Open the project (or the live site) a day before judging.

## Step 2: Vercel, backend

1. Go to https://vercel.com and sign up with GitHub. Allow Vercel to access the `theSuper5/Chashma` repository (if your organisation asks, an owner approves).
2. **Add New** → **Project** → import `theSuper5/Chashma`.
3. **Project name:** for example `chashma-api`.
4. **Root Directory:** click **Edit** and choose `backend`.
5. **Environment Variables:** add these (name = value):
   - `DATABASE_URL` = the Supabase URI from step 1
   - `GEMINI_API_KEY` = your key from Google AI Studio
   - `GEMINI_MODEL` = the model you use locally (from your `.env`)
   - `ADMIN_TOKEN` = a long random password for the review endpoints (generate one; keep it in your password manager)
   - `IP_HASH_SALT` = any long random text
   - `AI_DAILY_CAP` = `300` (lower it if you want to protect your quota more)

   Do **not** set `SAVE_AI_CROPS` or `AI_PROVIDER` here.
6. **Deploy.** When it finishes, open `https://<your-api>.vercel.app/health` → `{"ok":true}`, and `/ai` → `"enabled": true, "provider": "gemini"`.

## Step 3: Vercel, website 

1. **Add New** → **Project** → import `theSuper5/Chashma` again.
2. **Project name:** for example `chashma`.
3. **Root Directory:** `website`. **Framework preset:** Other. No build command.
4. **Deploy.** Open the address: the landing page should appear, and `/privacy.html` the privacy policy.

## Step 4: point the extension at the live library

1. Edit `extension/release.config.json`:
   ```json
   {
     "libraryUrl": "https://<your-api>.vercel.app",
     "siteUrl": "https://<your-site>.vercel.app"
   }
   ```
   These are public addresses, safe to commit.
2. Package:
   ```powershell
   cd extension
   npm run package
   ```
   This makes `release\chashma-extension.zip` (folder `release` is ignored by git).

`npm run build` still uses `http://localhost:8000` for development.


## Step 5: publish the download

1. GitHub → Chashma → **Releases** → **Draft a new release**.
2. Tag `v0.5.0` (match `manifest.json`), title `Chashma 0.5.0`.
3. Attach `release\chashma-extension.zip` and **Publish release**.
4. On the landing page, the **Download Chashma for Chrome** button should now download it.

## Step 6: test like a new user

1. Open Chrome with a fresh profile (or a friend's computer).
2. Open the landing page → download → unzip → `chrome://extensions` → Developer mode → Load unpacked.
3. The welcome page should open and say *"Connected to the fix library. AI suggestions are available."*, with a link back to the website.
4. Open a portal, listen for Chashma's message, check the popup says *"Fix library: connected"*.

## Reviewing fixes on the live library

The `/review` endpoints need the admin password in an `X-Admin-Token` header. Until the dashboard exists, use `https://<your-api>.vercel.app/docs`, open a review endpoint, and add the header. Never put the admin password in the extension or the website.

## Protection that is already built in

- Daily AI cap for everyone together (`AI_DAILY_CAP`, default 300 calls a day).
- Per-connection hourly limits: 120 fix saves, 60 AI requests, 30 reports. Connections are identified only by a daily-changing hash.
- Only five safe accessibility attributes can ever be stored or applied.
- Review endpoints locked by `ADMIN_TOKEN` (and refused entirely on Vercel if it isn't set).
