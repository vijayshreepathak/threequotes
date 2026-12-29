import { describe, expect, it } from "vitest";
import { parsePastedItems } from "@/lib/paste";

describe("pasting a list of items", () => {
  it("leaves ordinary text alone", () => { expect(parsePastedItems("Office chair")).toBeNull(); expect(parsePastedItems("")).toBeNull(); });
  it("reads rows from a spreadsheet, with a heading row and serial numbers", () => {
    expect(parsePastedItems("S.No\tItem\tSpecification\tQty\tUnit\n1\tChair\tMesh back\t1,200\tnos\r\n2\tCable\tCat 6\t12.5\tmetres\n")).toEqual([
      { name: "Chair", spec: "Mesh back", qty: "1200", unit: "nos" }, { name: "Cable", spec: "Cat 6", qty: "12.5", unit: "metres" },
    ]);
  });
  it("reads a list typed in a message", () => {
    expect(parsePastedItems("- 40 x Office chair\n- 12 Standing desk\nMeeting table - 2 nos\n3) Whiteboard")).toEqual([
      { name: "Office chair", spec: "", qty: "40", unit: "nos" }, { name: "Standing desk", spec: "", qty: "12", unit: "nos" },
      { name: "Meeting table", spec: "", qty: "2", unit: "nos" }, { name: "Whiteboard", spec: "", qty: "1", unit: "nos" },
    ]);
  });
  it("copes with a missing quantity or an empty cell", () => expect(parsePastedItems("Chair\t\tMesh")).toEqual([{ name: "Chair", spec: "Mesh", qty: "1", unit: "nos" }]));
});
