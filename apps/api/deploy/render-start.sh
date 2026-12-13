#!/bin/sh
set -eu
# A remote planner requires the database-backed Render profile. Missing configuration
# keeps normal deployments in search mode. Never use the public DB user for admission.
case "${AGENT_MODEL_ENABLED:-false}" in
  true)
    case ",${SPRING_PROFILES_ACTIVE:-}," in *,render,*) ;; *) exit 1 ;; esac
    : "${AGENT_DB_USERNAME:?Set the model quota identity}"
    : "${AGENT_DB_PASSWORD:?Set the model quota password}"
    : "${OPENROUTER_API_KEY:?Set a fresh server-side key}"
    case "$AGENT_DB_USERNAME" in root|*.root|avnadmin|"${DB_USERNAME:-}"|"${DB_ACCOUNT_USERNAME:-}"|"${DB_REVIEW_USERNAME:-}") exit 1 ;; esac
    ;;
  false) [ -z "${OPENROUTER_API_KEY:-}" ] || exit 1 ;;
  *) exit 1 ;;
esac
: "${DB_URL:?Set the external JDBC URL with verified TLS}"
# Do not print the URL: some JDBC URLs contain credentials.
case "$DB_URL" in jdbc:mysql://*) ;; *) echo 'Expected a MySQL JDBC URL.' >&2; exit 1 ;; esac
tls_modes="$(printf '%s' "$DB_URL" | tr '?&' '\n' | grep -i '^sslmode=' || true)"
if [ "$tls_modes" != 'sslMode=VERIFY_IDENTITY' ]; then
  echo 'External MySQL requires one unambiguous sslMode=VERIFY_IDENTITY.' >&2
  exit 1
fi
case "$(printf '%s' "$DB_URL" | tr '[:upper:]' '[:lower:]')" in
  *usessl=false*|*verifyservercertificate=false*)
    echo 'Conflicting or insecure JDBC TLS settings.' >&2; exit 1 ;;
esac
: "${DB_USERNAME:?Set a read-only database user}"
: "${DB_PASSWORD:?Set the read-only database password}"
case "$DB_USERNAME" in root|*.root|avnadmin) echo 'Do not run the public API with a database administrator.' >&2; exit 1 ;; esac
: "${WEB_ORIGIN:?Set the exact Cloudflare HTTPS frontend origin}"
case "$WEB_ORIGIN" in https://*) ;; *) echo 'WEB_ORIGIN must use HTTPS.' >&2; exit 1 ;; esac
# Explicit heap/native budgets for a 512 MiB trial. No unbounded JAVA_OPTS expansion.
exec java -Xms64m -Xmx224m -XX:MaxMetaspaceSize=128m -XX:ReservedCodeCacheSize=32m \
  -XX:MaxDirectMemorySize=16m -Xss512k -XX:+UseSerialGC -XX:ActiveProcessorCount=2 \
  -XX:+ExitOnOutOfMemoryError -jar /app/app.jar
