# CampusDrive — Multi-Tenant SaaS File Vault

## 1. Project Overview

- **Project Name:** CampusDrive
- **Student Name:** Abhishek Singh
- **University Roll Number:** `[YOUR_UNIVERSITY_ROLL_NO]`
- **Problem Chosen:** Problem 3 — CampusDrive (Multi-tenant SaaS file vault)
- **Summary (≤ 15 words):** Multi-tenant cloud file vault for ABES clubs with quotas, versioning, deduplication, and expiring links.

---

## 2. System Parameters

All system parameters are stored in a single configuration file: **`backend/src/config/systemParams.js`**.

| Parameter | Value | Config Key in `systemParams.js` |
| :--- | :--- | :--- |
| **Quota per tenant** | `15 MB` (`15,728,640` bytes) | `QUOTA_MB`, `QUOTA_BYTES` |
| **Share-link expiry** | `10 minutes` | `SHARE_LINK_EXPIRY_MINUTES` |
| **Versions kept** | `3` (older versions deleted automatically) | `MAX_VERSIONS_KEPT` |
| **Allowed file types** | `PDF, PNG, JPG, DOCX` (anything else rejected) | `ALLOWED_EXTENSIONS`, `ALLOWED_MIME_TYPES` |

---

## 3. Technical Architecture

![CampusDrive Architecture Diagram](./docs/architecture-diagram.png)

### Cloud Layers, Platforms, and Service Models

| Layer | Technology | Platform (Free Tier) | Service Model | Why This Model & Platform |
| :--- | :--- | :--- | :--- | :--- |
| **Application (End-User)** | CampusDrive Web App | Delivered over HTTPS | **SaaS** | Multi-tenant software shared by all ABES clubs/departments on one deployment with isolated data and measured 15 MB quotas. |
| **Frontend (UI)** | React 18 + Vite + Tailwind CSS | **Vercel Hobby** | **PaaS** (Managed Static/Edge Hosting) | Zero-ops Git-triggered builds, automatic HTTPS, and global CDN caching with zero server management. |
| **Backend (REST API)** | Node.js + Express (Stateless) | **Render Free** | **PaaS** | Managed Node.js runtime; uses `multer.memoryStorage()` and JWTs so zero state or files ever touch the ephemeral local disk. |
| **Database** | PostgreSQL | **Supabase Free** | **PaaS (DBaaS)** | Managed relational database storing tenants, users, file metadata, versions, SHA-256 hashes, share links, and activity logs. |
| **Object Storage** | S3-compatible Bucket (`campusdrive-files`) | **Supabase Storage** | **PaaS / Cloud Object Storage** | Durable cloud object storage decoupled from the stateless backend; files survive Render restarts and redeploys. |
| **Optional AI Bonus** | PDF Auto-Tagging & Summary | **Hugging Face Inference API (Free)** + local fallback | **SaaS / AI API** | Card-free serverless model inference for summarizing uploaded PDFs without managing GPUs. |

### Key Cloud Computing Concepts Demonstrated (Units 1–3)
- **Multi-Tenancy & Tenant Isolation:** Every database table includes `tenant_id`, and every authenticated query filters by `req.user.tenantId` extracted from the signed JWT. Attempting to access another tenant's file ID or usage endpoint returns `403`/`404`.
- **Stateless Design for PaaS:** No sessions in RAM, no files on local disk (`multer.memoryStorage()` streams buffers straight to Supabase Storage). Restarting or redeploying Render loses zero data.
- **Resource Pooling & Measured Service:** All clubs share one compute pool and one storage bucket, metered per tenant to 15 MB with SHA-256 deduplication and usage-over-time tracking.

---

## 4. Proof of Zero Cost

Every service used in CampusDrive runs strictly on free plans:

- **Vercel Hobby (Frontend):** Free personal plan (100 GB bandwidth/month).
- **Render Free (Backend API):** Free web service (750 instance hours/month; sleeps after 15 min idle).
- **Supabase Free (PostgreSQL + Object Storage):** Free tier (500 MB Postgres, 1 GB file storage, 5 GB egress).
- **GitHub Free (Source Control):** Public repository on personal account.
- **Hugging Face Free Inference API (Optional AI Bonus):** Card-free tier with automatic local fallback.

> **Confirmation:** No credit or debit card was entered on any platform, and no paid or pay-as-you-go plan or trial was started.

---

## 5. Scaling to 800 Users

If all **800 ABES students** opened CampusDrive simultaneously during a campus event or lab submission:

1. **What fails first:**
   - **Render Free single instance (512 MB RAM, 0.1 vCPU):** Because uploads are buffered in memory (`multer.memoryStorage()`) before forwarding to Supabase Storage, ~50–100 concurrent 5–10 MB uploads would exhaust the 512 MB RAM limit and trigger an Out-Of-Memory (OOM) crash, while the single Node.js event loop and cold-start wake time (~60s if sleeping) would cause HTTP 502/504 timeouts.
   - **Supabase Free Postgres connection limit (~60 direct connections):** Spikes in concurrent API calls could saturate database connections if connection pooling is not enabled.
   - **Supabase Free egress (5 GB/month) & storage (1 GB):** 800 active users downloading PDFs would quickly approach the 5 GB monthly egress cap.

2. **How cloud elasticity handles 800+ concurrent users:**
   - **Horizontal Auto-Scaling / Stateless Replicas:** Because the Express backend is 100% stateless (JWT auth, zero local disk), an orchestrator or PaaS autoscaler can spin up multiple API instances behind a load balancer instantly when CPU/memory crosses 70%.
   - **Direct-to-Storage Presigned URLs (Serverless Upload Pattern):** Moving file bytes off the API server by issuing short-lived Supabase signed upload/download URLs lets the browser transfer files directly to cloud object storage, dropping backend RAM usage by >95%.
   - **Database Connection Pooling & Read Replicas:** Enabling Supabase Supavisor (PgBouncer) transaction pooling multiplexes hundreds of short API queries over a small pool of Postgres connections.
   - **CDN Edge Caching:** Vercel's edge network already scales the React frontend to thousands of concurrent users with zero origin load.

---

## 6. Setup and API

### Running Locally

1. **Supabase Setup (Free Tier):**
   - Create a free Supabase project, open **SQL Editor**, and run `supabase/schema.sql`.
   - Go to **Storage → New Bucket**, create a **private** bucket named `campusdrive-files`.
2. **Backend Setup:**
   ```bash
   cd backend
   cp .env.example .env
   # Fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET, and ROLL_NO
   npm install
   npm run seed   # Creates evaluator@abes.ac.in / CampusDrive2026!
   npm test       # Runs unit tests for system parameters & rules
   npm start      # Runs on http://localhost:5000
   ```
3. **Frontend Setup:**
   ```bash
   cd frontend
   cp .env.example .env
   # Set VITE_API_URL=http://localhost:5000
   npm install
   npm run dev    # Runs on http://localhost:5173
   ```

### Environment Variables (`.env.example`)

**Backend (`backend/.env.example`):**
- `PORT` — Server port (default `5000`)
- `NODE_ENV` — Environment (`production` / `development`)
- `FRONTEND_URL` — Deployed Vercel frontend URL for CORS
- `ROLL_NO` — Student university roll number returned by `GET /health`
- `COMMIT_SHA` — Git short commit hash (auto-detected from `RENDER_GIT_COMMIT` on Render)
- `JWT_SECRET` — Secret key for signing stateless JWTs
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key (stored only in Render env vars)
- `SUPABASE_STORAGE_BUCKET` — Object storage bucket name (`campusdrive-files`)
- `HF_API_TOKEN` — *(Optional)* Free Hugging Face API token for PDF AI summaries

**Frontend (`frontend/.env.example`):**
- `VITE_API_URL` — Deployed Render backend base URL

### REST API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns `{ "roll_no", "problem": 3, "commit" }` |
| `POST` | `/api/auth/signup-tenant` | Public | Create a new tenant (club/dept) and owner account; returns invite code |
| `POST` | `/api/auth/join-tenant` | Public | Join an existing tenant as `member` using an invite code |
| `POST` | `/api/auth/login` | Public | Authenticate user and return stateless JWT |
| `GET` | `/api/auth/me` | JWT | Return current user and tenant metadata |
| `POST` | `/api/files` | JWT | Upload file (PDF/PNG/JPG/DOCX) to Supabase Storage with 15 MB quota, SHA-256 dedup, versioning (max 3), and PDF AI tags |
| `GET` | `/api/files` | JWT | List all files belonging strictly to the caller's tenant |
| `GET` | `/api/files/:id/download` | JWT | Tenant-isolated download (or inline browser preview with `?preview=1`) |
| `GET` | `/api/files/:id/versions` | JWT | List up to 3 kept versions of a file |
| `POST` | `/api/files/:id/versions/:versionId/restore` | JWT | Restore an older version as the active version |
| `DELETE` | `/api/files/:id` | JWT | Delete file and versions, freeing object storage and quota immediately |
| `POST` | `/api/files/:id/share` | JWT | Generate a 10-minute expiring share link |
| `GET` | `/s/:token` | Public | Download via share link; returns `HTTP 410 Gone` after 10 minutes |
| `GET` | `/api/tenants/:id/usage` | JWT | Tenant-isolated quota meter, dedup savings, usage chart history, and activity log |

---

## 7. Important Links

- **Live Demo (Frontend):** `[PASTE_VERCEL_URL_HERE]`
- **Backend `/health` Endpoint:** `[PASTE_RENDER_URL_HERE]/health`
- **Public GitHub Repository:** `https://github.com/abhishek8909/[YOUR_REPO_NAME]`
- **Demo Video (2–3 min):** `[PASTE_UNLISTED_YOUTUBE_OR_DRIVE_LINK_HERE]`

---

## 8. Declaration

I confirm that this project is my own individual work completed within the 48-hour hackathon window, using only free-tier cloud plans with no payment card entered, and that I understand and can explain every file and live-modify any parameter during the viva.

- **AI Tools Used:** Gemini (used for architecture planning, boilerplate code scaffolding, README structuring, and testing guidance; all code reviewed, tested, deployed, and verified by me).
