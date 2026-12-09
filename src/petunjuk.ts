// Halaman "Petunjuk Teknis Ujian" untuk peserta (rute #/petunjuk).
// Jadwal dan tautan Google Form dibaca dari data/index.json, jadi selalu sama dengan halaman ujian.

import type { QuizMeta } from "./types.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Cara mengerjakan tiap ujian (soal terenkripsi, jadi jenis soal tidak bisa dibaca dari index.json).
const CARA: Record<string, string> = {
  "tes-kemampuan-dasar": "Pilihan ganda, isian, pencocokan: dikerjakan <b>di halaman soal</b>. Unggah PDF lembar jawaban.",
  "aljabar-linear": "Esai: dikerjakan <b>di kertas A4</b>. Unggah PDF hasil pindai.",
  "analisis-real": "Esai: dikerjakan <b>di kertas A4</b>. Unggah PDF hasil pindai.",
  gladi: "Uji coba (tidak dinilai): 3 soal di halaman + 1 esai di kertas.",
};

const jam = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).replace(":", ".");
const tanggal = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

function jadwal(list: QuizMeta[]) {
  const rows = [...list]
    .sort((a, b) => Date.parse(a.opensAt ?? "") - Date.parse(b.opensAt ?? ""))
    .map((q) => {
      const waktu = q.opensAt && q.closesAt ? `${tanggal(q.opensAt)}<br>${jam(q.opensAt)}–${jam(q.closesAt)} WIB` : "—";
      const form = q.formUrl ? `<a href="${esc(q.formUrl)}" target="_blank" rel="noopener">Google Form ↗</a>` : "—";
      return `<tr${q.id === "gladi" ? ' class="gladi"' : ""}>
        <td data-label="Ujian"><span><a href="#/kuis/${esc(q.id)}">${esc(q.title)}</a></span></td>
        <td data-label="Waktu"><span>${waktu}</span></td>
        <td data-label="Cara"><span>${CARA[q.id] ?? "—"}</span></td>
        <td data-label="Unggah ke"><span>${form}</span></td></tr>`;
    })
    .join("");
  return `<div class="table-wrap"><table class="jadwal">
    <thead><tr><th>Ujian</th><th>Waktu</th><th>Cara mengerjakan</th><th>Pengumpulan</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

export function petunjukHTML(list: QuizMeta[]): string {
  const gladi = list.find((q) => q.id === "gladi");
  const gladiTeks = gladi?.opensAt && gladi.closesAt
    ? ` pada ${tanggal(gladi.opensAt)} pukul ${jam(gladi.opensAt)}–${jam(gladi.closesAt)} WIB`
    : "";
  return `
<article class="petunjuk">
<h1>Petunjuk Teknis Ujian</h1>
<p class="lead">Seleksi Masuk Program Magister (S2) Matematika — Desember 2026. Bacalah seluruh petunjuk ini sebelum hari ujian.</p>

<h2>1. Jadwal ujian</h2>
${jadwal(list)}
<p class="note">Setiap ujian memiliki Google Form pengumpulan sendiri. Pastikan Anda mengunggah ke form yang sesuai.
Waktu yang dipakai situs adalah jam server, bukan jam perangkat Anda.</p>

<h2>2. Persiapan sebelum hari ujian</h2>
<ul>
  <li><b>Perangkat</b>: laptop/komputer (disarankan) atau ponsel/tablet dengan browser terbaru (Chrome, Firefox, Edge, atau Safari).</li>
  <li><b>Internet</b> yang stabil selama ujian. Siapkan cadangan (mis. paket data ponsel).</li>
  <li><b>Akun Google</b>: Google Form mewajibkan Anda masuk (login) akun Google untuk mengunggah file. Pastikan Anda sudah login di browser yang akan dipakai.</li>
  <li><b>Zoom</b> terpasang, dengan <b>kamera</b> dan mikrofon yang berfungsi.</li>
  <li><b>Kertas A4</b> polos/bergaris secukupnya dan pulpen bertinta gelap.</li>
  <li><b>Aplikasi pemindai ke PDF</b> di ponsel, mis. Adobe Scan, fitur <i>Pindai</i> di Google Drive, atau pemindai bawaan iPhone (aplikasi Notes/Files). Cobalah sebelum ujian.</li>
  <li><b>Ikuti gladi</b>${gladiTeks}: coba seluruh alur (masuk dengan sandi, kerjakan, unduh PDF, pindai, unggah ke form) agar tidak ada kendala saat ujian.</li>
</ul>

<h2>3. Saat ujian: Zoom dan sandi</h2>
<ol>
  <li>Masuk ke ruang Zoom yang diberikan panitia <b>paling lambat 15 menit</b> sebelum ujian dimulai.</li>
  <li><b>Kamera harus menyala</b> sepanjang ujian. Ikuti arahan pengawas mengenai posisi kamera.</li>
  <li>Soal dilindungi <b>sandi</b>. Sandi diumumkan pengawas di Zoom tepat saat ujian dibuka. Jangan membagikan sandi kepada siapa pun.</li>
  <li>Kerjakan secara mandiri. Tidak diperkenankan berkomunikasi dengan pihak lain selama ujian.</li>
</ol>

<h2>4. Langkah mengerjakan di halaman soal</h2>
<ol>
  <li>Buka situs ujian, lalu pilih ujian dari <a href="#/">Daftar Ujian</a>.</li>
  <li>Sebelum waktu mulai, halaman hanya menampilkan <b>hitung mundur</b>. Biarkan halaman terbuka.</li>
  <li>Saat ujian dibuka, masukkan <b>sandi</b> yang diumumkan pengawas, lalu tekan <b>Buka soal</b>.</li>
  <li>Bilah <b>Sisa waktu</b> di bagian atas menunjukkan waktu yang tersisa (berubah warna saat kurang dari 10 menit).</li>
</ol>

<h3>Tes Kemampuan Dasar (dikerjakan di halaman)</h3>
<ol>
  <li>Isi <b>Nama lengkap</b> dan <b>Nomor peserta</b> di bagian atas halaman.</li>
  <li>Jawab soal pilihan ganda, isian angka, dan pencocokan langsung di halaman. Jawaban <b>tersimpan otomatis di perangkat</b> Anda.</li>
  <li>Setelah selesai, tekan <b>Unduh lembar jawaban (PDF)</b> di bagian bawah halaman.</li>
  <li>Unggah file PDF tersebut ke Google Form Tes Kemampuan Dasar (tombol <b>Buka Google Form ↗</b>).</li>
</ol>
<div class="paper-note">⚠ Karena jawaban disimpan di browser: <b>jangan</b> memakai mode samaran/incognito, <b>jangan</b> berganti browser atau perangkat,
dan <b>jangan</b> menghapus data browser selama ujian. Jawaban yang belum diunduh sebagai PDF bisa hilang.</div>

<h3>Tes Bidang Aljabar Linear dan Analisis Real (esai di kertas)</h3>
<ol>
  <li>Kerjakan <b>semua soal</b> di kertas A4.</li>
  <li>Di <b>setiap lembar</b> tulis nama, nomor peserta, dan nomor halaman; tulis nomor soal pada setiap jawaban.</li>
  <li>Gunakan lembar terpisah untuk Aljabar Linear dan Analisis Real.</li>
  <li>Setelah waktu habis, pindai semua lembar menjadi <b>satu file PDF</b> per tes (urut sesuai nomor halaman, tulisan terbaca jelas).</li>
  <li>Unggah PDF Aljabar Linear ke form Aljabar Linear, dan PDF Analisis Real ke form Analisis Real.</li>
</ol>

<h2>5. Batas waktu dan pengumpulan</h2>
<ul>
  <li>Saat waktu habis, jawaban di halaman <b>terkunci</b>, tetapi lembar jawaban PDF masih bisa diunduh. Waktu pengunduhan tercatat di dalam PDF.</li>
  <li>Unggah PDF <b>segera</b> setelah selesai. Google Form ditutup beberapa menit setelah waktu ujian berakhir; unggahan setelah form ditutup tidak dapat diterima.</li>
  <li>Unggah <b>satu kali</b> saja per ujian, dengan file yang sudah lengkap.</li>
  <li>Simpan file PDF Anda sampai hasil seleksi diumumkan.</li>
</ul>

<h2>6. Jika ada kendala</h2>
<ul>
  <li>Segera hubungi pengawas melalui fitur <b>chat Zoom</b>. Jelaskan kendalanya beserta nomor peserta Anda.</li>
  <li>Jika halaman tidak memuat, coba muat ulang (<i>refresh</i>). Jawaban yang sudah diisi tetap tersimpan selama Anda memakai browser dan perangkat yang sama.</li>
  <li>Jika sandi ditolak, periksa huruf besar/kecil dan spasi, lalu tanyakan kembali kepada pengawas.</li>
</ul>

<p><a class="button" href="#/">← Ke Daftar Ujian</a></p>
</article>`;
}
