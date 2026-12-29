#!/usr/bin/env bash
# Pindahkan pembayaran LLK versi web (V1) ke Midtrans PRODUCTION. Dijalankan PEMILIK di Google Cloud Shell:
#   bash tools/midtrans-production.sh          → pindah ke mode asli
#   bash tools/midtrans-production.sh --batal  → kembali ke pengaturan sebelumnya
# - Server Key diketik/ditempel saat diminta (tidak tampil di layar) dan hanya disimpan di functions/.env.
# - Hanya memasang 3 fungsi Midtrans; fungsi lain (masa coba, pengingat, Play) TIDAK ikut berubah.
# - LLK Lembaga (V2) tetap mode uji coba: kunci lama dipindah ke MIDTRANS_V2_SERVER_KEY.
set -euo pipefail
cd "$(dirname "$0")/../functions"
umask 077
ENVF=.env; BAK="$HOME/.llk-env-sebelum-production"
FUNGSI=functions:createMidtransTransaction,functions:midtransWebhook,functions:checkMidtransPayment
get(){ grep -E "^$1=" "$ENVF" | tail -1 | cut -d= -f2- | tr -d "\"'\r" || true; }
put(){ local t; t=$(mktemp); grep -vE "^$1=" "$ENVF" > "$t" || true; [ -z "$(tail -c1 "$t")" ] || echo >> "$t"; printf '%s=%s\n' "$1" "$2" >> "$t"; cat "$t" > "$ENVF"; rm -f "$t"; }
pasang(){ npx -y firebase-tools@13 deploy --only "$FUNGSI" --project llk-67a30; }

[ -f "$ENVF" ] || { echo "BERHENTI: functions/.env tidak ada. Belum ada yang diubah."; exit 1; }
if [ "${1:-}" = "--batal" ]; then
  [ -f "$BAK" ] || { echo "Tidak ada cadangan untuk dikembalikan."; exit 1; }
  cp "$BAK" "$ENVF"; pasang; echo "SELESAI: kembali ke pengaturan sebelumnya."; exit 0
fi

LAMA=$(get MIDTRANS_SERVER_KEY)
[ -n "$LAMA" ] || { echo "BERHENTI: MIDTRANS_SERVER_KEY lama tidak ditemukan. Belum ada yang diubah."; exit 1; }
read -rsp "Tempel Server Key PRODUCTION Midtrans lalu tekan Enter (tidak akan terlihat): " BARU; echo
BARU=$(printf '%s' "$BARU" | tr -d '[:space:]')
# Awalan kunci buatan baru tidak didokumentasikan Midtrans; penentunya cek langsung di bawah.
case "$BARU" in
  ""|SB-*|*client*) echo "BERHENTI: itu bukan Server Key production. Belum ada yang diubah."; exit 1;;
  *[!A-Za-z0-9_.-]*) echo "BERHENTI: isi yang ditempel bukan kunci Midtrans. Belum ada yang diubah."; exit 1;;
esac

# Cek kunci ke Midtrans (hanya bertanya status order yang tidak ada; kunci lewat stdin, bukan argumen).
JAWAB=$(printf 'user = "%s:"\n' "$BARU" | curl -sS -m 20 -K - -H 'Accept: application/json' https://api.midtrans.com/v2/LLK-CEK-KUNCI/status || true)
case "$JAWAB" in
  *'"404"'*) echo "Kunci diterima Midtrans mode asli.";;
  *'"403"'*) echo "BERHENTI: izin Core API kunci ini belum Read. Belum ada yang diubah."; exit 1;;
  *) echo "BERHENTI: kunci belum diterima Midtrans mode asli. Belum ada yang diubah."; exit 1;;
esac

echo "Menjalankan tes…"; npm ci --silent --no-audit --no-fund; npm test >/tmp/llk-tes.log 2>&1 || { tail -30 /tmp/llk-tes.log; echo "BERHENTI: tes gagal. Belum ada yang diubah."; exit 1; }

if [ "$(get MIDTRANS_IS_PRODUCTION)" != "true" ]; then
  cp "$ENVF" "$BAK"
  [ -n "$(get MIDTRANS_V2_SERVER_KEY)" ] || put MIDTRANS_V2_SERVER_KEY "$LAMA"
fi
put MIDTRANS_SERVER_KEY "$BARU"
put MIDTRANS_IS_PRODUCTION true
if pasang; then echo "SELESAI: pembayaran web LLK sekarang mode asli."
else echo "GAGAL memasang. Jalankan: bash tools/midtrans-production.sh --batal"; exit 1; fi
