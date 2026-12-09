import "katex/dist/katex.min.css";
import renderMathInElement from "katex/contrib/auto-render";
import "./style.css";
import type { AnswerSheet, Answer, Question, Quiz, QuizMeta } from "./types.ts";
import { grade } from "./grade.ts";
import { decryptJSON } from "./crypto.ts";
import { LETTERS, optionOrder } from "./shuffle.ts";
import { petunjukHTML } from "./petunjuk.ts";

const app = document.getElementById("app")!;

// ---------- util ----------
function renderMath(el: HTMLElement) {
  renderMathInElement(el, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "\\[", right: "\\]", display: true },
      { left: "\\(", right: "\\)", display: false },
      { left: "$", right: "$", display: false },
    ],
    throwOnError: false,
  });
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & Record<string, any> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...children);
  return el;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function getJSON<T>(path: string): Promise<T> {
  const r = await fetch(path, { cache: "no-store" });
  if (!r.ok) throw new Error(`Gagal memuat ${path}`);
  return r.json();
}

// ---------- waktu: pakai jam server (header Date), bukan jam perangkat peserta ----------
let clockOffset = 0;
const clockReady = fetch(location.pathname, { method: "HEAD", cache: "no-store" })
  .then((r) => {
    const d = Date.parse(r.headers.get("Date") ?? "");
    if (!isNaN(d)) clockOffset = d - Date.now();
  })
  .catch(() => {});
const now = () => Date.now() + clockOffset;

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });

function fmtDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (d ? `${d} hari ` : "") + `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
}

type Phase = "belum" | "buka" | "tutup";
function phaseOf(m: QuizMeta): Phase {
  const t = now();
  if (m.opensAt && t < Date.parse(m.opensAt)) return "belum";
  if (m.closesAt && t >= Date.parse(m.closesAt)) return "tutup";
  return "buka";
}

let ticker: number | undefined;
function tick(fn: () => void) {
  clearInterval(ticker);
  fn();
  ticker = window.setInterval(fn, 1000);
}

// ---------- penyimpanan jawaban (localStorage) ----------
const storeKey = (id: string) => `halaman-soal:${id}`;
const pwKey = (id: string) => `halaman-soal:sandi:${id}`;
const load = (id: string): AnswerSheet =>
  JSON.parse(localStorage.getItem(storeKey(id)) ?? "null") ?? { kuis: id, peserta: { nama: "", nim: "" }, ans: {} };
const save = (id: string, s: AnswerSheet) => localStorage.setItem(storeKey(id), JSON.stringify(s));

// ---------- halaman daftar kuis ----------
function scheduleText(m: QuizMeta) {
  if (!m.opensAt && !m.closesAt) return "";
  return [m.opensAt && `Dibuka ${fmtTime(m.opensAt)}`, m.closesAt && `ditutup ${fmtTime(m.closesAt)}`].filter(Boolean).join(", ");
}

async function showHome() {
  const list = await getJSON<QuizMeta[]>("data/index.json");
  await clockReady;
  const label: Record<Phase, string> = { belum: "belum dibuka", buka: "sedang dibuka", tutup: "sudah ditutup" };
  app.replaceChildren(
    ...(list.some((q) => q.pratinjau) ? [h("p", { className: "pratinjau" }, "MODE PRATINJAU LOKAL — jadwal digeser, sandi: pratinjau")] : []),
    h("div", { className: "instructions" }, "Baca ", h("a", { href: "#/petunjuk" }, h("b", {}, "Petunjuk Teknis Ujian")), " sebelum ujian dimulai."),
    h("h1", {}, "Daftar Ujian"),
    h(
      "ul",
      { className: "quiz-list" },
      ...list.map((q) =>
        h(
          "li",
          {},
          h("div", {}, h("a", { href: `#/kuis/${q.id}` }, q.title), h("div", { className: "sched" }, scheduleText(q))),
          h("span", { className: `badge ${phaseOf(q)}` }, `${q.count} soal · ${label[phaseOf(q)]}`),
        ),
      ),
    ),
  );
}

// ---------- tampilan tiap jenis soal ----------
function renderInput(q: Question, quiz: QuizMeta, saved: AnswerSheet, locked: boolean, onChange: () => void): HTMLElement {
  const set = (v: Answer) => {
    saved.ans[q.id] = v;
    save(quiz.id, saved);
    onChange();
  };
  const cur = saved.ans[q.id];

  switch (q.type) {
    case "multichoice": {
      const order = optionOrder(quiz.id, q.id, q.options.length, q.shuffle);
      const box = h("div", { className: "options" });
      order.forEach((orig, k) => {
        const checked = q.single ? cur === orig : Array.isArray(cur) && (cur as number[]).includes(orig);
        const input = h("input", { type: q.single ? "radio" : "checkbox", name: q.id, checked, disabled: locked });
        input.addEventListener("change", () => {
          if (q.single) set(orig);
          else {
            const s = new Set(Array.isArray(saved.ans[q.id]) ? (saved.ans[q.id] as number[]) : []);
            input.checked ? s.add(orig) : s.delete(orig);
            set([...s].sort());
          }
        });
        const label = h("label", { className: "option" }, input, h("b", {}, `${LETTERS[k]}. `));
        label.insertAdjacentHTML("beforeend", `<span>${q.options[orig]}</span>`);
        box.append(label);
      });
      if (q.single && !locked) {
        const clear = h("button", { className: "link", type: "button" }, "Kosongkan pilihan");
        clear.addEventListener("click", () => {
          delete saved.ans[q.id];
          save(quiz.id, saved);
          box.querySelectorAll("input").forEach((i) => (i.checked = false));
          onChange();
        });
        box.append(clear);
      }
      return box;
    }
    case "numerical":
    case "shortanswer": {
      const input = h("input", {
        type: "text",
        className: "short",
        value: typeof cur === "string" ? cur : "",
        disabled: locked,
        placeholder: q.type === "numerical" ? "contoh: 2, -0,5, 3/4" : "jawaban",
      });
      input.addEventListener("input", () => set(input.value));
      return input;
    }
    case "matching": {
      const ans = (Array.isArray(cur) ? [...cur] : []) as (number | null)[];
      const table = h("table", { className: "matching" });
      q.items.forEach((item, i) => {
        const sel = h("select", { disabled: locked }, h("option", { value: "" }, "Pilih…"));
        q.choices.forEach((c, j) => sel.append(h("option", { value: String(j), selected: ans[i] === j }, c)));
        sel.addEventListener("change", () => {
          ans[i] = sel.value === "" ? null : Number(sel.value);
          set(q.items.map((_, k) => ans[k] ?? null));
        });
        const td = h("td");
        td.innerHTML = item;
        table.append(h("tr", {}, h("td", { className: "num" }, `${i + 1})`), td, h("td", {}, sel)));
      });
      return table;
    }
    case "essay": {
      if (quiz.essayMode === "kertas")
        return h("div", { className: "paper-note" }, "✎ Kerjakan di kertas A4. Tulis nomor soal ini di lembar jawaban Anda.");
      const ta = h("textarea", {
        rows: Math.min(q.lines, 12),
        value: typeof cur === "string" ? cur : "",
        disabled: locked,
        placeholder: "Tulis jawaban. Gunakan $...$ untuk rumus, $$...$$ untuk rumus baris tersendiri.",
      });
      const preview = h("div", { className: "preview" });
      const update = () => {
        preview.innerHTML = escapeHtml(ta.value).replace(/\n/g, "<br>");
        renderMath(preview);
      };
      ta.addEventListener("input", () => {
        set(ta.value);
        update();
      });
      update();
      return h("div", { className: "essay" }, ta, h("div", { className: "preview-label" }, "Pratinjau:"), preview);
    }
  }
}

// ---------- halaman kuis ----------
async function showQuiz(id: string) {
  const quiz = await getJSON<Quiz>(`data/${id}.json`);
  await clockReady;
  const phase = phaseOf(quiz);
  const header = [h("p", {}, h("a", { href: "#/" }, "← Daftar ujian")), h("h1", {}, quiz.title)];
  const sched = scheduleText(quiz);

  // 1) Belum dibuka: hitung mundur, lalu muat ulang otomatis saat waktunya tiba.
  if (phase === "belum") {
    const cd = h("div", { className: "countdown" });
    app.replaceChildren(...header, h("p", { className: "sched" }, sched), h("p", {}, "Soal akan terbuka dalam:"), cd);
    tick(() => {
      const left = Date.parse(quiz.opensAt!) - now();
      cd.textContent = fmtDuration(left);
      if (left <= 0) showQuiz(id);
    });
    return;
  }

  // 2) Soal terenkripsi: minta sandi (diumumkan pengawas saat ujian dimulai).
  let questions = quiz.questions;
  if (!questions && quiz.encrypted) {
    const stored = localStorage.getItem(pwKey(id));
    if (stored) questions = await decryptJSON<Question[]>(quiz.encrypted, stored).catch(() => undefined);
    if (!questions) {
      const pw = h("input", { type: "text", placeholder: "Sandi soal", autocomplete: "off" });
      const msg = h("p", { className: "error" });
      const go = h("button", {}, "Buka soal");
      const tryOpen = async () => {
        go.disabled = true;
        msg.textContent = "Memeriksa sandi…";
        try {
          await decryptJSON(quiz.encrypted!, pw.value.trim());
          localStorage.setItem(pwKey(id), pw.value.trim());
          showQuiz(id);
        } catch {
          msg.textContent = "Sandi salah. Periksa kembali sandi dari pengawas.";
          go.disabled = false;
        }
      };
      go.addEventListener("click", tryOpen);
      pw.addEventListener("keydown", (e) => e.key === "Enter" && tryOpen());
      clearInterval(ticker);
      app.replaceChildren(
        ...header,
        h("p", { className: "sched" }, sched),
        h("p", {}, "Masukkan sandi soal yang diumumkan pengawas."),
        h("div", { className: "peserta" }, pw, go),
        msg,
      );
      return;
    }
  }
  questions ??= [];

  const locked = phase === "tutup";
  const saved = load(id);
  const hasAuto = questions.some((q) => q.type !== "essay");
  const hasPaper = quiz.essayMode === "kertas" && questions.some((q) => q.type === "essay");
  const resultEls = new Map<string, HTMLElement>();
  const summary = h("div", { className: "summary" });

  // Bilah waktu tersisa
  const bar = h("div", { className: "timebar" });
  if (quiz.closesAt)
    tick(() => {
      const left = Date.parse(quiz.closesAt!) - now();
      if (left <= 0) {
        bar.textContent = "Waktu ujian sudah habis.";
        bar.classList.add("over");
        if (!locked) showQuiz(id);
        return;
      }
      bar.textContent = `Sisa waktu: ${fmtDuration(left)}`;
      bar.classList.toggle("warn", left < 10 * 60_000);
    });
  else clearInterval(ticker);

  const nama = h("input", { type: "text", value: saved.peserta.nama, placeholder: "Nama lengkap", disabled: locked });
  const nim = h("input", { type: "text", value: saved.peserta.nim, placeholder: "Nomor peserta", disabled: locked });
  for (const [el, k] of [[nama, "nama"], [nim, "nim"]] as const)
    el.addEventListener("input", () => {
      saved.peserta[k] = el.value.trim();
      save(id, saved);
    });

  // Petunjuk
  const steps = h("ol");
  if (hasAuto) {
    steps.append(h("li", {}, "Isi nama dan nomor peserta di atas."));
    steps.append(h("li", {}, "Kerjakan soal pilihan ganda, isian, dan pencocokan di halaman ini. Jawaban tersimpan otomatis di perangkat ini."));
    steps.append(h("li", {}, "Setelah selesai, tekan ", h("b", {}, "Unduh lembar jawaban (PDF)"), " di bagian bawah halaman."));
  }
  for (const p of quiz.petunjuk ?? []) steps.append(h("li", {}, p));
  if (hasPaper)
    steps.append(
      h("li", {}, "Kerjakan soal esai di kertas A4. Tulis nama, nomor peserta, dan nomor halaman di setiap lembar; tulis nomor soal pada setiap jawaban."),
      h("li", {}, "Pindai (scan) semua lembar jawaban esai menjadi ", h("b", {}, "satu file PDF"), "."),
    );
  steps.append(
    h("li", {}, "Unggah file PDF ke ", quiz.formUrl ? h("a", { href: quiz.formUrl, target: "_blank", rel: "noopener" }, "Google Form") : "Google Form", " sebelum batas waktu."),
  );

  steps.append(h("li", {}, "Petunjuk lengkap: ", h("a", { href: "#/petunjuk" }, "Petunjuk Teknis Ujian"), "."));

  const body = h("div");
  let lastCat = "";
  questions.forEach((q, i) => {
    if (q.category && q.category !== lastCat) {
      body.append(h("h2", { className: "category" }, q.category));
      lastCat = q.category;
    }
    const text = h("div", { className: "qtext" });
    text.innerHTML = q.html;
    const result = h("div", { className: "result" });
    resultEls.set(q.id, result);
    body.append(
      h(
        "section",
        { className: `question ${q.type}`, id: q.id },
        h("div", { className: "qhead" }, `Soal ${i + 1}`, h("span", {}, `${q.grade} poin`)),
        text,
        renderInput(q, quiz, saved, locked, () => (result.textContent = "")),
        result,
      ),
    );
  });
  renderMath(body);

  const actions = h("div", { className: "actions" });
  if (quiz.mode === "latihan" && hasAuto) {
    const btn = h("button", { className: "secondary" }, "Periksa jawaban");
    btn.addEventListener("click", () => {
      let total = 0, max = 0;
      for (const q of questions!) {
        const r = grade(q, saved.ans[q.id]);
        if (r === null) continue;
        const el = resultEls.get(q.id)!;
        total += r * q.grade;
        max += q.grade;
        el.className = `result ${r >= 1 ? "ok" : r > 0 ? "partial" : "wrong"}`;
        el.innerHTML = `Nilai: ${(r * q.grade).toFixed(2)} / ${q.grade}` + (q.feedback ? `<div>${q.feedback}</div>` : "");
        renderMath(el);
      }
      summary.textContent = `Skor otomatis: ${total.toFixed(2)} / ${max}`;
    });
    actions.append(btn);
  }
  if (hasAuto) {
    const dl = h("button", {}, "Unduh lembar jawaban (PDF)");
    dl.addEventListener("click", async () => {
      if (!saved.peserta.nama || !saved.peserta.nim) {
        alert("Isi nama dan nomor peserta terlebih dahulu.");
        (saved.peserta.nama ? nim : nama).focus();
        return;
      }
      const empty = questions!.filter((q) => q.type !== "essay" && saved.ans[q.id] === undefined).length;
      if (empty && !confirm(`Masih ada ${empty} soal yang belum dijawab. Tetap unduh?`)) return;
      dl.disabled = true;
      const { makeAnswerPdf } = await import("./pdf.ts");
      const sheet: AnswerSheet = { ...saved, kuis: id, waktu: new Date(now()).toISOString() };
      const bytes = await makeAnswerPdf(quiz, questions!, sheet);
      const a = h("a", {
        href: URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" })),
        download: `jawaban-${id}-${saved.peserta.nim.replace(/[^\w-]+/g, "_")}.pdf`,
      });
      a.click();
      dl.disabled = false;
      summary.textContent = "PDF sudah diunduh. Unggah file tersebut ke Google Form.";
    });
    actions.append(dl);
  }
  if (quiz.formUrl)
    actions.append(h("a", { className: "button secondary", href: quiz.formUrl, target: "_blank", rel: "noopener" }, "Buka Google Form ↗"));

  app.replaceChildren(
    ...header,
    ...(quiz.pratinjau ? [h("p", { className: "pratinjau" }, "MODE PRATINJAU LOKAL — jadwal digeser, sandi: pratinjau")] : []),
    ...(quiz.closesAt ? [bar] : []),
    h("p", { className: "sched" }, sched),
    ...(locked
      ? [h("p", { className: "closed" }, "Ujian sudah ditutup. Jawaban tidak dapat diubah lagi, tetapi Anda masih dapat mengunduh lembar jawaban.")]
      : []),
    ...(hasAuto ? [h("div", { className: "peserta" }, nama, nim)] : []),
    h("div", { className: "instructions" }, h("b", {}, "Petunjuk"), steps),
    body,
    actions,
    summary,
  );
}

// ---------- petunjuk teknis ----------
async function showPetunjuk() {
  const list = await getJSON<QuizMeta[]>("data/index.json");
  app.innerHTML = petunjukHTML(list);
}

// ---------- router ----------
async function route() {
  clearInterval(ticker);
  const m = location.hash.match(/^#\/kuis\/([\w-]+)/);
  try {
    if (m) await showQuiz(m[1]);
    else if (location.hash.startsWith("#/petunjuk")) await showPetunjuk();
    else await showHome();
    window.scrollTo(0, 0);
  } catch (e) {
    app.textContent = String(e);
  }
}
window.addEventListener("hashchange", route);
route();
