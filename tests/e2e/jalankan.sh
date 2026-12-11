#!/usr/bin/env bash
# Uji layar dan serangan sisi web terhadap Supabase TIRUAN (tidak butuh akun Supabase).
# Prasyarat sekali saja:  npm i -D playwright && npx playwright install chromium
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-test
export LYNK_WEBHOOK_TOKEN=token-uji-0123456789abcdef0123456789
for P in 3100 54321; do
  if curl -s -o /dev/null "http://127.0.0.1:$P/"; then echo "Port $P sudah dipakai. Hentikan proses lama dulu (mis. pkill -f next-server)." >&2; exit 1; fi
done
OUT="${TMPDIR:-/tmp}/sistem-usaha-e2e"; mkdir -p "$OUT"
npm run build >/dev/null
node tests/e2e/mock.js >"$OUT/mock.log" 2>&1 & MOCK=$!
npx next start -p 3100 >"$OUT/next.log" 2>&1 & NEXT=$!
trap 'kill $MOCK $NEXT 2>/dev/null || true; pkill -f next-server 2>/dev/null || true' EXIT
for i in $(seq 1 30); do curl -sf http://127.0.0.1:3100/masuk >/dev/null && break; sleep 1; done
SP="$OUT" node tests/e2e/alur.js
SP="$OUT" node tests/e2e/tim-keamanan.js
SP="$OUT" node tests/e2e/offline.js
SP="$OUT" node tests/e2e/impor.js
SP="$OUT" node tests/e2e/langganan.js
SP="$OUT" node tests/e2e/lengkap.js
SP="$OUT" node tests/e2e/cafe.js
SP="$OUT" node tests/e2e/publik.js
SP="$OUT" node tests/e2e/qr.js
SP="$OUT" node tests/e2e/cetak.js
SP="$OUT" node tests/e2e/paket.js
SP="$OUT" node tests/e2e/absensi.js
SP="$OUT" node tests/e2e/akuntan.js
SP="$OUT" node tests/e2e/saldo.js
SP="$OUT" node tests/e2e/izin.js
SP="$OUT" node tests/e2e/pengingat.js
echo "Tangkapan layar ada di $OUT"
