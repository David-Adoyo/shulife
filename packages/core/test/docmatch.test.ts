import { describe, expect, it } from "vitest";
import { detectColumns, matchRows, readRows, type RegisterLearner } from "../src/docmatch";

const reg: RegisterLearner[] = [
  { id: "a", admission: "2041", firstName: "Amani", lastName: "Otieno", gradeCode: "G4", streamId: "e", label: "Grade 4 East" },
  { id: "b", admission: "2042", firstName: "Brian", lastName: "Kamau", gradeCode: "G4", streamId: "w", label: "Grade 4 West" },
  { id: "c", admission: "2043", firstName: "Chebet", lastName: "Kiprop", gradeCode: "G4", streamId: "e", label: "Grade 4 East" },
  { id: "d", admission: "3001", firstName: "Dalia", lastName: "Shah", gradeCode: "G5", streamId: "x", label: "Grade 5 East" },
  { id: "e1", admission: "2050", firstName: "Grace", lastName: "Wanjiru", gradeCode: "G4", streamId: "e", label: "Grade 4 East" },
  { id: "e2", admission: "2051", firstName: "Grace", lastName: "Wanjiku", gradeCode: "G4", streamId: "e", label: "Grade 4 East" },
];
const scope = { gradeCode: "G4", streamIds: [] as string[] };

const table = [
  ["Mlima Academy — Grade 4 mid-term results"],
  [],
  ["No.", "Adm No", "Name", "MAT", "ENG", "Total", "Position"],
  ["1", "ADM 2041", "Amani Otieno", "82", "64", "146", "1"],
  ["2", "2042", "Brian Kamau", "70", "60", "130", "2"],
  ["3", "3001", "Dalia Shah", "55", "50", "105", "3"],
  ["4", "2043", "John Mwangi", "40", "45", "85", "4"],
  ["5", "", "Chebet Kiprop", "66", "71", "137", "5"],
  ["6", "", "Grace Wanj", "50", "50", "100", "6"],
  ["7", "", "Zuri Nobody", "50", "50", "100", "7"],
  ["8", "2041", "Amani Otieno", "82", "64", "146", "1"],
  ["", "", "Class mean", "64", "58", "", ""],
];

describe("Document Intelligence matching", () => {
  const cols = detectColumns(table);
  const rows = readRows(table, cols);
  const m = matchRows(rows, reg, scope);
  const at = (i: number) => m[i];

  it("finds the header row under a title and labels the columns", () => {
    expect(cols.headerRow).toBe(2);
    expect(cols.roles).toEqual(["index", "admission", "name", "field", "field", "field", "field"]);
    expect(rows).toHaveLength(9);
  });
  it("matches an exact admission number in the selected grade", () => {
    expect(at(1)).toMatchObject({ status: "exact", learnerId: "b", method: "admission_number" });
  });
  it("never auto-matches a number from outside the selected grade", () => {
    expect(at(2)).toMatchObject({ status: "conflict", learnerId: null, method: "admission_out_of_scope" });
  });
  it("flags a number whose name disagrees with the register", () => {
    expect(at(3)).toMatchObject({ status: "conflict", learnerId: null, method: "admission_name_conflict" });
  });
  it("suggests a name-only match but marks it for confirmation", () => {
    expect(at(4)).toMatchObject({ status: "probable", learnerId: "c", method: "name" });
  });
  it("treats similar names as ambiguous, with candidates", () => {
    expect(at(5).status).toBe("ambiguous");
    expect(at(5).candidates.map((c) => c.learnerId).sort()).toEqual(["e1", "e2"]);
  });
  it("leaves an unknown learner unmatched", () => {
    expect(at(6)).toMatchObject({ status: "unmatched", learnerId: null });
  });
  it("marks both rows for the same learner as duplicates", () => {
    expect(at(0).status).toBe("duplicate");
    expect(at(7).status).toBe("duplicate");
  });
  it("excludes summary rows", () => {
    expect(at(8)).toMatchObject({ status: "excluded", method: "summary_row" });
  });
});
