import { createRequire } from "node:module";
import { execSync } from "node:child_process";

const globalRoot = execSync("npm root -g", { encoding: "utf8" }).trim();
const require = createRequire(`${globalRoot}/playwright/package.json`);
const { chromium } = require("playwright");
const base = process.argv[2] || "http://127.0.0.1:5173";

const user = {
  id: "user-1",
  personId: "person-1",
  firstName: "Ada",
  lastName: "Admin",
  email: "admin@school.test",
  role: "school_admin",
  personType: "staff",
  mustChangePassword: false,
  school: { id: "school-1", code: "MAIN", name: "Probe School", timezone: "Asia/Kolkata" }
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));
await page.route("**/api/**", route => {
  const path = new URL(route.request().url()).pathname;
  if (path.endsWith("/auth/me")) return route.fulfill({ json: { user } });
  if (path.endsWith("/students")) return route.fulfill({ json: { students: [] } });
  if (path.endsWith("/student-details")) return route.fulfill({ json: { detailsById: {} } });
  if (path.endsWith("/bootstrap")) return route.fulfill({ json: { school: user.school } });
  if (path.endsWith("/notifications")) return route.fulfill({ json: { total: 0, items: [], counts: {} } });
  if (path.endsWith("/library/state")) {
    return route.fulfill({
      json: {
        revision: 0,
        currentDate: "2026-12-17",
        settings: { libraryName: "Probe Library", branchCode: "MAIN", academicTerm: "2026-27", dailyFineRate: 0, policies: {}, opacEnabled: false },
        books: [], members: [], circulations: [], racks: [], shelves: [], reservations: [], fines: []
      }
    });
  }
  return route.fulfill({ json: {} });
});

try {
  await page.goto(`${base}/index.html?module=${encodeURIComponent("Library Management")}`, { waitUntil: "domcontentloaded" });
  const toggle = page.getByRole("button", { name: "School modules" });
  await toggle.waitFor();
  const hidden = await page.locator("#school-module-sidebar").getAttribute("aria-hidden");
  if (hidden !== "true") throw new Error("school sidebar should start hidden");
  const frame = page.frameLocator("iframe[title='Library Management']");
  await frame.locator("[aria-label='Library Management pages']").waitFor();

  await toggle.click();
  await page.getByRole("button", { name: "Hide modules" }).waitFor();
  const schoolBox = await page.locator("#school-module-sidebar").boundingBox();
  const frameBox = await page.locator("iframe.library-frame").boundingBox();
  if (!schoolBox || schoolBox.width < 180) throw new Error(`school sidebar did not expand: ${JSON.stringify(schoolBox)}`);
  if (!frameBox || frameBox.x < schoolBox.x + schoolBox.width - 2) throw new Error("library pane is not beside the school sidebar");
  if (await page.locator("#school-module-sidebar").getAttribute("aria-hidden") === "true") throw new Error("expanded sidebar is still hidden from assistive tech");

  await page.getByRole("button", { name: "Hide modules" }).click();
  await page.getByRole("button", { name: "School modules" }).waitFor();
  if (await page.locator("#school-module-sidebar").getAttribute("aria-hidden") !== "true") throw new Error("school sidebar did not collapse");
  if (pageErrors.length) throw new Error(pageErrors.join("\n"));
  console.log("ok library sidebars");
} finally {
  await browser.close();
}
