#!/usr/bin/env bash
# Buat kunci baca absen untuk pemeriksa pengingat les (worker llk-onesignal-bridge). Dijalankan PEMILIK di Google Cloud Shell.
#   bash kunci-pengingat.sh          → buat kunci baru dan tampilkan untuk disalin ke Cloudflare
#   bash kunci-pengingat.sh --cabut  → matikan semua kunci robot ini
# Izin robot hanya SATU: datastore.entities.get (membaca dokumen). Tidak bisa mengubah, menghapus, atau mendaftar isi database.
# Kunci tidak disimpan di berkas mana pun setelah skrip selesai.
set -euo pipefail
P=llk-67a30; NAMA=llk-pengingat-baca; ROLE=llkPengingatBaca; SA="$NAMA@$P.iam.gserviceaccount.com"
umask 077; D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
g(){ gcloud --project="$P" --quiet "$@"; }
lama(){ g iam service-accounts keys list --iam-account="$SA" --managed-by=user --format='value(name.basename())'; }

g projects describe "$P" >/dev/null 2>&1 || { echo "BERHENTI: akun Google ini tidak punya akses ke proyek $P. Ganti ke akun pemilik Firebase LLK (foto profil di kanan atas). Belum ada yang diubah."; exit 1; }

if [ "${1:-}" = "--cabut" ]; then
  for k in $(lama); do g iam service-accounts keys delete "$k" --iam-account="$SA"; done
  echo "SELESAI: semua kunci dimatikan. Pengingat les tetap terkirim seperti biasa, tanpa pengecekan absen."; exit 0
fi

echo "1/3 Menyiapkan izin (hanya membaca)…"
if g iam roles describe "$ROLE" >/dev/null 2>&1; then g iam roles update "$ROLE" --permissions=datastore.entities.get --stage=GA >/dev/null
else g iam roles create "$ROLE" --title="LLK pengingat: baca absen" --permissions=datastore.entities.get --stage=GA >/dev/null; fi
echo "2/3 Menyiapkan robot…"
if ! g iam service-accounts describe "$SA" >/dev/null 2>&1; then
  g iam service-accounts create "$NAMA" --display-name="LLK pengingat (baca absen)" >/dev/null; sleep "${JEDA:-10}"
fi
g projects add-iam-policy-binding "$P" --member="serviceAccount:$SA" --role="projects/$P/roles/$ROLE" --condition=None >/dev/null
echo "3/3 Membuat kunci…"
TUA=$(lama)
g iam service-accounts keys create "$D/k.json" --iam-account="$SA" >/dev/null 2>&1 || { echo "BERHENTI: Google menolak membuat kunci. Kirim tulisan ini ke Claude."; exit 1; }
for k in $TUA; do g iam service-accounts keys delete "$k" --iam-account="$SA" >/dev/null 2>&1 || true; done

echo; echo "Salin SEMUA huruf di antara dua garis (tanpa garisnya), lalu tempel ke Cloudflare:"
echo "------------------------------------------------------------"
base64 -w0 "$D/k.json"; echo
echo "------------------------------------------------------------"
echo "RAHASIA: jangan dikirim lewat chat dan jangan difoto. Setelah ditempel, ketik: clear"
