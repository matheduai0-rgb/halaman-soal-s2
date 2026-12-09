// Menilai lembar jawaban PDF yang diunggah peserta ke Google Form.
//
//   node scripts/nilai.ts <id-kuis> <folder-pdf> [hasil.csv]
//
// Unduh folder unggahan Google Form dari Google Drive (sebagai zip, lalu ekstrak),
// arahkan <folder-pdf> ke sana. Kunci jawaban dibaca dari soal/*.xml.
// Soal esai tidak dinilai di sini (dinilai manual dari PDF hasil scan).

import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { PDFDocument } from "pdf-lib";
import { loadEntries, loadQuestions } from "./moodle.ts";
import { grade } from "../src/grade.ts";
import { PDF_TAG, answerText } from "../src/pdf.ts";
import type { AnswerSheet } from "../src/types.ts";

const [id, dir, out = `hasil-${id}.csv`] = process.argv.slice(2);
if (!id || !dir) {
  console.error("Pemakaian: node scripts/nilai.ts <id-kuis> <folder-pdf> [hasil.csv]");
  process.exit(1);
}
const entry = loadEntries().find((e) => e.id === id);
if (!entry) throw new Error(`Kuis "${id}" tidak ada di soal/kuis.json`);
const questions = loadQuestions(entry, true).filter((q) => q.type !== "essay");
const closes = entry.closesAt ? Date.parse(entry.closesAt) : Infinity;

const pdfs: string[] = [];
(function walk(d: string) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f.toLowerCase().endsWith(".pdf")) pdfs.push(p);
  }
})(dir);

const csv = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
const rows: string[][] = [];
const seen = new Map<string, number>();
const skipped: string[] = [];

for (const file of pdfs.sort()) {
  const name = relative(dir, file);
  let sheet: AnswerSheet;
  try {
    const doc = await PDFDocument.load(readFileSync(file), { updateMetadata: false, ignoreEncryption: true });
    const subj = doc.getSubject() ?? "";
    if (!subj.startsWith(PDF_TAG)) throw new Error("bukan lembar jawaban dari halaman soal");
    sheet = JSON.parse(subj.slice(PDF_TAG.length));
  } catch (e) {
    skipped.push(`${name}: ${(e as Error).message}`);
    continue;
  }
  if (sheet.kuis !== id) {
    skipped.push(`${name}: lembar jawaban untuk kuis "${sheet.kuis}"`);
    continue;
  }
  const scores = questions.map((q) => (grade(q, sheet.ans[q.id]) ?? 0) * q.grade);
  const total = scores.reduce((a, b) => a + b, 0);
  const late = sheet.waktu && Date.parse(sheet.waktu) > closes ? "YA" : "";
  seen.set(sheet.peserta.nim, (seen.get(sheet.peserta.nim) ?? 0) + 1);
  rows.push([
    sheet.peserta.nim, sheet.peserta.nama, sheet.waktu ?? "", late, name,
    total.toFixed(2),
    ...scores.map((s) => s.toFixed(2)),
    ...questions.map((q) => answerText(q, id, sheet.ans[q.id])),
  ]);
}

const head = [
  "no_peserta", "nama", "waktu_unduh", "terlambat", "file", "total",
  ...questions.map((q) => `nilai_${q.id}`),
  ...questions.map((q) => `jawaban_${q.id}`),
];
const dupCol = rows.map((r) => ((seen.get(r[0]) ?? 0) > 1 ? "YA" : ""));
writeFileSync(
  out,
  "﻿" + [[...head, "ganda"], ...rows.map((r, i) => [...r, dupCol[i]])].map((r) => r.map(csv).join(",")).join("\n") + "\n",
);

const max = questions.reduce((a, q) => a + q.grade, 0);
console.log(`✓ ${rows.length} lembar jawaban dinilai (skor maksimum ${max}) → ${out}`);
if (dupCol.some(Boolean)) console.log("! Ada nomor peserta yang mengunggah lebih dari sekali (kolom 'ganda').");
if (skipped.length) console.log(`! ${skipped.length} file dilewati:\n  ` + skipped.join("\n  "));
