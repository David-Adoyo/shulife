import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/importer";

describe("parseCsv", () => {
  it("reads comma-separated files with quotes", () => {
    expect(parseCsv('Adm,Name\n1,"Otieno, Amani"\n')).toEqual([["Adm", "Name"], ["1", "Otieno, Amani"]]);
  });
  it("reads text pasted from Excel (tab-separated), keeping commas inside cells", () => {
    expect(parseCsv("Adm\tName\tMAT\r\n2041\tOtieno, Amani\t82\r\n")).toEqual([["Adm", "Name", "MAT"], ["2041", "Otieno, Amani", "82"]]);
  });
});
