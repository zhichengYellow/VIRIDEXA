# Render Free + external database trial · 2026-10-31

## Scope and current status

The TiDB full-data compatibility release has completed:41 business tables /849,690 rows,60,028 public plants and94,798 public source records. Real TiDB-backed and original MySQL-backed HTTP checks each passed16/16. Formal scientific facts remain0. See [the detailed TiDB acceptance report](TIDB_COMPATIBILITY_RELEASE.md).

The Vue frontend remains on Cloudflare. Render deployment files are ready for source-based deployment; **a Render backend has not yet been deployed**. Local Docker Hub image pulls timed out, so Linux512MiB container acceptance and real Cloudflare-to-Render session/CSRF checks remain pending. The existing local Compose deployment and static-only Cloudflare configuration remain available.

Use the repository-root `render.yaml` for Blueprint setup, or the manual Web Service fields below. The Blueprint selects **Free**, Docker, Singapore, `render,tidb`, and `/actuator/health`. Supply database credentials and Turnstile settings only through Render server-side environment settings. Never upload `.runtime/`, private data/backups, or a root/migrator credential to GitHub. Remote model calls remain disabled on Render Free until their quota ledger has durable storage.

### Database selection context

TiDB was selected because the full local MySQL allocation was approximately1,136.08MiB, exceeding Aiven Free's advertised1GB disk allowance before operational headroom. A curated Aiven subset was considered but not exported. TiDB's stored-procedure, JSON_TABLE, charset, permission and resource differences were then adapted and tested; the compatibility details are in the linked report. No records or evidence were deleted to fit a smaller database, and no paid capacity was enabled.

## Packaging delivered

- Repository-root `Dockerfile.render` builds Vue and Spring Boot and serves both under the Render domain. The final Java 21 runtime runs as UID 10001 and includes only the application JAR, startup script and public site assets. The earlier API-only Dockerfile remains available under `apps/api/`.
- `Dockerfile.render.dockerignore`: source-only build context; excludes local target artifacts, environment files and scientific inputs. Global API `.dockerignore` also correctly admits the actual release JAR for the existing Compose build.
- `deploy/render-start.sh`: explicit 224 MiB heap, 128 MiB metaspace, 32 MiB code cache, 16 MiB direct memory, 512 KiB thread stacks, Serial GC and exit-on-OOM. Requires verified external MySQL TLS and HTTPS frontend origin; refuses database administrator identity and remote-model credentials.
- `application-render.yml`: Render `$PORT`/0.0.0.0; readonly pool maximum 3/minimum idle 0; Tomcat max16/min2 threads; Flyway disabled in the running public service; secure session cookies; public health only, API docs disabled.
- `render.yaml`: optional Blueprint, `plan: free`, repository-root Docker context restricted by `Dockerfile.render.dockerignore`, manual deployments, no database/disk/paid resources declared, secrets requested from the operator.

The account/review pools retain their existing separate identities, max2/max3 connections and lazy minimum idle0. Maximum application pool connections are therefore 8, excluding any separately operated migration process. Do not replace these identities with an administrator to bypass cloud permissions.

## Render console

For Blueprint deployment, select repository `zhichengYellow/VIRIDEXA` and the repository-root `render.yaml`. Its Dockerfile/context paths are explicitly repository-relative.

For manual Web Service creation:

| Field | Value |
| --- | --- |
| Runtime | Docker |
| Plan | Free |
| Root Directory | Leave blank (repository root) |
| Dockerfile Path | `./Dockerfile.render` |
| Docker Build Context | `.` within that root |
| Health Check | `/actuator/health` |
| Auto deploy | Off for the trial |

Docker builds Vue and Maven itself. For an existing manually configured API service, update Root Directory and Docker Build Context in Settings, then use Manual Deploy → Deploy latest commit. Render provides `PORT` and `RENDER_EXTERNAL_URL`. When testing from Render directly with Turnstile enabled, allow the Render hostname in both the widget settings and `TURNSTILE_HOSTNAMES`.

Set these in server-side settings, never in Vue or Git:

- `WEB_ORIGIN`: exact HTTPS Cloudflare frontend origin, no path.
- `DB_URL`: `jdbc:mysql://<external-host>:<port>/viridexa?sslMode=VERIFY_IDENTITY&serverTimezone=UTC` plus provider-required certificate trust settings. Never use `useSSL=false` for the external database. If a private CA is required, provision a Java truststore via a Render secret file and configure its truststore location/password server-side; verification failure must be fixed by supplying the correct CA, not by disabling verification.
- `DB_USERNAME` / `DB_PASSWORD`: read-only public query identity, not root/avnadmin.
- `DB_ACCOUNT_USERNAME` / `DB_ACCOUNT_PASSWORD`, `DB_REVIEW_USERNAME` / `DB_REVIEW_PASSWORD`: separate least-privilege identities. Verify permitted procedure execution and review grants on the selected provider.
- Real production Turnstile site key, secret and exact frontend hostname are required by the Blueprint. Register the workers.dev hostname if it is the frontend entry point. Do not substitute official test credentials for production.
- Use `SPRING_PROFILES_ACTIVE=render,tidb` for the selected TiDB path; keep the default MySQL profile separate. Leave `AGENT_MODEL_ENABLED=false` and omit the key until the optional database ledger below has been commissioned.

If startup reports a JDBC connection failure, verify the TiDB Starter instance status and remaining free request and storage quota. Check that its public endpoint is enabled, and, if its IP allowlist is restricted, compare it against the current outbound ranges shown for the Render service. Compare the Render JDBC hostname, port and schema with the TiDB connection dialog and keep `sslMode=VERIFY_IDENTITY`. Use the non-admin public reader when testing connectivity. Keep the spending limit at zero if the deployment must remain free.

The Render profile gives the public pool up to 20 seconds to acquire a connection and leaves connection creation to the pool. With the TiDB profile active, the startup safety gate still waits for a real connection and checks foreign keys, check constraints and read-only grants. This accommodates a slow connection and preserves fail-closed startup for persistent connection failures or unsafe permissions.

Database schema/data preparation and dedicated migration authorization must precede API deployment. Automatic startup migrations are deliberately disabled: a successful health check does not prove that a new empty database has the required schema/data. The dedicated `scripts/tidb/` tools support the tested TiDB path; the original local-Docker provisioning scripts must not be assumed to create remote users.

## Cloudflare connection (optional configuration)

The default `apps/web/wrangler.jsonc` serves the site and proxies API calls. The static-only demonstration uses `apps/web/wrangler.static.jsonc`. The older `wrangler.render.jsonc` command remains supported:

```sh
cd apps/web
npm ci
npm run build
npx wrangler deploy --config wrangler.render.jsonc --dry-run
# Actual publishing is a separate step after configuring API_ORIGIN.
# npx wrangler deploy --config wrangler.render.jsonc
```

Set Worker server-side `API_ORIGIN` to the exact HTTPS `https://<service>.onrender.com` origin, no path. No database credentials are sent to Cloudflare/Vue. The Worker forwards API requests and the exact public `/actuator/health` path to the fixed origin; static SPA assets still use the asset binding. Missing origin gives **503 JSON**, rather than pretending an HTML SPA fallback is an API.

The bridge preserves browser session cookies, Origin and CSRF tokens; strips client-supplied forwarding headers; refuses redirects, arbitrary upstreams and unsupported methods; limits request body to 64 KiB and upstream wait to 25s; API responses use `no-store`. It contains no model/database logic. Proxy tests are deterministic mocks, not a live cloud login/CSRF integration result. Once deployed, verify actual login, register, logout, CSRF rejection and review authorization through the frontend origin before declaring the connection complete.

Do not configure wildcard trusted proxy CIDRs or blindly trust forwarded client IPs. This bridge does not yet establish an authenticated true-client-IP chain to Render, so backend IP limits can group visitors behind a proxy. Account quotas still apply; shared-IP false positives need verification during live acceptance. Do not relax those checks to make the demo appear successful.

The full-stack image and Cloudflare build include the 63 WebP derivatives listed by `apps/web/public/media/attribution.json`. The browser fetches these at `/media/*` with attribution and plant identity provided by the API. Distribute only listed derivatives with their attribution. Keep original images, protected evidence and database snapshots outside the build.

## Free-tier persistence and availability

Render Free may lose sessions, conversations and local per-task/token counters on redeploy. The default is authenticated domain retrieval only. The Render model path uses a separate durable ledger for every outbound inference request, including individual tool rounds. Provisioning the ledger does not enable inference.

### Optional free-only OpenRouter on Render

1. With a migration identity, apply [V27](../apps/api/src/main/resources/db/migration/V27__openrouter_admission.sql) once to the application schema. Render disables Flyway. For an existing TiDB baseline apply just this migration through the authorized database change process. Never overwrite or re-seed an existing ledger.
2. Provision a distinct login with only SELECT and UPDATE on `agent_model_budget`. Check that the table has exactly the seeded row with id 1. Keep the public reader, review and account roles unchanged.
3. Keep the verified TLS DB URL and `SPRING_PROFILES_ACTIVE=render,tidb`. Set `AGENT_DB_USERNAME` and `AGENT_DB_PASSWORD` in Render, then set a **new** server-only `OPENROUTER_API_KEY` and `AGENT_MODEL_ENABLED=true` together. Never reuse a chat-exposed key. Leave the model and allowlist at `openrouter/free`. No credits, automatic payments or paid fallback. Leave disabled if zero-cost routing cannot be guaranteed.
4. Check `/api/v1/agent/meta` and a signed-in multi-tool question. A configured model is not proof of actual use. Simple introductions deliberately use retrieval. Check the trace, actual model and returned cost. Disable the flag and remove the key together to turn remote inference off.
5. A revision-checked write reserves before send, using database time. Limits are 30/site/day and 10/user/day (Asia/Shanghai), 5/site/rolling minute. The ledger keeps up to 31 days of hashed owner IDs and usage records. Network failures count. A missing table, conflict or unresolved reservation prevents further sends. If a deployment dies mid-request, reconcile the pending ID against provider records before an authorized operator releases it. Never reset attempt history. A cost or identity discrepancy requires investigation before re-enabling.
6. From repo root run `python3 scripts/deploy/check_model_ledger_mysql.py` for a disposable loopback MySQL test. It sends no model requests. This test does not certify a live TiDB grant or provider connection.

The Worker times out after25s; a sleeping Render backend may take longer to wake, producing a truthful 504 and requiring retry. No artificial traffic generator is included to defeat free-service sleep policy. The public API may have larger first-query delays than the static frontend. This is a free demonstration trial, not a promise of always-on production availability.

## Initial packaging measurements (historical; current results below)

- Maven `verify` offline against the existing local dependency cache: **177 passed, 0 failed/errors/skipped**; JAR approximately39 MiB. This does not execute the separately managed MySQL integration suites.
- Five isolated packaging/guard tests passed: memory flags, remote-model refusal, verified/ambiguous TLS handling, HTTPS frontend and source-only/non-root image configuration.
- Frontend tests: **59 passed, 0 failed/skipped**, including four proxy tests for fixed upstreams, cookies/CSRF preservation, spoofed forwarding headers, no-store, request size, methods, failure and redirect handling.
- Frontend production build and static-asset audit passed:44 files,2,631,488 bytes. Existing large ECharts lazy-chunk warning remains.
- Optional Cloudflare proxy Wrangler dry-run passed. Local Wrangler check: `/api/v1/plants` without API_ORIGIN returned503 JSON; `/technology` returned200 SPA HTML. No cloud upload occurred.
- Single local host JVM trial, same Render low-memory flags/profile against the existing local MySQL using localhost-only non-TLS connection: health ready5.6s; sampled peak RSS199.86 MiB; real `Ginkgo` search200/930bytes/5178.89ms; security metadata200/23.13ms. No model calls. Process stopped after checks. These are single observations, **not p95, not Linux512MiB cgroup proof, and not a claimed percentage improvement**. Raw local logs/results stay in ignored `reports/render-trial/`.
- Full Docker image build attempted but **not passed**: Docker Hub authorization/token fetch timed out before base images could be downloaded. No Docker global configuration was changed, and no volumes/images were pruned to mask the error. Consequently no runtime image size or actual Render cold start is claimed.
- Current source/render configurations do not publish new facts, alter source files, erase scientific history or replace the current database.

## Remaining deployment steps

1. TiDB migration, full import, integrity/permission checks and repeat-import verification have passed. Confirm the actual free-plan spending settings and remaining allowance in the provider console; SQL tests cannot establish billing configuration.
2. Deploy the Free Render service from this repository and provide only the separate runtime credentials plus the production Turnstile settings.
3. Complete a real image build and512MiB container/cloud acceptance; the local Docker Hub connection issue is still unresolved.
4. Configure Cloudflare's server-side API_ORIGIN and publish the optional bridge. Verify login/session/CSRF, Turnstile, query limits, first-wake retries, shared-proxy IP behavior and dynamic-media limitations end-to-end.

Official references (checked2026-10-31):

- https://render.com/docs/docker
- https://render.com/docs/web-services
- https://render.com/docs/free
- https://render.com/docs/blueprint-spec
- https://aiven.io/docs/products/mysql/concepts/mysql-free-tier
- https://docs.pingcap.com/tidbcloud/mysql-compatibility/

## TiDB actual compatibility update · 2026-10-31

Verified TLS, dedicated target Flyway V1–V4, table-scoped least-privilege runtime identities and isolated real TiDB registration transaction tests have now run successfully. The target is Starter8.5.3; CHECK was enabled and actual CHECK/FK rejection verified. The8.5.3 column-grant syntax did not provide usable column INSERT, so Starter uses the explicit table-scoped template. The public datasource remains SELECT-only. Target ASCII hash keys retain their ASCII domain through CHECK guards after charset conversion for JSON comparisons.

Use `SPRING_PROFILES_ACTIVE=render,tidb` and the server-only values in ignored `.runtime/render-tidb.env`; **do not deploy the migrator/root credentials**. Do not copy `.runtime` into the image or Git. The TiDB profile suppresses unsupported JDBC READ ONLY propagation; direct readonly database grants enforce the boundary. Full import/verification and current acceptance status are tracked in [the TiDB report](TIDB_COMPATIBILITY_RELEASE.md). This supersedes the earlier requirement to wait for8.5.6 before any compatibility trial.

Maven now passes184 tests, current frontend rerun59 tests/build/static audit passes, and6 Render packaging tests pass. A Render service, public API origin, real Turnstile deployment and512MiB Linux container acceptance are still separate pending steps; database compatibility success does not claim the website backend is online.

The full target import has now passed:41 business tables /849,690 rows;60,028 public plants;94,798 public source records;23,701 public Chinese-named plants;0 formal scientific facts. Reimport applied0 new batches and all content/state checks still matched. Real TiDB-backed and source MySQL-backed HTTP smoke checks both passed16/16 after JOIN-ON compatibility, graph-memory and bounded TiDB timeout fixes. These are local JVM-to-database checks, not a deployed Render service or live Cloudflare integration. See the TiDB report for actual one-shot timings and known free-instance limits. `region: singapore` is set in the optional Blueprint; no measured deployed latency gain is claimed.
