# XXL-JOB Admin Modern UI (`/v2/`)

An optional, side-by-side modern web console for `xxl-job-admin` built with **React 19 + TypeScript + Vite 6 + Ant Design 6 + Tailwind CSS v4 + Monaco Editor**.

The legacy FreeMarker / AdminLTE console at `/` remains completely untouched and 100% compatible.

## Development

```bash
cd xxl-job-admin/frontend
pnpm install
pnpm dev
```

By default Vite serves the SPA at `http://localhost:5173/v2/` and proxies API requests to `http://127.0.0.1:8080`. Override the backend target via `VITE_API_TARGET`.

## Production Build & Maven Embedding

```bash
cd xxl-job-admin/frontend
pnpm build
```

When `xxl-job-admin/frontend/dist/index.html` exists, the Maven profile `embed-modern-ui` in `xxl-job-admin/pom.xml` activates automatically during `mvn package` and copies `frontend/dist/` into `classpath:/static/v2/`. Without `frontend/dist/index.html`, standard `mvn package` runs identically to upstream without requiring Node.js.

## Docker Quickstart (Admin + MySQL + Live Sample Executor)

```bash
# 1. Build the frontend bundle
(cd xxl-job-admin/frontend && pnpm install --frozen-lockfile && pnpm build)

# 2. Build & start MySQL 8.4 + xxl-job-admin + xxl-job-executor-sample-springboot
docker compose -f docker/docker-compose.modern-ui.yml up -d --build
```

Open `http://127.0.0.1:8088/v2/` (default credentials: `admin` / `123456`).

## Quality Checks & E2E Tests

```bash
cd xxl-job-admin/frontend
pnpm exec tsc --noEmit
pnpm exec biome check .

# Run end-to-end tests against a running xxl-job-admin instance (requires agent-browser)
XXL_JOB_BASE_URL=http://127.0.0.1:8088/v2/ pnpm test:e2e
```
