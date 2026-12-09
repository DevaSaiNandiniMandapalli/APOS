#!/usr/bin/env node
/**
 * Phase 9 responsive, theme, contrast and keyboard accessibility audit.
 *
 * Covers all Available/Conditional tool routes and all 15 studio routes at the
 * required viewport widths, verifies light/dark/system themes, measures actual
 * rendered text contrast and exercises the mobile navigation and search modal
 * keyboard behavior.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BASE = process.env.APOS_BASE_URL || "http://127.0.0.1:5173";
const REPORT = path.join(ROOT, "docs", "verification", "phase9-responsive-a11y.json");
mkdirSync(path.dirname(REPORT), { recursive: true });

const toolsSource = readFileSync(
  path.join(ROOT, "apps", "apos-web", "src", "lib", "tools.ts"),
  "utf8",
);
const studiosSource = readFileSync(
  path.join(ROOT, "apps", "apos-web", "src", "lib", "studios.ts"),
  "utf8",
);
const toolRegex = /id: "([^"]+)"[\s\S]*?status: "(planned|in-development|conditional|available)"/g;
const studioRegex = /id: "([^"]+)",\n    number: (\d+)/g;
const tools = [];
let match;
while ((match = toolRegex.exec(toolsSource))) {
  tools.push({ id: match[1], status: match[2] });
}
const uniqueTools = [...new Map(tools.map((tool) => [tool.id, tool])).values()];
const studios = [];
while ((match = studioRegex.exec(studiosSource))) {
  studios.push({ id: match[1], number: Number(match[2]) });
}

const pages = [
  { path: "/", name: "overview" },
  { path: "/tools", name: "all tools" },
  { path: "/studios", name: "all studios" },
  ...uniqueTools
    .filter((tool) => tool.status === "available" || tool.status === "conditional")
    .map((tool) => ({ path: `/tools/${tool.id}`, name: tool.id, kind: "tool" })),
  ...studios.map((studio) => ({
    path: `/studios/${studio.id}`,
    name: `studio-${studio.number}-${studio.id}`,
    kind: "studio",
  })),
];

const viewports = [
  { label: "360x800", width: 360, height: 800 },
  { label: "375x812", width: 375, height: 812 },
  { label: "390x844", width: 390, height: 844 },
  { label: "430x932", width: 430, height: 932 },
  { label: "768x1024", width: 768, height: 1024 },
  { label: "1024x768", width: 1024, height: 768 },
  { label: "1280x800", width: 1280, height: 800 },
  { label: "1440x1000", width: 1440, height: 1000 },
  { label: "1920x1080", width: 1920, height: 1080 },
];

const layoutResults = [];
const themeResults = [];
const contrastResults = [];
const keyboardResults = [];
const failures = [];

function fail(list, detail) {
  list.push(detail);
  failures.push(detail);
}

async function layoutAudit(page, pageInfo, viewport, theme) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(`${BASE}${pageInfo.path}`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator("h1").first().waitFor({ timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const isHidden = (element) => {
      if (element.closest('[aria-hidden="true"], .sr-only')) return true;
      const style = getComputedStyle(element);
      return (
        style.display === "none" ||
        style.visibility === "hidden" ||
        Number(style.opacity) < 0.05
      );
    };
    const inScrollableContainer = (element) => {
      let parent = element.parentElement;
      while (parent) {
        const style = getComputedStyle(parent);
        if (["auto", "scroll"].includes(style.overflowX)) return true;
        parent = parent.parentElement;
      }
      return false;
    };
    const labelled = (element) => {
      const id = element.getAttribute("id");
      const aria = element.getAttribute("aria-label");
      const labelledby = element.getAttribute("aria-labelledby");
      const explicit = id
        ? document.querySelector(`label[for="${CSS.escape(id)}"]`)
        : null;
      const wrapping = element.closest("label");
      return Boolean(
        (aria || "").trim() ||
          (labelledby ? document.getElementById(labelledby)?.textContent : "") ||
          explicit?.textContent ||
          wrapping?.textContent,
      );
    };
    const viewportWidth = document.documentElement.clientWidth;
    const clipped = [];
    const unlabeled = [];
    const unnamedButtons = [];
    const smallButtons = [];
    const visibleDialogs = [];

    for (const element of document.querySelectorAll(
      'button, a[href], input:not([type="hidden"]), select, textarea',
    )) {
      if (isHidden(element)) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const tag = element.tagName.toLowerCase();
      const inScroller = inScrollableContainer(element);
      if (!inScroller && (rect.left < -2 || rect.right > viewportWidth + 2)) {
        clipped.push({
          tag,
          text: (element.innerText || element.getAttribute("aria-label") || "").trim().slice(0, 60),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        });
      }
      if (["input", "select", "textarea"].includes(tag) && !labelled(element)) {
        unlabeled.push(tag);
      }
      if (tag === "button") {
        const name = (
          element.innerText ||
          element.getAttribute("aria-label") ||
          element.getAttribute("title") ||
          ""
        ).trim();
        if (!name) unnamedButtons.push((element.getAttribute("class") || "").slice(0, 80));
        if (rect.width < 24 || rect.height < 24) {
          smallButtons.push({
            name: name.slice(0, 40),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        }
      }
    }
    for (const dialog of document.querySelectorAll('[role="dialog"]')) {
      if (isHidden(dialog)) continue;
      const rect = dialog.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) visibleDialogs.push(true);
    }
    return {
      overflow: Math.max(
        document.documentElement.scrollWidth - viewportWidth,
        document.body.scrollWidth - viewportWidth,
        0,
      ),
      h1: document.querySelector("h1")?.textContent?.trim() ?? "",
      clipped,
      unlabeled,
      unnamedButtons,
      smallButtons,
      visibleDialogs,
    };
  });
  const ok =
    response?.status() === 200 &&
    metrics.h1.length > 0 &&
    metrics.overflow <= 1 &&
    metrics.clipped.length === 0 &&
    metrics.unlabeled.length === 0 &&
    metrics.unnamedButtons.length === 0 &&
    metrics.smallButtons.length === 0 &&
    metrics.visibleDialogs.length === 0 &&
    errors.length === 0;
  const entry = {
    page: pageInfo.name,
    path: pageInfo.path,
    viewport: viewport.label,
    theme,
    status: ok ? "pass" : "fail",
    http: response?.status() ?? 0,
    overflow: metrics.overflow,
    clipped: metrics.clipped.slice(0, 5),
    unlabeled: metrics.unlabeled,
    unnamedButtons: metrics.unnamedButtons.slice(0, 5),
    smallButtons: metrics.smallButtons.slice(0, 5),
    pageErrors: errors,
  };
  layoutResults.push(entry);
  if (!ok) fail(failures, entry);
  return metrics;
}

async function contrastAudit(page, pageInfo, theme) {
  const failuresOnPage = await page.evaluate(() => {
    const parse = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((item) => Number(item.trim()));
      if (parts.length < 3 || parts.some((item) => !Number.isFinite(item))) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const linear = (value) => {
      const channel = value / 255;
      return channel <= 0.03928
        ? channel / 12.92
        : Math.pow((channel + 0.055) / 1.055, 2.4);
    };
    const luminance = (color) =>
      0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
    const contrast = (first, second) => {
      const a = luminance(first);
      const b = luminance(second);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const background = (element) => {
      let node = element;
      while (node) {
        const style = getComputedStyle(node);
        if (
          style.backgroundImage !== "none" &&
          style.backgroundImage !== "initial" &&
          node !== document.body
        ) {
          return null;
        }
        const color = parse(style.backgroundColor);
        if (color && color.a >= 0.95) return color;
        node = node.parentElement;
      }
      return parse(getComputedStyle(document.body).backgroundColor);
    };
    const hasHiddenAncestor = (element) => {
      let node = element;
      while (node) {
        if (node.getAttribute?.("aria-hidden") === "true") return true;
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return true;
        if (Number(style.opacity) < 0.99) return true;
        node = node.parentElement;
      }
      return false;
    };
    const results = [];
    const seen = new Set();
    const candidates = document.querySelectorAll(
      "p, span, a, button, h1, h2, h3, h4, h5, h6, li, label, td, th, small, strong, em, code, pre, figcaption, summary",
    );
    for (const element of candidates) {
      if (results.length >= 25) break;
      if (seen.has(element) || hasHiddenAncestor(element)) continue;
      const directText = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!directText) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const style = getComputedStyle(element);
      const foreground = parse(style.color);
      const backdrop = background(element);
      if (!foreground || !backdrop || foreground.a < 0.95) continue;
      const fontSize = Number.parseFloat(style.fontSize);
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
      const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const threshold = large ? 3 : 4.5;
      const ratio = contrast(foreground, backdrop);
      if (ratio + 0.01 < threshold) {
        results.push({
          text: directText.slice(0, 70),
          tag: element.tagName.toLowerCase(),
          className: String(element.className || "").slice(0, 100),
          ratio: Math.round(ratio * 100) / 100,
          threshold,
          fontSize,
          color: style.color,
          background: `rgb(${backdrop.r}, ${backdrop.g}, ${backdrop.b})`,
        });
      }
      seen.add(element);
    }
    return results;
  });
  const entry = {
    page: pageInfo.name,
    path: pageInfo.path,
    theme,
    status: failuresOnPage.length === 0 ? "pass" : "fail",
    failures: failuresOnPage,
  };
  contrastResults.push(entry);
  for (const failure of failuresOnPage) {
    fail(failures, {
      check: "contrast",
      page: pageInfo.name,
      theme,
      ...failure,
    });
  }
}

async function themeAudit(page, pageInfo, requestedMode) {
  const state = await page.evaluate(() => {
    const root = document.documentElement;
    const style = getComputedStyle(root);
    return {
      mode: root.dataset.theme,
      dark: root.classList.contains("dark"),
      textFaint: style.getPropertyValue("--text-faint").trim(),
      accent: style.getPropertyValue("--accent").trim(),
      accentContrast: style.getPropertyValue("--accent-contrast").trim(),
    };
  });
  const expectedDark =
    requestedMode === "dark" || (requestedMode === "system" && state.mode === "system" && state.dark);
  const ok = state.mode === requestedMode && state.dark === expectedDark;
  const entry = {
    page: pageInfo.name,
    mode: state.mode,
    resolvedDark: state.dark,
    status: ok ? "pass" : "fail",
    textFaint: state.textFaint,
    accent: state.accent,
    accentContrast: state.accentContrast,
  };
  themeResults.push(entry);
  if (!ok) fail(failures, { check: "theme", ...entry });
}

async function keyboardAudit(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/tools/merge-pdf`, { waitUntil: "networkidle" });
    const trigger = page.getByRole("button", { name: "Open navigation" });
    await trigger.focus();
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Navigation" });
    await dialog.waitFor({ state: "visible", timeout: 5_000 });
    await page.waitForTimeout(120);
    const focusInDialog = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label="Navigation"]');
      return Boolean(dialog?.contains(document.activeElement));
    });
    const focusableCount = await dialog.locator(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
    ).count();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });
    const focusReturned = await page.evaluate(
      () => document.activeElement?.getAttribute("aria-label") === "Open navigation",
    );
    const ok = focusInDialog && focusableCount > 0 && focusReturned;
    const entry = {
      check: "mobile navigation keyboard",
      status: ok ? "pass" : "fail",
      focusInDialog,
      focusableCount,
      focusReturned,
    };
    keyboardResults.push(entry);
    if (!ok) fail(failures, entry);

    const searchTrigger = page.getByRole("button", { name: "Search tools" });
    await searchTrigger.focus();
    await searchTrigger.press("Enter");
    const searchDialog = page.getByRole("dialog", { name: "Search tools" });
    await searchDialog.waitFor({ state: "visible", timeout: 5_000 });
    const searchFocused = await page.evaluate(() =>
      document.activeElement?.getAttribute("aria-label") === "Search tools",
    );
    await page.keyboard.press("Escape");
    await searchDialog.waitFor({ state: "hidden", timeout: 5_000 });
    const searchFocusReturned = await page.evaluate(
      () => document.activeElement?.getAttribute("aria-label") === "Search tools",
    );
    const searchOk = searchFocused && searchFocusReturned;
    const searchEntry = {
      check: "search dialog keyboard",
      status: searchOk ? "pass" : "fail",
      searchFocused,
      searchFocusReturned,
    };
    keyboardResults.push(searchEntry);
    if (!searchOk) fail(failures, searchEntry);
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  await keyboardAudit(browser);

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      colorScheme: "light",
    });
    const page = await context.newPage();
    try {
      for (const pageInfo of pages) {
        await layoutAudit(page, pageInfo, viewport, "light");
      }
    } finally {
      await context.close();
    }
    console.log(
      `[layout] ${viewport.label}: ${layoutResults.filter((item) => item.viewport === viewport.label && item.status === "pass").length}/${pages.length}`,
    );
  }

  for (const theme of ["light", "dark", "system"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      colorScheme: "dark",
    });
    await context.addInitScript((value) => {
      window.localStorage.setItem("apos.theme", value);
    }, theme);
    const page = await context.newPage();
    try {
      for (const pageInfo of pages) {
        await layoutAudit(page, pageInfo, { label: "1440x1000", width: 1440, height: 1000 }, theme);
        await themeAudit(page, pageInfo, theme);
        if (theme !== "system") await contrastAudit(page, pageInfo, theme);
      }
    } finally {
      await context.close();
    }
    console.log(`[theme] ${theme}: complete`);
  }
} finally {
  await browser.close();
}

const summary = {
  date: new Date().toISOString(),
  environment: {
    browser: "Microsoft Edge (Playwright, headless)",
    viewports: viewports.map((viewport) => viewport.label),
    themes: ["light", "dark", "system"],
  },
  inventory: {
    pages: pages.length,
    tools: uniqueTools.filter((tool) => ["available", "conditional"].includes(tool.status)).length,
    studios: studios.length,
  },
  totals: {
    layoutChecks: layoutResults.length,
    layoutPassed: layoutResults.filter((item) => item.status === "pass").length,
    themeChecks: themeResults.length,
    themePassed: themeResults.filter((item) => item.status === "pass").length,
    contrastChecks: contrastResults.length,
    contrastPassed: contrastResults.filter((item) => item.status === "pass").length,
    keyboardChecks: keyboardResults.length,
    keyboardPassed: keyboardResults.filter((item) => item.status === "pass").length,
    failures: failures.length,
  },
  keyboard: keyboardResults,
  layoutFailures: layoutResults.filter((item) => item.status === "fail"),
  themeFailures: themeResults.filter((item) => item.status === "fail"),
  contrastFailures: contrastResults.filter((item) => item.status === "fail"),
  layoutByViewport: viewports.map((viewport) => ({
    viewport: viewport.label,
    checks: layoutResults.filter((item) => item.viewport === viewport.label).length,
    passed: layoutResults.filter(
      (item) => item.viewport === viewport.label && item.status === "pass",
    ).length,
  })),
};
writeFileSync(REPORT, JSON.stringify(summary, null, 2));
console.log(`\n${summary.totals.layoutPassed}/${summary.totals.layoutChecks} layout checks passed`);
console.log(`${summary.totals.themePassed}/${summary.totals.themeChecks} theme checks passed`);
console.log(`${summary.totals.contrastPassed}/${summary.totals.contrastChecks} contrast pages passed`);
console.log(`${summary.totals.keyboardPassed}/${summary.totals.keyboardChecks} keyboard checks passed`);
console.log(`Failures: ${summary.totals.failures}`);
console.log(`Report: ${REPORT}`);
if (summary.totals.failures > 0) process.exitCode = 1;
