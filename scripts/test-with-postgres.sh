#!/usr/bin/env bash
set -Eeuo pipefail

if ! command -v docker >/dev/null 2>&1; then
  echo "Fehler: docker ist für test:db erforderlich." >&2
  exit 1
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo "Fehler: openssl ist für ein zufälliges Testpasswort erforderlich." >&2
  exit 1
fi

db_name="galeriedutemps_test"
container="gdt-test-db-${$}-${RANDOM}"
password="$(openssl rand -hex 24)"

cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

docker run -d \
  --name "$container" \
  --label project=galeriedutemps \
  --label purpose=throwaway-test-db \
  -e POSTGRES_PASSWORD="$password" \
  -e POSTGRES_DB="$db_name" \
  -p 127.0.0.1::5432 \
  postgres:16-alpine >/dev/null

for _ in $(seq 1 30); do
  if docker exec "$container" pg_isready -U postgres -d "$db_name" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! docker exec "$container" pg_isready -U postgres -d "$db_name" >/dev/null 2>&1; then
  echo "Fehler: wegwerfbare PostgreSQL-Testdatenbank wurde nicht rechtzeitig bereit." >&2
  docker logs "$container" >&2 || true
  exit 1
fi

port="$(docker inspect -f '{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}' "$container")"
export TEST_DATABASE_URL="postgresql://postgres:${password}@127.0.0.1:${port}/${db_name}"
export NODE_ENV=test

echo "Test-DB bereit: PostgreSQL 16 auf localhost:${port} (Container wird automatisch entfernt)"
npm test -- "$@"
