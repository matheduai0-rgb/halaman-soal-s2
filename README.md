# Halaman Soal Seleksi S2 — ujian terjadwal di GitHub Pages + Google Form

Situs statis (TypeScript + Vite + KaTeX) yang menampilkan soal dari **ekspor XML Moodle**
dengan rumus matematika, terbuka pada jadwal tertentu, dan menghasilkan
**lembar jawaban PDF** untuk diunggah peserta ke Google Form.

## Jadwal Seleksi S2 — 11 Desember 2026 (WIB)

| id | Ujian | Waktu | Soal |
|---|---|---|---|
| `tes-kemampuan-dasar` | Tes Kemampuan Dasar | 08.00–09.00 | `tkd-kalkulus.xml`, `tkd-logika.xml`, `tkd-statistika.xml` |
| `aljabar-linear` | Tes Bidang Aljabar Linear | 09.00–10.00 | `aljabar-linear.xml` (3 esai) |
| `analisis-real` | Tes Bidang Analisis Real | 10.00–11.00 | `analisis-real.xml` (3 esai) |
| `gladi` | GLADI (uji coba, bukan ujian) | 10 Des 14.00–23.59 | `gladi.xml` (4 soal contoh) |

Ujian ini mengulang ujian 10 Des (soal dan Google Form sama); konfigurasi 10 Des
dicadangkan di `soal/kuis-2026-12-10.json` untuk menilai unggahan hari itu.

Setiap ujian punya Google Form sendiri (lihat `soal/kuis.json`). Peserta mengerjakan semua soal kedua bidang.

**Petunjuk teknis untuk peserta** ada di halaman `#/petunjuk` (bagikan tautan
`https://matheduai0-rgb.github.io/halaman-soal-s2/#/petunjuk`). Isinya di `src/petunjuk.ts`;
jadwal dan tautan form di halaman itu dibaca otomatis dari data ujian.

## Alur ujian

| Jenis soal | Peserta mengerjakan di | Yang diunggah ke Google Form |
|---|---|---|
| Pilihan ganda, isian angka, pencocokan | halaman soal | PDF lembar jawaban (tombol **Unduh lembar jawaban (PDF)**) |
| Esai | kertas A4 | PDF hasil scan |

1. Sebelum `opensAt`: halaman hanya menampilkan hitung mundur.
2. Saat `opensAt`: muncul kolom **sandi**. Pengawas mengumumkan sandi (Zoom/WA/papan tulis);
   soal baru bisa dibaca setelah sandi dimasukkan.
3. Selama ujian: bilah **sisa waktu**; jawaban tersimpan otomatis di perangkat peserta.
4. Setelah `closesAt`: jawaban dikunci, tetapi PDF masih bisa diunduh. Batas unggah yang
   sebenarnya diatur dengan **menutup Google Form**. Waktu unduh tercatat di PDF.

Jam yang dipakai adalah jam server GitHub, bukan jam perangkat peserta.

## Konfigurasi: `soal/kuis.json`

```json
{
  "id": "tes-kemampuan-dasar",
  "title": "Tes Kemampuan Dasar — Desember 2026",
  "files": ["tkd-kalkulus.xml", "tkd-logika.xml", "tkd-statistika.xml"],
  "mode": "ujian",
  "opensAt": "2026-12-14T08:00:00+07:00",
  "closesAt": "2026-12-14T09:30:00+07:00",
  "formUrl": "https://forms.gle/…",
  "sandi": true
}
```

- `mode`: `"ujian"` (kunci jawaban tidak dikirim ke browser) atau `"latihan"` (ada tombol *Periksa*).
- `essayMode`: `"kertas"` (bawaan) atau `"ketik"` (peserta mengetik esai di halaman).
- `petunjuk`: daftar kalimat petunjuk tambahan yang ditampilkan di kotak Petunjuk.
- `sandi: true`: soal dienkripsi (AES-256). Sandi **tidak** ditulis di file mana pun,
  melainkan diberikan lewat variabel lingkungan saat membuat data.

## Mencoba di komputer sendiri (pratinjau)

```bash
npm install
npm run pratinjau    # buka http://localhost:5173
```

Semua ujian dibuka 30 detik setelah perintah dijalankan (durasinya sama dengan jadwal asli),
sandinya `pratinjau`. Data pratinjau disimpan di folder `pratinjau/` yang tidak di-commit, dan juga ditolak workflow GitHub, jadi tidak bisa terbit
tidak sengaja: jalankan `npm run soal` dengan sandi asli sebelum commit.

## Menyiapkan & menerbitkan soal

```bash
npm install
SANDI_TES_KEMAMPUAN_DASAR='sandi-1' SANDI_ALJABAR_LINEAR='sandi-2' SANDI_ANALISIS_REAL='sandi-3' SANDI_GLADI='sandi-4' npm run soal
npm run dev          # coba di http://localhost:5173
git add public/data && git commit -m "Soal ujian" && git push
```

Nama variabel: `SANDI_` + id kuis dalam huruf besar (`-` menjadi `_`).
Pakai sandi yang panjang dan tidak mudah ditebak; siapa pun bisa mengunduh file terenkripsinya.

**Yang di-commit ke GitHub hanya `public/data/` (terenkripsi).** File `soal/*.xml` di-*ignore*
agar soal asli tidak ikut terbit. Simpan cadangannya di tempat lain.

Penerbitan pertama: buat repo, push, lalu **Settings → Pages → Source: GitHub Actions**.
Situs: `https://<username>.github.io/<nama-repo>/`.

## Memeriksa situs setelah terbit

```bash
SANDI_TES_KEMAMPUAN_DASAR='…' SANDI_ALJABAR_LINEAR='…' SANDI_ANALISIS_REAL='…' SANDI_GLADI='…' npm run cek -- https://matheduai0-rgb.github.io/halaman-soal-s2/
```

Skrip ini membandingkan situs yang terbit dengan soal di komputer Anda: jadwal, tautan form,
enkripsi, kecocokan sandi, isi soal (harus sama persis dengan `soal/*.xml`), kunci jawaban
tidak ikut terbit, dan gambar. Semua harus ✓ sebelum tautan dibagikan ke peserta.

## Gladi (uji coba di situs asli)

Ujian `gladi` (4 soal contoh: pilihan ganda, isian angka, pencocokan, esai; `soal/gladi.xml`)
terbuka 10 Des 2026 14.00–23.59 WIB dengan sandi `SANDI_GLADI`, unggahan ke form TKD.
Alurnya: buka situs → sandi → kerjakan → unduh PDF → unggah ke form →
`npm run nilai -- gladi <folder>`. Setelah selesai: hapus entri `gladi` dari `soal/kuis.json`,
jalankan `npm run soal` lagi, commit, dan hapus respons uji di Google Form.

## Menyiapkan Google Form

- Satu form per ujian, dengan pertanyaan: Nama, Nomor peserta, dan **Unggah file**
  (batasi ke PDF, 1 file; untuk ujian esai, ukuran maksimum 10 MB atau lebih).
- Unggah file mewajibkan peserta **login akun Google**. Beri tahu peserta sebelum ujian.
- Tutup form (*Menerima respons: nonaktif*) beberapa menit setelah `closesAt`.

## Menilai lembar jawaban PDF secara otomatis

PDF lembar jawaban menyimpan data jawaban di dalamnya. Setelah ujian:

1. Di Google Drive, unduh folder unggahan form (zip), lalu ekstrak.
2. Jalankan:

```bash
npm run nilai -- tes-kemampuan-dasar ~/Unduhan/folder-unggahan hasil-tkd.csv
```

Hasilnya CSV (bisa dibuka di Excel/Sheets): nilai per soal, total, jawaban peserta,
tanda `terlambat` (diunduh setelah `closesAt`) dan `ganda` (unggah lebih dari sekali).
Kunci jawaban dibaca dari `soal/*.xml` di komputer Anda. Esai dinilai manual dari PDF scan.

## Keterbatasan

- Ini situs statis tanpa login: tidak bisa mencegah peserta bekerja sama atau membuka
  sumber lain. Pengawasan (mis. Zoom dengan kamera) tetap diperlukan.
- Jadwal buka hanya pengatur tampilan. Yang benar-benar melindungi soal adalah **sandi**.
- Peserta yang menghapus data browser atau berganti perangkat akan kehilangan jawaban
  yang belum diunduh sebagai PDF.
