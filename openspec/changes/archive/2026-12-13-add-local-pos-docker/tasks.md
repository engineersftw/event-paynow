# Tasks

## 1. Local environment configuration

- [x] 1.1 Add dotenv to POS and load the optional package-local `.env` before the server and migration entry points read configuration. Add `env.example` with app and integration-test variables, ignore local environment files, and update the POS guide. Verify loading without a file, loading a fixture file, and precedence for values set by the process.

## 2. Docker build and local app

- [x] 2.1 Add the multi-stage POS Dockerfile and build-context exclusions. Build from the repository root with the pinned toolchain and frozen lockfile. Inspect the image for the POS server, migrations, compiled QR dependency, and non-root runtime, and verify that a local `.env` does not enter the image.
- [x] 2.2 Add the app and persistent PostgreSQL 16 services in `compose.yml` and document startup, shutdown, host-based development, and the Google callback. Verify Compose configuration, database readiness, migration before server startup, a successful `/healthz` response and sign-in page, and app data retention across container restarts.

## 3. Local PostgreSQL tests

- [x] 3.1 Add the separate disposable PostgreSQL test service and document starting it, setting `POS_TEST_DATABASE_URL`, installing Chromium, and running the Vitest integration project. With only the test service running, verify all PostgreSQL and Chromium tests execute and pass. Run the POS unit tests and Biome as regression checks.
