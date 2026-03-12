# Node.js DevOps Project

A containerized Node.js REST API backed by **MongoDB** (persistent data) and **Redis** (caching), orchestrated with **Docker Compose** and deployed via a full **CI/CD pipeline** using GitHub Actions.

---

## Project Structure

```
node-devops-project/
├── app.js                         # Express application
├── package.json
├── Dockerfile                     # Multi-stage production Dockerfile
├── docker-compose.yml             # Docker Compose (app + MongoDB + Redis)
├── .env.example                   # Environment variable template
├── .env                           # Your local config (git-ignored)
├── .dockerignore
├── .eslintrc.json                 # ESLint config
├── jest.config.js                 # Jest config
├── tests/
│   └── app.test.js                # Unit tests (mocked DB + Redis)
├── .github/
│   └── workflows/
│       └── ci-cd.yml              # GitHub Actions CI/CD pipeline
└── README.md
```

---

## Endpoints

| Method | Path      | Description                                      |
|--------|-----------|--------------------------------------------------|
| GET    | `/`       | Returns a welcome message (Redis-cached)         |
| GET    | `/health` | Returns health status of app, MongoDB, and Redis |
| GET    | `/data`   | Returns items from MongoDB (Redis-cached 30s)    |

---

## Environment Variables

Copy `.env.example` to `.env` and adjust if needed:

```env
PORT=8090
NODE_ENV=development
MONGO_URI=mongodb://mongo:27017/devops_db
REDIS_HOST=redis
REDIS_PORT=6379
```

> **Important:** Inside Docker Compose, `REDIS_HOST=redis` and `MONGO_URI` uses `mongo` — these are the Docker service names used as hostnames on the internal network.

---

## Running Locally with Docker Compose

### Prerequisites
- [Docker](https://docs.docker.com/get-docker/) >= 24
- [Docker Compose](https://docs.docker.com/compose/) >= v2

### Step 1 — Clone the repository

```bash
git clone https://github.com/your-username/node-devops-project.git
cd node-devops-project
```

### Step 2 — Create the `.env` file

```bash
cp .env.example .env
```

### Step 3 — Build and start all services

```bash
docker compose up --build
```

For background mode:

```bash
docker compose up --build -d
```

### Step 4 — Verify the app is running

```bash
curl http://localhost:8090/
curl http://localhost:8090/health
```

### Stop all services

```bash
docker compose down
```

To also remove volumes (clears MongoDB data):

```bash
docker compose down -v
```

---

## Running Tests Locally

```bash
npm install
npm test
```

---

## CI/CD Pipeline (GitHub Actions)

The pipeline is defined in `.github/workflows/ci-cd.yml` and runs on every push or pull request to `main` or `develop`.

### Pipeline Stages

```
Push / PR
    │
    ▼
┌─────────┐
│  Lint   │  ESLint checks
└────┬────┘
     │
     ▼
┌──────────────┐
│  Unit Tests  │  Jest with mocked MongoDB + Redis
└──────┬───────┘
       │
       ▼
┌──────────────────────┐
│  Integration Tests   │  docker compose up → curl /health
└──────────┬───────────┘
           │  (main branch pushes only)
           ▼
┌──────────────────────────┐
│  Build & Push to GHCR   │  Multi-arch image (amd64 + arm64)
└──────────────┬───────────┘
               │
               ▼
┌──────────────────────────┐
│   Deploy to Staging      │  SSH → docker compose rolling update
└──────────────┬───────────┘
               │  (requires manual approval in GitHub Environments)
               ▼
┌──────────────────────────┐
│  Deploy to Production    │  SSH → docker compose rolling update
└──────────────────────────┘
```

### Required GitHub Secrets

Go to **Settings → Secrets and variables → Actions** and add:

| Secret | Description |
|---|---|
| `STAGING_HOST` | IP/hostname of the staging server |
| `STAGING_USER` | SSH username |
| `STAGING_SSH_KEY` | Private SSH key for staging |
| `MONGO_URI_STAGING` | MongoDB connection string for staging |
| `REDIS_HOST_STAGING` | Redis host for staging |
| `REDIS_PORT_STAGING` | Redis port for staging |
| `PRODUCTION_HOST` | IP/hostname of the production server |
| `PRODUCTION_USER` | SSH username |
| `PRODUCTION_SSH_KEY` | Private SSH key for production |
| `MONGO_URI_PRODUCTION` | MongoDB connection string for production |
| `REDIS_HOST_PRODUCTION` | Redis host for production |
| `REDIS_PORT_PRODUCTION` | Redis port for production |
| `APP_PORT` | Port the app runs on (e.g. `8090`) |

### Required GitHub Variables (non-secret)

| Variable | Description |
|---|---|
| `STAGING_URL` | Public URL of the staging environment |
| `PRODUCTION_URL` | Public URL of the production environment |

---

## Docker Image

The image is published to **GitHub Container Registry (GHCR)**:

```
ghcr.io/<your-github-username>/node-devops-app:latest
```

### Multi-stage Dockerfile

| Stage | Purpose |
|---|---|
| `deps` | Install only production `node_modules` |
| `builder` | Install all deps (for build/lint tools) |
| `production` | Final lean image with non-root user + healthcheck |

---

## Data Persistence

MongoDB data is stored in a named Docker volume (`mongo_data`). The volume survives container restarts and recreation:

```bash
# Inspect volume
docker volume inspect node-devops-project_mongo_data

# List all volumes
docker volume ls
```

---

## Health Checks

All three containers have Docker health checks configured:

| Service | Health Check |
|---|---|
| `app` | `wget http://localhost:8090/health` |
| `mongo` | `mongosh --eval "db.adminCommand('ping')"` |
| `redis` | `redis-cli ping` |

---

## Bonus Features Implemented

- **Multi-stage Docker build** — keeps the production image minimal
- **Non-root container user** — `nodeapp` user for security
- **Container health checks** — for all three services
- **JSON structured logging** with log rotation
- **Redis caching** with TTL on responses
- **CI/CD pipeline** with lint → unit test → integration test → build+push → staging → production
- **Multi-arch image** (`linux/amd64` + `linux/arm64`) via Docker Buildx
- **GitHub Container Registry** publishing
- **Environment-based deployments** using GitHub Environments
