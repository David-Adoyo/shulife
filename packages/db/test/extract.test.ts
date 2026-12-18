import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { extractTable } from "../src/extract";

const xlsx = () =>
  zipSync({
    "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="Results" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/sharedStrings.xml": strToU8('<sst><si><t>Adm No</t></si><si><t>Name</t></si><si><r><t>Amani </t></r><r><t>Otieno &amp; Co</t></r></si></sst>'),
    "xl/worksheets/sheet1.xml": strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>MAT</t></is></c></row><row r="2"><c r="A2"><v>2041</v></c><c r="B2" t="s"><v>2</v></c><c r="C2"><v>82.000000001</v></c></row><row r="4"><c r="C4"><v>7</v></c></row></sheetData></worksheet>'),
  });
const docx = () =>
  zipSync({
    "word/document.xml": strToU8('<w:document><w:body><w:p><w:r><w:t>Grade 4 results</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Adm</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Name</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>2041</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t xml:space="preserve">Amani </w:t></w:r><w:r><w:t>Otieno</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'),
  });
function pdf(lines: [number, number, string][]) {
  const stream = lines.length ? `BT /F1 10 Tf ${lines.map(([x, y, t]) => `1 0 0 1 ${x} ${y} Tm (${t}) Tj`).join(" ")} ET` : "";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

describe("Document extraction", () => {
  it("reads an Excel sheet: shared and inline strings, numbers, gaps", async () => {
    const r = await extractTable("results.xlsx", xlsx());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.table).toEqual([["Adm No", "Name", "MAT"], ["2041", "Amani Otieno & Co", "82"], [], ["", "", "7"]]);
  });
  it("reads the table in a Word document", async () => {
    const r = await extractTable("results.docx", docx());
    expect(r.ok && r.table).toEqual([["Adm", "Name"], ["2041", "Amani Otieno"]]);
  });
  it("rebuilds columns from a text PDF", async () => {
    const r = await extractTable("results.pdf", pdf([[50, 800, "Adm"], [150, 800, "Name"], [350, 800, "MAT"], [50, 780, "2041"], [150, 780, "Amani Otieno"], [350, 780, "82"]]));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.table).toEqual([["Adm", "Name", "MAT"], ["2041", "Amani Otieno", "82"]]);
  });
  it("recognises a scanned PDF instead of guessing", async () => {
    const r = await extractTable("scan.pdf", pdf([]));
    expect(r).toMatchObject({ ok: false, scanned: true });
  });
  it("refuses old .xls files and files pretending to be another type", async () => {
    expect(await extractTable("old.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))).toMatchObject({ ok: false });
    expect(await extractTable("fake.xlsx", new TextEncoder().encode("hello"))).toMatchObject({ ok: false });
    expect(await extractTable("big.csv", new Uint8Array(6 * 1024 * 1024))).toMatchObject({ ok: false });
  });
});
