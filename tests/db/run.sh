#!/usr/bin/env bash
# Lanza las pruebas de base de datos.
#
#   ./tests/db/run.sh                 → contra el Supabase local (Docker)
#   DB_URL=postgres://... ./run.sh    → contra el que le digas (p. ej. producción)
#
# No deja rastro: todo va dentro de una transacción que acaba en ROLLBACK.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL="$AQUI/rls.sql"

if [ -n "${DB_URL:-}" ]; then
  command -v psql >/dev/null 2>&1 || {
    echo "Necesitas psql para lanzarlas contra una base remota." >&2
    exit 1
  }
  exec psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$SQL"
fi

CONTENEDOR="$(docker ps --filter 'name=supabase_db_' --format '{{.Names}}' | head -1)"
if [ -z "$CONTENEDOR" ]; then
  echo "" >&2
  echo "  No encuentro el contenedor de la base de datos." >&2
  echo "  Arranca el Supabase local con \`supabase start\`," >&2
  echo "  o pasa DB_URL=postgres://... para otra base." >&2
  echo "" >&2
  exit 1
fi

docker exec -i "$CONTENEDOR" psql -U postgres -v ON_ERROR_STOP=1 < "$SQL"
