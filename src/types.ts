// Format JSON yang dihasilkan scripts/convert.ts dari XML Moodle
// dan dibaca oleh halaman. Field "key*" hanya ada pada mode "latihan".

export type Mode = "latihan" | "ujian";
export type EssayMode = "kertas" | "ketik";

interface Base {
  id: string;
  name: string;
  category: string;
  html: string; // teks soal (HTML + LaTeX \( \) / \[ \])
  grade: number;
  feedback?: string;
}

export interface MultiChoice extends Base {
  type: "multichoice";
  single: boolean;
  shuffle: boolean;
  options: string[];
  keyFractions?: number[]; // 0..1 per opsi
}

export interface Numerical extends Base {
  type: "numerical";
  key?: { value: number; tolerance: number; fraction: number }[];
}

export interface ShortAnswer extends Base {
  type: "shortanswer";
  key?: { text: string; fraction: number }[];
  caseSensitive?: boolean;
}

export interface Matching extends Base {
  type: "matching";
  items: string[]; // HTML sub-soal
  choices: string[]; // pilihan jawaban (sudah diacak, termasuk pengecoh)
  key?: number[]; // indeks choices yang benar untuk tiap item
}

export interface Essay extends Base {
  type: "essay";
  lines: number;
}

export type Question = MultiChoice | Numerical | ShortAnswer | Matching | Essay;

/** Data kuis yang tidak rahasia (tampil sebelum soal dibuka). */
export interface QuizMeta {
  id: string;
  title: string;
  mode: Mode;
  essayMode: EssayMode;
  opensAt?: string;
  closesAt?: string;
  formUrl?: string;
  petunjuk?: string[]; // baris petunjuk tambahan
  pratinjau?: boolean; // data uji coba lokal, tidak boleh diterbitkan
  count: number;
}

export interface Encrypted {
  salt: string; // base64
  iv: string;
  data: string;
}

/** Isi public/data/<id>.json: soal terbuka, atau terenkripsi dengan sandi. */
export interface Quiz extends QuizMeta {
  questions?: Question[];
  encrypted?: Encrypted;
}

/** Isi lembar jawaban (disimpan di browser dan disisipkan ke PDF). */
export interface AnswerSheet {
  kuis: string;
  peserta: { nama: string; nim: string };
  waktu?: string;
  ans: Record<string, Answer>;
}
export type Answer = number | number[] | (number | null)[] | string;
