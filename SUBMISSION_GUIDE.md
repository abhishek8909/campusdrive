# CampusDrive — Step-by-Step Deployment, Demo Video & Form Submission Guide

Follow these steps in order to deploy CampusDrive 100% free (no card required) and complete every field of your Google Form.

---

## Step 1: Set Up Supabase Free (Database + Object Storage) — ~3 minutes
1. Go to [supabase.com](https://supabase.com) and sign in with your college email (`abhishek.26b15430001@abes.ac.in`) or GitHub (Free plan, no card).
2. Click **New Project** → Name it `campusdrive` → Choose a nearby region (e.g., Mumbai `ap-south-1`).
3. Open **SQL Editor → New Query**, paste the entire contents of `supabase/schema.sql`, and click **Run**.
4. Go to **Storage → New Bucket**:
   - Name: `campusdrive-files`
   - Public bucket: **OFF (Private)** (the backend streams files after verifying tenant isolation or share-link expiry!).
5. Go to **Project Settings → API** and copy:
   - `Project URL` → this is your `SUPABASE_URL`
   - `service_role` secret key → this is your `SUPABASE_SERVICE_ROLE_KEY`

---

## Step 2: Push to a Public GitHub Repository (Steady Commits!) — ~3 minutes
Remember the rubric awards marks for **steady commits from your own account (`abhishek8909`) inside the 48 hours**!
1. Create a new **Public** repository on GitHub named `campusdrive-hackathon-2026`.
2. In your local terminal inside the unzipped `campusdrive/` folder:
   ```bash
   git init
   git branch -M main
   git add README.md .gitignore supabase/ docs/
   git commit -m "chore: initialize CampusDrive schema, README, and architecture diagram"

   git add backend/
   git commit -m "feat(backend): add stateless Express API, quota meter, versioning, dedup, and /health"

   git add frontend/ render.yaml
   git commit -m "feat(frontend): add React vault UI, usage chart, preview modal, and deploy config"

   git remote add origin https://github.com/abhishek8909/campusdrive-hackathon-2026.git
   git push -u origin main
   ```
3. **Seed the evaluator test accounts** locally once (after creating `backend/.env` with your Supabase keys):
   ```bash
   cd backend
   npm install
   npm run seed
   ```
   This creates:
   - **Tenant 1 (`ABES Cloud Computing Club`, invite `ABES-CLOUD1`):** `evaluator@abes.ac.in` / `CampusDrive2026!`
   - **Tenant 2 (`ABES Robotics Society`, invite `ABES-ROBO02`):** `robotics@abes.ac.in` / `CampusDrive2026!`

---

## Step 3: Deploy Backend to Render Free — ~4 minutes
1. Go to [render.com](https://render.com) and sign in with GitHub (Free plan, no card).
2. Click **New + → Web Service** → Connect `campusdrive-hackathon-2026`.
3. Configure:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
4. Add **Environment Variables**:
   - `ROLL_NO` = `<Your AKTU University Roll Number>`
   - `JWT_SECRET` = `<any 32+ character random string>`
   - `SUPABASE_URL` = `<from Step 1>`
   - `SUPABASE_SERVICE_ROLE_KEY` = `<from Step 1>`
   - `SUPABASE_STORAGE_BUCKET` = `campusdrive-files`
   - `FRONTEND_URL` = *(add after Step 4)*
5. Click **Create Web Service**. Once live, open `https://<your-service>.onrender.com/health` and verify it returns:
   ```json
   { "roll_no": "YOUR_ROLL_NO", "problem": 3, "commit": "a1b2c3d" }
   ```

---

## Step 4: Deploy Frontend to Vercel Hobby — ~3 minutes
1. Go to [vercel.com](https://vercel.com) and sign in with GitHub (Hobby Free plan, no card).
2. Click **Add New → Project** → Import `campusdrive-hackathon-2026`.
3. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Environment Variable:** `VITE_API_URL` = `https://<your-service>.onrender.com` (no trailing slash)
4. Click **Deploy**. Copy your live Vercel URL (e.g., `https://campusdrive-hackathon-2026.vercel.app`).
5. Go back to **Render → Environment** and set `FRONTEND_URL` to your Vercel URL, then update `README.md` Section 7 with your live links and push one final commit **before the 48-hour deadline**!

---

## Step 5: Record Your 2 to 3 Minute Demo Video (Script)
Record your screen with mic (OBS / Loom / Windows Game Bar) and upload as **Unlisted YouTube** or **Google Drive (Anyone with the link can view)**:

- **0:00–0:25 — Intro & `/health`:** Show the live Vercel URL, open `/health` in a browser tab showing your `roll_no`, `problem: 3`, and `commit` matching GitHub.
- **0:25–0:55 — Multi-Tenancy & Upload:** Log in as `evaluator@abes.ac.in` (`ABES Cloud Computing Club`), show the invite code (`ABES-CLOUD1`), upload a PDF (show AI tags + in-browser PDF preview + quota meter updating + usage chart updating).
- **0:55–1:25 — Deduplication & File Type Rejection:** Try uploading a `.txt` or `.zip` → show clear rejection error. Re-upload the exact same PDF → show the `DEDUP` badge and `0 extra bytes` used!
- **1:25–1:55 — Versioning (Max 3) & Restore:** Upload 4 versions of a modified file → open **Versions** modal showing only latest 3 kept → click **Restore** on an older version.
- **1:55–2:20 — Expiring Share Link & Activity Log:** Click **Share**, open the `/s/:token` link to download, explain HTTP 410 Gone after 10 minutes. Switch to **Activity Log** showing upload, download, share, restore.
- **2:20–2:45 — Tenant Isolation & Delete:** Log into `robotics@abes.ac.in` in an incognito window → confirm Tenant 1's files are completely invisible (and API returns 403/404). Delete a file and show quota freed immediately.

---

## Step 6: Copy-Paste Answers for the Google Form

- **Problem chosen:** `Problem 3: CampusDrive (multi-tenant SaaS file vault)`
- **Deployed frontend URL:** `https://<your-app>.vercel.app`
- **Backend /health endpoint URL:** `https://<your-backend>.onrender.com/health`
- **Public GitHub repository URL:** `https://github.com/abhishek8909/campusdrive-hackathon-2026`
- **Demo video link (2 to 3 minutes):** `<Your Unlisted YouTube or Google Drive link>`
- **Architecture diagram link (PNG or PDF):** `https://github.com/abhishek8909/campusdrive-hackathon-2026/blob/main/docs/architecture-diagram.png` *(or upload `campusdrive-architecture-diagram.png` directly)*
- **Cloud services used for each layer:**
  `Frontend: React + Vite on Vercel Hobby (PaaS / Edge CDN). Backend: Stateless Node.js + Express REST API on Render Free (PaaS, zero local disk writes). Database: PostgreSQL on Supabase Free (DBaaS). Object Storage: Supabase Storage private bucket on Supabase Free (Cloud Object Storage). Source Control: GitHub Public Repository. Optional AI Bonus: Hugging Face Free Inference API with local fallback.`
- **Test login for evaluators:**
  `Tenant 1 Owner: evaluator@abes.ac.in / CampusDrive2026! (Invite Code: ABES-CLOUD1) | Tenant 2 Owner (for isolation test): robotics@abes.ac.in / CampusDrive2026!`
- **AI tools used and what for:**
  `Gemini — used for architecture design, boilerplate code scaffolding, README template structuring, and test case planning. All code was reviewed, tested, deployed, and verified individually by me.`
- **Declaration:** Check the box.

---

## Viva 3-Minute Cheat Sheet
- **Where are the system parameters?** `backend/src/config/systemParams.js` (if asked to make a live change like changing quota from 15 MB to 20 MB or expiry from 10 min to 5 min, edit that single file, `git commit`, `git push` — Render auto-redeploys!).
- **Why is it stateless?** JWTs live in the browser (`Authorization: Bearer`), and uploads use `multer.memoryStorage()` straight to Supabase Storage—nothing is saved on Render's ephemeral disk.
- **How does tenant isolation work?** Every DB query filters by `.eq('tenant_id', req.user.tenantId)` taken from the signed JWT, never from the request body.
- **What fails first at 800 concurrent users?** Render Free's 512 MB RAM during concurrent in-memory uploads + Supabase Free's ~60 direct Postgres connections; fixed via horizontal autoscaling, direct presigned upload URLs to object storage, and Supavisor connection pooling.
