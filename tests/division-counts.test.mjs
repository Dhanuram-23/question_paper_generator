import test from "node:test";
import assert from "node:assert/strict";
import { divisionPlan, generatePaper, sectionTally, swapAlt } from "../js/generator.js";

const divisions = ["history", "geography", "civics", "economics"];
const questions = divisions.flatMap((section) => ["mcq", "short", "reason", "long"].flatMap((type) =>
  Array.from({ length: 10 }, (_, i) => ({ id: `${section}-${type}-${i}`, section, unit: 1, type, q: `Question ${i}` }))));
const single = (type, n, from = "any") => ({ kind: "single", type, n, from });
const part = (mix, divisionCounts, more = {}) => ({ roman: "I", instr: "Answer", mix, divisionCounts, ...more });
const units = divisions.map((id) => `${id}:1`);

test("allocates exact division counts independently in every part and keeps question order", () => {
  const pattern = { parts: [
    part([single("mcq", 4)], { history: 1, geography: 2, civics: 0, economics: 1 }),
    part([single("short", 2, "civics"), single("long", 2)], { history: 1, geography: 0, civics: 2, economics: 1 }),
  ] };
  const { parts, warnings } = generatePaper(questions, pattern, units, "fixed-seed", divisions);
  assert.deepEqual(warnings, []);
  assert.deepEqual(sectionTally({ parts: [parts[0]] }), { history: 1, geography: 2, economics: 1 });
  assert.deepEqual(sectionTally({ parts: [parts[1]] }), { civics: 2, history: 1, economics: 1 });
  assert.deepEqual(parts[1].items.map((it) => it.alts[0].type), ["short", "short", "long", "long"]);
});

test("rejects totals, negative and fractional values, and fixed-source conflicts", () => {
  assert.match(divisionPlan(part([single("short", 2)], { history: 1, geography: 0, civics: 0, economics: 0 }), divisions).errors.join(" "), /total 2/);
  assert.match(divisionPlan(part([single("short", 1)], { history: -1, geography: 2, civics: 0, economics: 0 }), divisions).errors.join(" "), /non-negative/);
  assert.match(divisionPlan(part([single("short", 1)], { history: 0.5, geography: 0.5, civics: 0, economics: 0 }), divisions).errors.join(" "), /whole number/);
  assert.match(divisionPlan(part([single("short", 1, "history")], { history: 0, geography: 1, civics: 0, economics: 0 }), divisions).errors.join(" "), /fixed/);
});

test("a combined question and a map each count once, not once per sub-question or place", () => {
  const map = { id: "geo-map", section: "geography", type: "map", unit: "any", map_type: "indian map", q: ["A", "B", "C"] };
  const pattern = { parts: [part([
    { kind: "group", n: 1, from: "any", subs: [{ type: "short", k: 2, from: "any" }, { type: "reason", k: 1, from: "any" }] },
    { kind: "map", n: 1, places: 3, from: "geography", mapName: "India Map" },
  ], { history: 1, geography: 1, civics: 0, economics: 0 })] };
  const { parts, warnings } = generatePaper([...questions, map], pattern, units, "maps", divisions);
  assert.deepEqual(warnings, []);
  assert.equal(parts[0].items.length, 2);
  assert.equal(parts[0].items[0].alts[0].subs[0].items.length, 2);
  assert.equal(parts[0].items[1].alts[0].places.length, 3);
  assert.deepEqual(sectionTally({ parts }), { history: 1, geography: 1 });
});

test("Either/Or choices and swapped alternatives stay within their assigned division", () => {
  const pattern = { parts: [part([{ ...single("short", 1), orB: single("long", 1) }],
    { history: 0, geography: 0, civics: 1, economics: 0 }, { eitherOr: true })] };
  const { parts } = generatePaper(questions, pattern, units, "or", divisions);
  const paper = { parts };
  assert.deepEqual(parts[0].items[0].alts.map((b) => b.src.split(" ")[0]), ["civics", "civics"]);
  assert.equal(swapAlt(questions, paper, 0, 0, 1, units, () => 0.5), true);
  assert.equal(paper.parts[0].items[0].alts[1].src.split(" ")[0], "civics");
});
