# Tasks

## 1. Version the POS Container deployment

- [x] 1.1 Add the POS Worker entry point and Wrangler config source with the POS hostname, singleton Container routing, Express port, and runtime bindings. Verify request forwarding, cold-start readiness, rejection of a different hostname, and Wrangler packaging with a Docker-enabled runner.
- [x] 1.2 Package the Supabase root CA at a stable path in the production image and reuse it on the migration runner. Verify both paths are readable, the POS image builds from the workspace root, and the local Compose build still works. Document the certificate source and rotation procedure in the POS guide.

## 2. Automate migration and publication

- [x] 2.1 Add `Deploy POS` with manual dispatch, a `main` job and environment guard, and release-wide concurrency. Verify the workflow with an Actions linter and check that PR events and non-`main` dispatches cannot start the production job.
- [x] 2.2 Set up pinned pnpm, Node and Docker in the workflow, validate the release configuration, build the selected commit, and invoke `paynow-pos migrate` with the migration-only TLS URL. Run the existing POS migration tests against disposable PostgreSQL to verify the baseline and retry behavior.
- [x] 2.3 Deploy with pinned Wrangler only after the migration succeeds, submitting the runtime TLS URL and Google secret as Worker secrets. Use a forced migration failure with disposable credentials or stubbed deployment to verify that the publish step is skipped, and check that secrets stay out of the build context and logs.
- [x] 2.4 Add bounded HTTPS `/healthz` verification after deploy and exercise both a successful response and a timeout against a test endpoint. Update the POS guide with the environment variables and secrets, role grants, Google callback, dispatch procedure, checkout smoke test, and retry and rollback steps.

## Workflow follow-up

- Once the workflow is merged and production configuration is available, dispatch it on `main` to initialize **POS PayNow** and deploy the Worker. Verify the database migration journal, public health, and a checkout with Google sign-in. Confirm that a second dispatch skips recorded migrations.
