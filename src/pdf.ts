// Membuat lembar jawaban PDF. Data jawaban juga disisipkan di metadata PDF
// (Subject) agar bisa dinilai otomatis oleh scripts/nilai.ts.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AnswerSheet, Question, QuizMeta } from "./types.ts";
import { LETTERS, optionOrder } from "./shuffle.ts";

export const PDF_TAG = "halaman-soal/v1 ";

// Font standar PDF hanya mendukung Latin-1: ganti simbol yang umum.
const plain = (s: string) =>
  s
    .replace(/⇔/g, "<=>").replace(/⇒/g, "=>").replace(/⇐/g, "<=")
    .replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

/** Jawaban satu soal sebagai teks pendek, mis. "c" atau "1) <=>  2) =>". */
export function answerText(q: Question, quizId: string, a: AnswerSheet["ans"][string] | undefined): string {
  switch (q.type) {
    case "multichoice": {
      const order = optionOrder(quizId, q.id, q.options.length, q.shuffle);
      const picked = a === undefined ? [] : Array.isArray(a) ? (a as number[]) : [a as number];
      const letters = picked.map((orig) => LETTERS[order.indexOf(orig)]).sort();
      return letters.length ? letters.join(", ") : "-";
    }
    case "matching": {
      const arr = Array.isArray(a) ? a : [];
      return q.items
        .map((_, i) => `${i + 1}) ${typeof arr[i] === "number" ? q.choices[arr[i] as number] : "-"}`)
        .join("   ");
    }
    case "numerical":
    case "shortanswer":
      return typeof a === "string" && a.trim() ? a.trim() : "-";
    case "essay":
      return "(dikerjakan di kertas)";
  }
}

export async function makeAnswerPdf(meta: QuizMeta, questions: Question[], sheet: AnswerSheet): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 56; // A4
  let page = doc.addPage([W, H]);
  let y = H - M;

  const line = (text: string, opts: { size?: number; f?: typeof font; x?: number; gap?: number } = {}) => {
    const size = opts.size ?? 11;
    if (y < M + size) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
    page.drawText(plain(text), { x: opts.x ?? M, y, size, font: opts.f ?? font, color: rgb(0.1, 0.1, 0.15), maxWidth: W - 2 * M - ((opts.x ?? M) - M) });
    y -= opts.gap ?? size * 1.55;
  };

  line("LEMBAR JAWABAN", { size: 15, f: bold });
  line(meta.title, { size: 12, f: bold, gap: 26 });
  line(`Nama            : ${sheet.peserta.nama}`);
  line(`No. peserta    : ${sheet.peserta.nim}`);
  line(`Waktu unduh   : ${new Date(sheet.waktu!).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "long" })}`, { gap: 26 });

  let cat = "";
  let answered = 0, auto = 0;
  questions.forEach((q, i) => {
    if (q.category !== cat) {
      cat = q.category;
      y -= 4;
      line(cat, { f: bold, size: 11.5 });
    }
    const t = answerText(q, meta.id, sheet.ans[q.id]);
    if (q.type !== "essay") {
      auto++;
      if (!/^-$|^(\d+\) -\s*)+$/.test(t)) answered++;
    }
    line(`Soal ${String(i + 1).padStart(2, " ")}`, { gap: 0 });
    line(t, { x: M + 60 });
  });

  y -= 10;
  line(`Terjawab: ${answered} dari ${auto} soal pilihan ganda / isian / pencocokan.`, { size: 10 });
  if (questions.some((q) => q.type === "essay"))
    line("Soal esai dikerjakan di kertas A4 dan diunggah terpisah sebagai PDF.", { size: 10 });

  doc.setTitle(`Lembar jawaban ${meta.title} - ${sheet.peserta.nim}`);
  doc.setAuthor(sheet.peserta.nama);
  doc.setSubject(PDF_TAG + JSON.stringify(sheet));
  doc.setCreator("halaman-soal");
  return doc.save();
}
