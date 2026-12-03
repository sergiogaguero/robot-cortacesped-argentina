#!/bin/sh
set -e
echo "→ Aplicando migraciones…"
npx prisma migrate deploy
if [ "$SEED_DEMO" = "true" ]; then
  echo "→ Ambiente de prueba: sembrando datos y usuarios de ejemplo (solo la primera vez)…"
  npx tsx prisma/seed.ts --if-empty --demo
else
  echo "→ Sembrando la base si está vacía…"
  npx tsx prisma/seed.ts --if-empty
fi
echo "→ Iniciando la tienda en :${PORT:-3000}"
exec node server.js
