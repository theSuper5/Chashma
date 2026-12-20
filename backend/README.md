# Chashma backend: the shared fix library

A small FastAPI server that remembers fixes per page, so the next person who opens the same page gets them straight away.

Owner: Member 3.

## Run it (Windows, no Docker needed)

You need Python 3.11 or newer (`python --version`).

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

- If PowerShell refuses to run `Activate.ps1`, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
- On macOS/Linux, use `source .venv/bin/activate` instead.
- Next time, only the last two lines are needed (activate, then `uvicorn ...`).

Optional, for AI suggestions (Stage 4): copy `.env.example` to `.env` and add your Gemini key (see `docs/stage-4.md`). Never commit `.env`.

The server runs at **http://localhost:8000**. Open **http://localhost:8000/docs** for an interactive page where you can try every endpoint.

Data is stored in `backend/chashma.db` (one SQLite file, not committed to git). Delete it to start with an empty library.

## Run tests

```powershell
python -m pytest
```

To run the same tests against PostgreSQL (its test database is wiped), set `TEST_DATABASE_URL` first.

27 tests: saving and serving fixes, duplicates, layout changes, reports, review, rejecting unsafe attributes or typed values, and AI labelling with fake providers (no key or network needed).

## Going live

See `docs/deploy.md`: Vercel runs this backend (`vercel.json` is already here) and Supabase provides the PostgreSQL database. In public, set `ADMIN_TOKEN`; per-connection limits and a daily AI cap (`AI_DAILY_CAP`) protect the service (`app/limits.py`).

## Optional: PostgreSQL with Docker

```powershell
docker compose up --build
```

Starts PostgreSQL and the API together, on the same port 8000. Or point the API at any PostgreSQL with an environment variable:

```powershell
$env:DATABASE_URL="postgresql+psycopg://chashma:chashma@localhost:5432/chashma"
uvicorn app.main:app --reload
```

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Is the server up? |
| `GET /fixes?pattern=&fingerprint=` | Fixes to apply on this page (only `suggested` and `verified`) |
| `POST /fixes` | Save fixes the extension found; repeats count as sightings |
| `POST /fixes/{id}/report` | A user says this fix is wrong; it stops being served |
| `GET /review` | Fixes waiting for a person to check (for the Stage 5 dashboard) |
| `POST /review/{id}` | `{"decision": "verify"}` or `{"decision": "reject"}` |
| `GET /stats` | Counts for demos and slides |
| `POST /label` | AI suggests a name for one element (from the library if already known) |
| `GET /ai` | Is AI labelling on, and with which provider? |

## Files

| File | What it does |
| --- | --- |
| `app/main.py` | The API endpoints |
| `app/models.py` | Database tables: `pages` and `fixes` |
| `app/schemas.py` | Request/response shapes and the safety checks |
| `app/db.py` | Database connection (SQLite by default, PostgreSQL via `DATABASE_URL`); loads `.env` |
| `app/limits.py` | Daily AI cap, per-connection hourly limits, admin password for review |
| `vercel.json`, `.python-version` | Settings for hosting on Vercel |
| `app/ai.py` | AI providers: Gemini, mock (tests), off; the prompt; reading the AI's answer |
| `tests/` | Automatic tests (each test gets a fresh temporary database) |
| `Dockerfile`, `docker-compose.yml` | Optional: run with PostgreSQL in Docker |
