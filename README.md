# TraceX

TraceX is a digital-evidence investigation prototype. The frontend presents
case workspaces, evidence intake, entity review, and a knowledge graph. A
FastAPI backend provides the application API and Clerk authentication; a
separate FastAPI model service runs evidence processing and stores its output
in MongoDB.

## Project layout

- `frontend/` — React, TypeScript, and Vite application.
- `backend/` — FastAPI application, Clerk token verification, and
  backend-owned case metadata.
- `model/` — evidence-processing service and MongoDB/pipeline integrations.
- `frontend/src/types/schema.ts` — TypeScript representation of the canonical
  14-collection case data model.

The model service also maintains internal collections beyond those 14. Do not
change its pipeline or database behavior as part of frontend/backend setup.

## Requirements

- Node.js 20 or newer and npm.
- Python 3.10 or newer for the backend and model services.
- A MongoDB connection string.
- A Clerk development application. The frontend needs its publishable key;
  the backend needs its secret key and issuer. Keep secret keys out of frontend
  files and source control.
- The model service also needs its configured model-provider credentials.

## Configure local environment

Environment files are ignored by Git. Never commit or paste their secret values
into issues or chat.

### Frontend

In PowerShell, from the repository root:

```powershell
if (-not (Test-Path frontend\.env.local)) {
  Copy-Item frontend\.env.example frontend\.env.local
}
```

Set these values in `frontend/.env.local`:

```dotenv
VITE_CLERK_PUBLISHABLE_KEY=<Clerk development publishable key>
VITE_API_BASE_URL=http://127.0.0.1:8000
```

This is a Vite app: use the `VITE_` prefix. Do not put `CLERK_SECRET_KEY` in
this file.

### Backend

```powershell
if (-not (Test-Path backend\.env)) {
  Copy-Item backend\.env.example backend\.env
}
```

Set `CLERK_SECRET_KEY`, `CLERK_ISSUER`,
`CLERK_AUTHORIZED_PARTIES=http://127.0.0.1:5173`,
`FRONTEND_ORIGINS=http://127.0.0.1:5173`, `MONGO_URI_AUTH` for the metadata
cluster, `MONGO_URI` for the separate investigation cluster, and
`MODEL_SERVICE_URL=http://127.0.0.1:8001` in `backend/.env`. Set
`APP_METADATA_DATABASE=authdb` for the metadata database. Leave
`CLERK_AUDIENCE` empty unless an audience has been configured in Clerk.

### Model service

`model/config.py` loads the repository-root `.env` file and expects
`MONGO_URI`; evidence analysis may also require `GEMINI_API_KEY`. Configure
these there for the model process. Set `MONGO_URI` in both the root `.env` and
`backend/.env` to the investigation cluster; each service loads its own
environment file. The backend uses `MONGO_URI_AUTH` for metadata only.
The `model/requirements.txt` file is currently empty, so a fresh model-service
dependency installation is not defined by this repository yet.

## Run locally

Run each service in its own PowerShell terminal from the repository root.

### 1. Frontend

```powershell
Set-Location frontend
npm install
npm run dev -- --host 127.0.0.1
```

Open <http://127.0.0.1:5173>. Stop the service with **Ctrl+C**. Vite reads
environment values at startup, so restart it after changing `.env.local`.

### 2. Backend

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Check <http://127.0.0.1:8000/health> for backend health and
<http://127.0.0.1:8000/docs> for the current API. Stop with **Ctrl+C**.
Restart the backend after changing `backend/.env`.

### 3. Model service (when its dependencies are installed)

From a third terminal:

```powershell
Set-Location model
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8001
```

Check <http://127.0.0.1:8001/health>. The model service connects to MongoDB
during startup and will not start without valid model dependencies and its
required configuration.

## Current integration status

Clerk sign-in and backend token verification foundations are present. The
backend also has app-metadata routes. The full case CRUD, canonical collection
read, evidence upload, and person/graph editing flows are not yet connected
end-to-end. Those model-backed workflows remain gated on confirming that
model-produced records conform to the canonical schema; the backend must not
silently repair non-conforming model data.

## Build and tests

```powershell
Set-Location frontend
npm run build
```

```powershell
backend\.venv\Scripts\python.exe -m unittest discover -s backend\tests -v
```
