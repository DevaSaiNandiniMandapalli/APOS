#!/usr/bin/env node
/** Phase 9 route, accessibility and layout audit across all registered tools. */

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:5173";
const REPORT = path.join(ROOT, "docs", "verification", "phase9-route-audit.json");
const source = readFileSync(path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"), "utf8");
const studioSource = readFileSync(path.join(ROOT, "apps", "apos-web", "src", "lib", "studios.ts"), "utf8");
const studioRegex = /id: "([^"]+)",\n    number: (\d+)/g;
const studios = [];
let studioMatch;
while ((studioMatch = studioRegex.exec(studioSource))) {
  studios.push({ id: studioMatch[1], number: Number(studioMatch[2]) });
}
const toolRegex = /id: "([^"]+)"[\s\S]*?status: "(planned|in-development|conditional|available)"/g;
const tools = [];
let match;
while ((match = toolRegex.exec(source))) {
  tools.push({ id: match[1], status: match[2] });
}
const unique = [...new Map(tools.map((tool) => [tool.id, tool])).values()];
const results = [];

async function labelState(locator) {
  return locator.evaluate((element) => {
    const id = element.getAttribute("id");
    const aria = element.getAttribute("aria-label");
    const labelledby = element.getAttribute("aria-labelledby");
    const wrappingLabel = element.closest("label");
    const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const text = (
      aria ||
      (labelledby
        ? document.getElementById(labelledby)?.textContent
        : null) ||
      explicit?.textContent ||
      wrappingLabel?.textContent ||
      ""
    ).trim();
    return { text, tag: element.tagName.toLowerCase() };
  });
}

function record(name, status, detail) {
  results.push({ name, status, detail });
  console.log(`[${status.toUpperCase()}] ${name} - ${detail}`);
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
try {
  for (const tool of unique) {
    if (tool.status === "planned") {
      const contextForTool = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const p = await contextForTool.newPage();
      try {
        const response = await p.goto(`${BASE}/tools/${tool.id}`, { waitUntil: "networkidle" });
        const h1 = await p.locator("h1").first().innerText().catch(() => "");
        const body = await p.locator("body").innerText();
        const ok =
          response?.status() === 200 &&
          Boolean(h1) &&
          body.includes("Planned") &&
          /Not implemented in APOS yet/i.test(body);
        record(
          `${tool.id} planned specification`,
          ok ? "pass" : "fail",
          `HTTP ${response?.status()} h1=${JSON.stringify(h1)} planned/specification state`,
        );
      } catch (error) {
        record(`${tool.id} planned specification`, "fail", error.message);
      } finally {
        await contextForTool.close();
      }
      continue;
    }
    if (tool.status !== "available" && tool.status !== "conditional") continue;
    const contextForTool = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const p = await contextForTool.newPage();
    const errors = [];
    p.on("pageerror", (error) => errors.push(error.message));
    try {
      const response = await p.goto(`${BASE}/tools/${tool.id}`, { waitUntil: "networkidle" });
      const h1 = await p.locator("h1").first().innerText().catch(() => "");
      const body = await p.locator("body").innerText();
      const hasStatus = body.includes("Available") || body.includes("Conditional");
      const notImplemented = /Not implemented in APOS yet/i.test(body);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      const unlabeled = [];
      for (const selector of ["input:not([type=hidden])", "select", "textarea"]) {
        const controls = p.locator(selector);
        for (let index = 0; index < (await controls.count()); index += 1) {
          const control = controls.nth(index);
          if (!(await control.isVisible())) continue;
          const state = await labelState(control);
          if (!state.text) unlabeled.push(`${state.tag}#${index}`);
        }
      }
      const buttons = p.getByRole("button");
      const unnamedButtons = [];
      for (let index = 0; index < (await buttons.count()); index += 1) {
        const name = (await buttons.nth(index).innerText().catch(() => "")).trim();
        if (!name && !(await buttons.nth(index).getAttribute("aria-label"))) {
          unnamedButtons.push(index);
        }
      }
      const ok =
        response?.status() === 200 &&
        Boolean(h1) &&
        hasStatus &&
        !notImplemented &&
        overflow <= 1 &&
        unlabeled.length === 0 &&
        unnamedButtons.length === 0 &&
        errors.length === 0;
      record(
        `${tool.id} route and accessibility`,
        ok ? "pass" : "fail",
        `HTTP ${response?.status()} h1=${JSON.stringify(h1)} overflow=${overflow} unlabeled=${unlabeled.join(",") || "none"} unnamedButtons=${unnamedButtons.length} errors=${errors.length}`,
      );
    } catch (error) {
      record(`${tool.id} route and accessibility`, "fail", error.message);
    } finally {
      await contextForTool.close();
    }
  }

  for (const studio of studios) {
    const contextForStudio = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const p = await contextForStudio.newPage();
    try {
      const response = await p.goto(`${BASE}/studios/${studio.id}`, { waitUntil: "networkidle" });
      const h1 = await p.locator("h1").first().innerText().catch(() => "");
      const body = await p.locator("body").innerText();
      const ok =
        response?.status() === 200 &&
        Boolean(h1) &&
        body.includes("Studio") &&
        body.includes("tools");
      record(
        `studio ${studio.number} ${studio.id}`,
        ok ? "pass" : "fail",
        `HTTP ${response?.status()} h1=${JSON.stringify(h1)}`,
      );
    } catch (error) {
      record(`studio ${studio.id}`, "fail", error.message);
    } finally {
      await contextForStudio.close();
    }
  }
} finally {
  await context.close();
  await browser.close();
}
writeFileSync(REPORT, JSON.stringify({ date: new Date().toISOString(), tools: unique.length, results }, null, 2));
console.log(`\n${results.filter((item) => item.status === "pass").length}/${results.length} route checks passed`);
console.log(`Report: ${REPORT}`);
