import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../src/pages/Reports/ReportsPage.jsx", import.meta.url), "utf8");
const dictionary = readFileSync(new URL("../src/i18n.jsx", import.meta.url), "utf8");

test("the school reports screen reads campus definitions and downloads the same table", () => {
  assert.match(page, /apiGet\("\/v1\/reports"\)/);
  assert.match(page, /format=" \+ format/);
  assert.match(page, /tExact\(row\.title\)/);
  assert.match(page, /tExact\(result/);
  assert.match(page, /uses\("from"\) && uses\("to"\)/);
  assert.match(page, /ranQuery/);
  assert.match(page, /truncated/);
  assert.match(page, /cell\(row\[column\]\)/);
  assert.doesNotMatch(page, /demo student/);
  assert.doesNotMatch(page, /Student Directory/);
  assert.doesNotMatch(page, /t\(cell/);
  assert.doesNotMatch(page, /t\(row\[/);
});

test("Hindi titles are dictionary keys and category labels are not rewritten there", () => {
  assert.match(dictionary, /"Category strength": "श्रेणी संख्या"/);
  assert.match(dictionary, /"Student strength": "विद्यार्थी संख्या"/);
  assert.match(dictionary, /"Pick a saved report, set its filters, and download the same table.": "सहेजी रिपोर्ट चुनें, उसके फ़िल्टर लगाएँ, और वही तालिका डाउनलोड करें।"/);
  assert.match(dictionary, /"Library status": "पुस्तकालय स्थिति"/);
  assert.match(dictionary, /"These reports have no campus record to read.": "इन रिपोर्टों का कोई कैम्पस रिकॉर्ड नहीं है।"/);
  assert.match(dictionary, /export function tExact/);
});
