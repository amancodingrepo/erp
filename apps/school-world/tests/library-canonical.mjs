import { createRequire } from "node:module";
import { execSync } from "node:child_process";

const globalRoot = execSync("npm root -g", { encoding: "utf8" }).trim();
const require = createRequire(`${globalRoot}/playwright/package.json`);
const { chromium } = require("playwright");

const base = process.argv[2] || "http://127.0.0.1:5173";

const browser = await chromium.launch();
const page = await browser.newPage();
try {
  await page.goto(`${base}/library.html?libraryPage=catalog`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "School World" }).waitFor();
  const child = await page.evaluate(() => {
    const link = document.querySelector('link[rel="canonical"]');
    const anchor = document.querySelector("a[target='_top']");
    return {
      canonical: link?.href || "",
      anchor: anchor?.href || "",
      text: anchor?.textContent || ""
    };
  });
  const canonical = new URL(child.canonical);
  const anchor = new URL(child.anchor);
  if (canonical.pathname !== "/index.html" || canonical.searchParams.get("module") !== "Library Management" || canonical.searchParams.has("libraryPage")) {
    throw new Error(`library canonical is not the parent module: ${child.canonical}`);
  }
  if (anchor.href !== canonical.href || child.text !== "School World") {
    throw new Error(`parent link does not match the canonical URL: ${child.anchor}`);
  }

  await page.getByRole("link", { name: "School World" }).click();
  await page.waitForURL(url => url.pathname.endsWith("/index.html") && url.searchParams.get("module") === "Library Management");
  const parentCanonical = await page.evaluate(() => document.querySelector('link[rel="canonical"]')?.href || "");
  const parentUrl = new URL(parentCanonical);
  if (parentUrl.searchParams.get("module") !== "Library Management" || parentUrl.searchParams.has("libraryPage")) {
    throw new Error(`parent page canonical is wrong: ${parentCanonical}`);
  }
  if (parentUrl.pathname + parentUrl.search !== new URL(page.url()).pathname + new URL(page.url()).search) {
    throw new Error(`parent canonical ${parentCanonical} does not match ${page.url()}`);
  }
  console.log(`ok canonical ${canonical.href}`);
} finally {
  await browser.close();
}
