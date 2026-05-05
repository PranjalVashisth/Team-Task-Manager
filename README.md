# Team Task Manager (Full-Stack)

Full-stack web app to create projects, manage team members, assign tasks, and track progress with role-based access control (Admin/Member).

## Tech Stack

- Backend: Python + FastAPI, SQLAlchemy, Alembic, PostgreSQL, JWT auth
- Frontend: React + Vite + TypeScript
- Deployment: Railway via Dockerfile (1 service for app + 1 PostgreSQL plugin)

## Features

- Authentication: Signup/Login/Me (JWT)
- Projects: Create/list/update/delete
- Team management: Add/remove members, per-project roles (ADMIN/MEMBER)
- Tasks: Create/assign/update status, due dates, overdue tracking
- Dashboard: My tasks by status + overdue tasks
- Validations: Zod request validation

## Local Development

### 1) Requirements

- Node.js 20+ (frontend)
- Python 3.11+ (backend)
- PostgreSQL (local or Docker)

### 2) Setup

```bash
cd team-task-manager
cp backend/.env.example backend/.env
```

Edit `backend/.env` and set:

- `DATABASE_URL` (PostgreSQL connection string)
- `JWT_SECRET`
- `CORS_ORIGIN` (e.g. `http://localhost:5173`)

### 3) Install deps

Frontend:

```bash
npm install
```

Backend:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 4) Migrate DB (Alembic)

```bash
cd backend
alembic upgrade head
```

Optional: seed demo user/project:

```bash
cd backend
python3 -m app.seed
```

### 5) Run (2 terminals)

Backend:

```bash
cd backend
uvicorn app.main:app --reload --port 8080
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Or run both:

```bash
npm run dev
```

Frontend: `http://localhost:5173`  
API health: `http://localhost:8080/api/health`

## Railway Deployment (Mandatory)

This repo includes a `team-task-manager/Dockerfile` for a single-service deploy that:

1) builds the React frontend  
2) copies it into the FastAPI container  
3) runs Alembic migrations on startup, then serves the app

### 1) Create a Railway project

- New Project → Deploy from GitHub repo (this repo)

### 2) Add PostgreSQL

- Add plugin → PostgreSQL
- Copy the provided `DATABASE_URL` into your service variables

### 3) Set service variables

In the app service variables:

- `DATABASE_URL` = from Railway PostgreSQL plugin
- `JWT_SECRET` = long random string
- `CORS_ORIGIN` = your Railway domain (optional)
- `PORT` = `8080` (Railway injects `PORT`; keep `run.sh` using it)

### 4) Configure build & start

Railway auto-detects `Dockerfile`. No custom build/start commands needed.

## Demo Script (2–5 min)

1. Signup/Login
2. Create a project (becomes Admin)
3. Add a teammate by email
4. Create tasks, assign, change status
5. Dashboard: show overdue & status counts

## API Overview

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:projectId`
- `PATCH /api/projects/:projectId`
- `DELETE /api/projects/:projectId`
- `GET /api/projects/:projectId/members`
- `POST /api/projects/:projectId/members`
- `DELETE /api/projects/:projectId/members/:userId`
- `GET /api/projects/:projectId/tasks`
- `POST /api/projects/:projectId/tasks`
- `PATCH /api/projects/:projectId/tasks/:taskId`
- `DELETE /api/projects/:projectId/tasks/:taskId`
- `GET /api/dashboard`

## Notes

- `backend_node/` is a previous Node.js backend scaffold kept for reference; the active backend is `backend/` (FastAPI).
