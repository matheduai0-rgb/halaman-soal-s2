// Membaca file XML Moodle (dipakai oleh convert.ts dan nilai.ts).

import { XMLParser } from "fast-xml-parser";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { EssayMode, Mode, Question } from "../src/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const srcDir = join(root, "soal");
// Data pratinjau ditulis ke folder terpisah (di-ignore git) agar tidak pernah ter-commit.
export const outDir = process.env.PRATINJAU ? join(root, "pratinjau", "data") : join(root, "public", "data");

// "file": satu XML, atau "files": beberapa XML yang digabung jadi satu kuis
export interface Entry {
  id: string;
  title: string;
  file?: string;
  files?: string[];
  mode: Mode;
  opensAt?: string; // ISO 8601, mis. "2026-12-14T08:00:00+07:00"
  closesAt?: string;
  formUrl?: string; // tautan Google Form untuk unggah
  essayMode?: EssayMode; // "kertas" (default) atau "ketik"
  sandi?: boolean; // true = soal dienkripsi; sandi dari variabel lingkungan
  petunjuk?: string[]; // baris petunjuk tambahan untuk peserta
}
export const loadEntries = (): Entry[] => JSON.parse(readFileSync(join(srcDir, "kuis.json"), "utf8"));
export const filesOf = (e: Entry) => e.files ?? (e.file ? [e.file] : []);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => ["question", "answer", "subquestion", "file"].includes(name),
  parseTagValue: false,
  trimValues: true,
});

// Ambil isi <text> dari node seperti <questiontext><text>…</text></questiontext>
function txt(node: any): string {
  if (node == null) return "";
  if (Array.isArray(node)) return txt(node[0]);
  if (typeof node === "string" || typeof node === "number") return String(node);
  if ("text" in node) return txt(node.text);
  if ("#text" in node) return String(node["#text"]);
  return "";
}

// Teks HTML + gambar tersemat. Moodle menyimpan gambar sebagai
// <file name="x.png" encoding="base64">…</file> dan merujuknya dengan @@PLUGINFILE@@/x.png.
// Di sini rujukan itu diganti data URI, jadi gambar ikut di dalam JSON (dan ikut terenkripsi).
const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp",
};
function html(node: any): string {
  let out = txt(node);
  for (const f of (node && !Array.isArray(node) && node.file) || []) {
    const name: string = f["@_name"] ?? "";
    const data = String(f["#text"] ?? "").replace(/\s+/g, "");
    if (!name || !data) continue;
    const mime = MIME[name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
    const uri = `data:${mime};base64,${data}`;
    for (const ref of new Set([name, encodeURIComponent(name), encodeURI(name)]))
      out = out.split(`@@PLUGINFILE@@/${ref}`).join(uri);
  }
  if (out.includes("@@PLUGINFILE@@")) console.warn(`  ! ada file @@PLUGINFILE@@ yang tidak ditemukan di XML`);
  return out;
}

const num = (v: any, d = 0) => (v === undefined || v === "" ? d : Number(v));

// Acak deterministik (supaya build ulang tidak mengubah urutan)
function seededShuffle<T>(arr: T[], seed: string): T[] {
  let h = 1779033703 ^ seed.length;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), (h = (h << 13) | (h >>> 19));
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function convertQuestion(q: any, idx: number, category: string, withKey: boolean): Question | null {
  const type: string = q["@_type"];
  const base = {
    id: `q${idx + 1}`,
    name: txt(q.name),
    category,
    html: html(q.questiontext),
    grade: num(txt(q.defaultgrade), 1),
    ...(withKey && txt(q.generalfeedback) ? { feedback: html(q.generalfeedback) } : {}),
  };
  const answers: any[] = q.answer ?? [];

  switch (type) {
    case "multichoice":
    case "truefalse": {
      const options = answers.map((a) =>
        type === "truefalse" ? (txt(a) === "true" ? "Benar" : "Salah") : html(a),
      );
      return {
        ...base,
        type: "multichoice",
        single: type === "truefalse" || txt(q.single) !== "false",
        shuffle: type !== "truefalse" && txt(q.shuffleanswers) !== "false" && txt(q.shuffleanswers) !== "0",
        options,
        ...(withKey ? { keyFractions: answers.map((a) => num(a["@_fraction"]) / 100) } : {}),
      };
    }
    case "numerical":
      return {
        ...base,
        type: "numerical",
        ...(withKey
          ? {
              key: answers.map((a) => ({
                value: Number(txt(a)),
                tolerance: num(txt(a.tolerance)),
                fraction: num(a["@_fraction"]) / 100,
              })),
            }
          : {}),
      };
    case "shortanswer":
      return {
        ...base,
        type: "shortanswer",
        ...(withKey
          ? {
              caseSensitive: txt(q.usecase) === "1",
              key: answers.map((a) => ({ text: txt(a), fraction: num(a["@_fraction"]) / 100 })),
            }
          : {}),
      };
    case "matching": {
      const subs: any[] = q.subquestion ?? [];
      const pairs = subs.map((s) => ({ item: html(s), answer: decode(txt(s.answer)) }));
      // sub-soal tanpa teks (mis. "<p></p>") = pengecoh, hanya muncul sebagai pilihan
      const real = pairs.filter((p) => p.item.replace(/<[^>]*>|&nbsp;/g, "").trim() !== "");
      const choices = seededShuffle([...new Set(pairs.map((p) => p.answer))], base.name);
      return {
        ...base,
        type: "matching",
        items: real.map((p) => p.item),
        choices,
        ...(withKey ? { key: real.map((p) => choices.indexOf(p.answer)) } : {}),
      };
    }
    case "essay":
      return { ...base, type: "essay", lines: num(txt(q.responsefieldlines), 10) };
    default:
      console.warn(`  ! tipe soal "${type}" (${base.name}) belum didukung, dilewati`);
      return null;
  }
}

export function loadQuestions(entry: Entry, withKey: boolean): Question[] {
  const raw: any[] = filesOf(entry).flatMap(
    (f) => parser.parse(readFileSync(join(srcDir, f), "utf8")).quiz?.question ?? [],
  );
  let category = "";
  const questions: Question[] = [];
  for (const q of raw) {
    if (q["@_type"] === "category") {
      category = txt(q.category).replace(/^\$course\$\/top\//, "").split("/").pop() ?? "";
      continue;
    }
    if (txt(q.hidden) === "1") continue;
    const c = convertQuestion(q, questions.length, category, withKey);
    if (c) questions.push(c);
  }
  return questions;
}

