// Mengubah soal/*.xml (Moodle) menjadi public/data/*.json untuk halaman.
//
//   node scripts/convert.ts
//
// - Mode "ujian": kunci jawaban TIDAK ikut ditulis.
// - "sandi": true  → soal dienkripsi. Sandi diambil dari variabel lingkungan
//   SANDI_<ID> (huruf besar, "-" jadi "_"), mis. SANDI_TES_KEMAMPUAN_DASAR.
//   Umumkan sandi ini kepada peserta saat ujian dimulai.

import { writeFileSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { filesOf, loadEntries, loadQuestions, outDir } from "./moodle.ts";
import { encryptJSON } from "../src/crypto.ts";
import type { Quiz, QuizMeta } from "../src/types.ts";

const sandiVar = (id: string) => `SANDI_${id.toUpperCase().replace(/-/g, "_")}`;

// PRATINJAU=1 → uji coba lokal: ujian dibuka 30 detik dari sekarang (durasi tetap),
// sandi "pratinjau". Data ini ditandai dan DITOLAK oleh workflow GitHub Pages.
const PRATINJAU = !!process.env.PRATINJAU;
const t0 = Date.now() + 30_000;

const entries = loadEntries();
// Kosongkan isi folder (bukan folder-nya) agar server Vite yang sedang jalan tetap melihatnya.
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) rmSync(join(outDir, f), { recursive: true, force: true });

const index: QuizMeta[] = [];
for (const e of entries) {
  for (const t of [e.opensAt, e.closesAt])
    if (t && isNaN(Date.parse(t))) throw new Error(`${e.id}: waktu "${t}" tidak valid (pakai format 2026-12-14T08:00:00+07:00)`);

  const questions = loadQuestions(e, e.mode === "latihan");
  const meta: QuizMeta = {
    id: e.id,
    title: e.title,
    mode: e.mode,
    essayMode: e.essayMode ?? "kertas",
    opensAt: PRATINJAU && e.opensAt ? new Date(t0).toISOString() : e.opensAt,
    closesAt:
      PRATINJAU && e.opensAt && e.closesAt
        ? new Date(t0 + Date.parse(e.closesAt) - Date.parse(e.opensAt)).toISOString()
        : e.closesAt,
    ...(PRATINJAU ? { pratinjau: true } : {}),
    formUrl: e.formUrl,
    petunjuk: e.petunjuk,
    count: questions.length,
  };
  let quiz: Quiz = { ...meta, questions };
  if (e.sandi) {
    const pw = process.env[sandiVar(e.id)] ?? (PRATINJAU ? "pratinjau" : undefined);
    if (!pw) throw new Error(`${e.id}: "sandi": true, tetapi variabel ${sandiVar(e.id)} belum diisi.`);
    quiz = { ...meta, encrypted: await encryptJSON(questions, pw) };
  }
  writeFileSync(join(outDir, `${e.id}.json`), JSON.stringify(quiz));
  index.push(meta);
  console.log(
    `✓ ${filesOf(e).join(" + ")} → data/${e.id}.json (${questions.length} soal, ${e.mode}` +
      (e.sandi ? ", terenkripsi" : "") + (PRATINJAU ? ", PRATINJAU" : "") + ")",
  );
}
writeFileSync(join(outDir, "index.json"), JSON.stringify(index, null, 2));
