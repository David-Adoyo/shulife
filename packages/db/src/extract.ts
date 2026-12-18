import { strFromU8, unzipSync } from "fflate";
import { parseCsv } from "@shulife/core";

/**
 * Read a table out of a school document, on our own servers (no third-party service).
 * Supports .xlsx, .docx, text-based .pdf, .csv and .txt. Old binary .xls/.doc files and
 * scanned PDFs are recognised and refused with a clear message, never guessed at.
 */
export type Extraction =
  | { ok: true; table: string[][]; method: string; confidence: number; warnings: string[] }
  | { ok: false; error: string; scanned?: boolean };

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel caps a request body at 4.5 MB
const MAX_UNZIPPED = 40 * 1024 * 1024; // zip-bomb guard
const MAX_ROWS = 3000;
const MAX_COLS = 60;

const decode = (s: string) =>
  s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e: string) =>
    e === "lt" ? "<" : e === "gt" ? ">" : e === "amp" ? "&" : e === "quot" ? '"' : e === "apos" ? "'" : String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)),
  );
const tidy = (table: string[][]) => table.slice(0, MAX_ROWS).map((r) => r.slice(0, MAX_COLS).map((c) => c.replace(/\s+/g, " ").trim()));

function unzip(bytes: Uint8Array, want: (name: string) => boolean): Record<string, Uint8Array> {
  let total = 0;
  return unzipSync(bytes, {
    filter: (f) => {
      if (!want(f.name)) return false;
      total += f.originalSize;
      if (total > MAX_UNZIPPED) throw new Error("The file is too large once unpacked.");
      return true;
    },
  });
}

/* ---------- Excel (.xlsx) ---------- */

const colIndex = (ref: string) => {
  const letters = ref.replace(/\d+/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

function readXlsx(bytes: Uint8Array): Extraction {
  const files = unzip(bytes, (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = files["xl/sharedStrings.xml"] ? [...strFromU8(files["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""))) : [];
  const sheets = Object.keys(files).filter((n) => n.startsWith("xl/worksheets/")).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!sheets.length) return { ok: false, error: "This workbook has no sheets." };
  const tables = sheets.map((name) => {
    const xml = strFromU8(files[name]);
    const rows: string[][] = [];
    for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const r = Number(rm[1].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1) - 1;
      if (r >= MAX_ROWS) break;
      const row: string[] = [];
      for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1];
        const ref = attrs.match(/r="([A-Z]+)\d+"/)?.[1];
        const type = attrs.match(/t="(\w+)"/)?.[1];
        const inner = cm[2] ?? "";
        const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let text = "";
        if (type === "s" && v !== undefined) text = shared[Number(v)] ?? "";
        else if (type === "inlineStr") text = decode([...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""));
        else if (type === "b") text = v === "1" ? "TRUE" : "FALSE";
        else if (v !== undefined) {
          const n = Number(v);
          text = type === "str" || !Number.isFinite(n) ? decode(v) : String(Math.round(n * 10000) / 10000);
        }
        const c = ref ? colIndex(ref) : row.length;
        if (c < MAX_COLS) row[c] = text;
      }
      rows[r] = Array.from(row, (x) => x ?? "");
    }
    return Array.from(rows, (x) => x ?? []);
  });
  // The sheet with the most filled rows is the one with the list.
  const best = tables.sort((a, b) => b.filter((r) => r.some(Boolean)).length - a.filter((r) => r.some(Boolean)).length)[0];
  return { ok: true, table: tidy(best), method: "xlsx", confidence: 0.99, warnings: sheets.length > 1 ? [`The workbook has ${sheets.length} sheets; the one with the most rows was used.`] : [] };
}

/* ---------- Word (.docx) ---------- */

function readDocx(bytes: Uint8Array): Extraction {
  const files = unzip(bytes, (n) => n === "word/document.xml");
  const xml = files["word/document.xml"] ? strFromU8(files["word/document.xml"]) : "";
  if (!xml) return { ok: false, error: "This doesn’t look like a Word document." };
  const text = (frag: string) => decode([...frag.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => [...p[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((t) => t[1]).join("")).join(" "));
  const tables = [...xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)].map((t) => [...t[1].matchAll(/<w:tr[ >]([\s\S]*?)<\/w:tr>/g)].map((r) => [...r[1].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((c) => text(c[1]))));
  if (tables.length) {
    const best = tables.sort((a, b) => b.length - a.length)[0];
    return { ok: true, table: tidy(best), method: "docx-table", confidence: 0.97, warnings: tables.length > 1 ? [`The document has ${tables.length} tables; the longest was used.`] : [] };
  }
  // No table: one line per paragraph, columns separated by tabs.
  const lines = [...xml.matchAll(/<w:p[ >]([\s\S]*?)<\/w:p>/g)].map((p) => decode(p[1].replace(/<w:tab\/>/g, "\t").replace(/<[^>]+>/g, "")));
  const table = lines.filter((l) => l.trim()).map((l) => l.split(/\t+|\s{3,}/));
  return table.length ? { ok: true, table: tidy(table), method: "docx-text", confidence: 0.8, warnings: ["No table found in the document; columns were read from tab-separated lines. Check them carefully."] } : { ok: false, error: "The Word document has no table or text." };
}

/* ---------- PDF (text-based) ---------- */

async function readPdf(bytes: Uint8Array): Promise<Extraction> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const table: string[][] = [];
  let chars = 0;
  for (let p = 1; p <= Math.min(pdf.numPages, 50); p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items = (content.items as { str: string; transform: number[]; width: number }[]).filter((i) => i.str?.trim());
    chars += items.reduce((n, i) => n + i.str.length, 0);
    // Group text by line (y), then split a line into cells where there is a wide gap.
    const lines = new Map<number, typeof items>();
    for (const it of items) {
      const y = Math.round(it.transform[5] / 3) * 3;
      lines.set(y, [...(lines.get(y) ?? []), it]);
    }
    for (const y of [...lines.keys()].sort((a, b) => b - a)) {
      const parts = lines.get(y)!.sort((a, b) => a.transform[4] - b.transform[4]);
      const cells: string[] = [];
      let lastEnd = -Infinity;
      for (const it of parts) {
        const x = it.transform[4];
        if (x - lastEnd > 8 || !cells.length) cells.push(it.str);
        else cells[cells.length - 1] += (x - lastEnd > 1.5 ? " " : "") + it.str;
        lastEnd = x + it.width;
      }
      table.push(cells);
    }
  }
  if (chars < 20) return { ok: false, scanned: true, error: "This PDF looks scanned (it has no readable text). Reading scans needs OCR, which isn’t switched on. Please upload the Excel or Word original, or a PDF saved from it." };
  return { ok: true, table: tidy(table), method: "pdf-text", confidence: 0.75, warnings: ["Columns in a PDF are worked out from the position of the text. Check the preview carefully, especially names that wrap onto two lines."] };
}

/* ---------- Entry point ---------- */

export async function extractTable(fileName: string, bytes: Uint8Array): Promise<Extraction> {
  if (!bytes.length) return { ok: false, error: "The file is empty." };
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: "The file is larger than 4 MB. Save it without pictures, or split it by class." };
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  try {
    if (ole) return { ok: false, error: ext === "doc" ? "Old Word (.doc) files can’t be read. Save it as .docx and upload again." : "Old Excel (.xls) files can’t be read. Save it as .xlsx and upload again." };
    if (ext === "xlsx") return zip ? readXlsx(bytes) : { ok: false, error: "This isn’t a valid .xlsx file." };
    if (ext === "docx") return zip ? readDocx(bytes) : { ok: false, error: "This isn’t a valid .docx file." };
    if (ext === "pdf") return pdf ? await readPdf(bytes) : { ok: false, error: "This isn’t a valid PDF." };
    if (ext === "csv" || ext === "txt" || ext === "tsv") {
      const text = new TextDecoder("utf-8").decode(bytes);
      if (/\u0000/.test(text.slice(0, 2000))) return { ok: false, error: "This doesn’t look like a text file." };
      return { ok: true, table: tidy(parseCsv(text)), method: "csv", confidence: 0.99, warnings: [] };
    }
    return { ok: false, error: "Upload an Excel (.xlsx), Word (.docx), PDF or CSV file." };
  } catch (e) {
    return { ok: false, error: `The file couldn’t be read: ${(e as Error).message}` };
  }
}
