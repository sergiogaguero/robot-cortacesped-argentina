#!/bin/sh
set -e
echo "→ Aplicando migraciones…"
npx prisma migrate deploy
echo "→ Sembrando la base si está vacía…"
npx tsx prisma/seed.ts --if-empty
echo "→ Iniciando la tienda en :${PORT:-3000}"
exec node server.js
