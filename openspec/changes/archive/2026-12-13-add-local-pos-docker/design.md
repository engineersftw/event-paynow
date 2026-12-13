# Design

## Context

The POS already builds a self-contained Node release with compiled server and migration entry points, Drizzle metadata, and the shared QR package. The server accepts a loopback HTTP origin for local development. The integration suite uses `POS_TEST_DATABASE_URL`, isolated PostgreSQL schemas, and a fake Google identity provider.

## Goals / Non-Goals

**Goals**

- Make local startup repeatable from a checkout, with a database that persists between runs.
- Make the PostgreSQL integration suite runnable independently of the app and its data.
- Use the same local environment file for the server and migration command.

**Non-Goals**

- Production hosting changes, a new authentication flow, or changes to GitHub Actions.

## Decisions

1. **Reuse the POS release in a multi-stage Docker build.** Place the Dockerfile at `apps/pos/Dockerfile` and use the repository root as the build context so pnpm can resolve the shared QR library and frozen lockfile. Use Node 24 in the build and runtime stages. Install the workspace's pinned pnpm version, build `paynow-pos`, and produce the same production-only bundle used for standalone deployment. Copy that bundle into the runtime stage and run it as the image's non-root Node user. Limit the build context and exclude local environment files, installed dependencies, and generated build output. [Docker build context and ignore files](https://docs.docker.com/build/building/context/#dockerignore-files)
2. **Run Express and PostgreSQL together in Compose.** Place `compose.yml` in `apps/pos/`. Use PostgreSQL 16 with a named volume for app data and a readiness check. Once PostgreSQL is healthy, start the app container with the packaged Drizzle migration command followed by the Node server. If the migration fails, startup stops. Bind the web port to loopback, defaulting to `http://localhost:3000`. Use the Compose database service name for the container connection. Expose the dev database on loopback port 5434 for running the app directly with Node. [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/)
3. **Provide an independent test database.** Add a PostgreSQL 16 service under a test profile with a separate database and test-only credentials, reachable from the host on loopback port 5435. Keep its data disposable. Developers start only the test database and run the existing POS Vitest integration project from the host with the documented `POS_TEST_DATABASE_URL`. Install Chromium through the existing pinned Playwright CLI. The test database service and tests require no Google credentials.
4. **Load dotenv at the two application entry points.** Resolve the optional `.env` relative to the POS package or extracted release directory, following the migration module's existing path convention. Load it before reading configuration and preserve values already supplied by the environment. Keep the configuration parser independent of file access. Document how to copy `env.example` to `.env` and ignore the local file in Git and the Docker build. [dotenv configuration and precedence](https://github.com/motdotla/dotenv#config)
5. **Keep browser and container addresses distinct.** In `env.example`, list `DATABASE_URL`, `POS_ORIGIN`, `PORT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and the integration-only `POS_TEST_DATABASE_URL`. Use host-side defaults for the database URLs and placeholder Google credentials. Compose supplies the app database's internal URL explicitly. Use a Google Web OAuth client with the exact local callback, `http://localhost:3000/auth/callback` by default. The browser URL, configured origin, and registered redirect must agree when changing the port or hostname. [Google OAuth redirect URIs](https://developers.google.com/identity/protocols/oauth2/web-server)

## Risks / Trade-offs

- Container startup can race PostgreSQL or start with an incomplete schema. Wait for the database health check and fail startup if the migration exits unsuccessfully.
- A test command pointed at the app database can mix test and local application data. Document the separate Compose service and connection string and verify the integration run with the app stopped.
- Local credentials can leak into an image or commit. Keep the template free of real credentials and verify the `.env` exclusion in both Git and Docker.

## Migration Plan

A developer can start the new stack from the POS folder and use the existing standalone commands for a host-based run. The container executes the existing migration entry point against its local volume. The developer can stop and recreate containers while retaining app data in that volume.
