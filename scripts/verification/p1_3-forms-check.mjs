#!/usr/bin/env node
/**
 * P1.3 browser end-to-end verification for Fill, Create and Edit PDF Forms.
 *
 * Uses the real APOS UI on a local preview or Docker URL, downloads each
 * generated PDF, and independently inspects it with pypdf. No external service
 * is contacted; external request origins are recorded and must stay empty.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const WEB_ROOT = path.join(ROOT, "apps", "apos-web");
const FIXTURES = path.join(ROOT, ".apos", "fixtures");
const OUT = path.join(ROOT, ".apos", "output", "p1_3");
const REPORT = path.join(ROOT, "docs", "verification", "p1_3-forms-results.json");
const SCREENSHOTS = path.join(ROOT, "docs", "verification", "screenshots");
const PYTHON =
  process.platform === "win32"
    ? path.join(ROOT, "apps", "apos-api", ".venv", "Scripts", "python.exe")
    : path.join(ROOT, "apps", "apos-api", ".venv", "bin", "python");
const INSPECTOR = path.join(ROOT, "scripts", "verification", "p1_3-inspect-forms.py");
const BASE = process.env.APOS_BASE_URL ?? "http://127.0.0.1:4173";
const START_PREVIEW = !process.env.APOS_BASE_URL;
const results = [];
const externalOrigins = new Set();
const consoleErrors = [];

function record(name, status, detail, extra = {}) {
  results.push({ name, status, detail, ...extra });
  console.log(`  [${status.toUpperCase()}] ${name} - ${detail}`);
}

function hash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function inspect(file) {
  const raw = execFileSync(PYTHON, [INSPECTOR, file], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  const parsed = JSON.parse(raw);
  if (parsed.error) throw new Error(`inspection failed: ${parsed.error}`);
  return parsed;
}

function fixture(name) {
  return path.join(FIXTURES, name);
}

async function newPage(browser, route, viewport = { width: 1440, height: 1100 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("request", (request) => {
    try {
      const url = new URL(request.url());
      if (
        (url.protocol === "http:" || url.protocol === "https:") &&
        url.origin !== BASE
      ) {
        externalOrigins.add(url.origin);
      }
    } catch {
      // Ignore non-URL requests.
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    errors.push(`PAGEERROR ${error.message}`);
    consoleErrors.push(`PAGEERROR ${error.message}`);
  });
  const response = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  if (!response || response.status() !== 200) {
    throw new Error(`${route} returned ${response?.status() ?? "no response"}`);
  }
  return { context, page, errors };
}

async function upload(page, file) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

async function downloadPdf(page, file) {
  const button = page.getByRole("button", { name: "Download PDF", exact: true });
  await button.waitFor({ timeout: 120_000 });
  const promise = page.waitForEvent("download", { timeout: 30_000 });
  await button.click();
  const download = await promise;
  await download.saveAs(file);
  return file;
}

function consoleClean(errors) {
  return errors.every((message) =>
    /Failed to load resource: the server responded with a status of \d+/.test(message),
  );
}

function fieldByName(inspection, name) {
  return inspection.fields.find((field) => field.name === name);
}

async function testRoutes(browser) {
  const expectations = {
    "fill-pdf-form": "Fill PDF Forms",
    "create-pdf-form": "Create PDF Forms",
    "edit-pdf-form": "Edit PDF Forms",
  };
  for (const [id, title] of Object.entries(expectations)) {
    const { context, page, errors } = await newPage(browser, `/tools/${id}`);
    try {
      const heading = (await page.locator("h1").first().textContent())?.trim();
      record(
        `Route ${id}`,
        heading === title ? "pass" : "fail",
        `${heading ?? "no heading"}; console errors=${errors.length}`,
      );
    } catch (error) {
      record(`Route ${id}`, "fail", error.message);
    } finally {
      await context.close();
    }
  }
}

async function testFillAllFields(browser) {
  const source = fixture("p1_3-form-all.pdf");
  const before = hash(source);
  const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
  try {
    await upload(page, source);
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    const detected = await Promise.all(
      ["fullName", "email", "agree", "plan", "country", "comments"].map(
        async (name) => (await page.getByLabel(name).count()) > 0,
      ),
    );
    record(
      "Fill detects all six fields",
      detected.every(Boolean) ? "pass" : "fail",
      `fullName/email/agree/plan/country/comments = ${detected.join(", ")}`,
    );
    const initial = {
      fullName: await page.getByLabel("fullName").inputValue(),
      plan: await page.getByLabel("plan", { exact: true }).inputValue(),
      country: await page.getByLabel("country", { exact: true }).inputValue(),
    };
    record(
      "Fill initial values",
      initial.fullName === "Alice Example" &&
        initial.plan === "Basic" &&
        initial.country === "India"
        ? "pass"
        : "fail",
      JSON.stringify(initial),
    );

    await page.getByLabel("fullName").fill("Bob Example");
    await page.getByLabel("email").fill("bob@example.com");
    await page.getByLabel("agree").check();
    await page.getByLabel("plan").selectOption("Pro");
    await page.getByLabel("country").selectOption("Germany");
    await page.getByLabel("comments").fill("Line one\nLine two");
    await page.getByText("Ready to fill", { exact: true }).waitFor({ timeout: 15_000 });
    await page.getByRole("button", { name: "Fill and download PDF" }).click();
    await page.getByText("Filled form is ready", { exact: true }).waitFor({ timeout: 120_000 });
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_3-fill-filled.png"),
      fullPage: true,
    });
    const output = await downloadPdf(page, path.join(OUT, "fill-all.pdf"));
    const inspected = inspect(output);
    const values = Object.fromEntries(
      inspected.fields.map((field) => [field.name, field.value]),
    );
    record(
      "Fill output structure",
      inspected.pageCount === 2 &&
        inspected.hasAcroForm &&
        inspected.fieldCount === 6 &&
        inspected.danglingAnnots === 0
        ? "pass"
        : "fail",
      `${inspected.pageCount} pages, ${inspected.fieldCount} fields, ${inspected.widgetCount} widgets, ${inspected.danglingAnnots} dangling annots`,
    );
    record(
      "Fill values persist after reopening",
      values.fullName === "Bob Example" &&
        values.email === "bob@example.com" &&
        values.agree === true &&
        values.plan === "Pro" &&
        values.country === "Germany" &&
        values.comments === "Line one\nLine two"
        ? "pass"
        : "fail",
      JSON.stringify(values),
    );
    record(
      "Fill keeps fields editable",
      inspected.fields.every((field) => field.widgetCount > 0) &&
        inspected.fieldCount === 6
        ? "pass"
        : "fail",
      "AcroForm widgets remain; no flattening",
    );
    record(
      "Fill preserves page content",
      inspected.firstPageText.includes("APOS P1.3 Forms Fixture") ? "pass" : "fail",
      `${inspected.firstPageText.slice(0, 48)}...`,
    );
    record(
      "Fill source untouched",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Fill no external requests",
      externalOrigins.size === 0 ? "pass" : "fail",
      externalOrigins.size === 0 ? "no external origins" : [...externalOrigins].join(", "),
    );
    record(
      "Fill console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Fill all fields E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testFillValidationAndPages(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
  try {
    await upload(page, fixture("p1_3-form-all.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByLabel("fullName").fill("");
    await page.getByText('Required field "fullName" is empty.', { exact: true }).waitFor();
    const initiallyDisabled = await page
      .getByRole("button", { name: "Fill and download PDF" })
      .isDisabled();
    await page.getByLabel("agree").check();
    const stillDisabled = await page
      .getByRole("button", { name: "Fill and download PDF" })
      .isDisabled();
    record(
      "Fill required-field validation",
      initiallyDisabled && stillDisabled ? "pass" : "fail",
      "save disabled while fullName is empty",
    );
    await page.getByLabel("fullName").fill("Alice Example");
    await page.getByText("Ready to fill", { exact: true }).waitFor();
    await page.getByLabel("Show fields for page").selectOption("2");
    const commentsVisible = await page.getByLabel("comments").isVisible();
    const firstPageHidden = (await page.getByLabel("fullName").count()) === 0;
    record(
      "Fill multi-page field filter",
      commentsVisible && firstPageHidden ? "pass" : "fail",
      `comments visible=${commentsVisible}, fullName hidden=${firstPageHidden}`,
    );
    await page.getByLabel("Show fields for page").selectOption("all");
    record(
      "Fill validation no download",
      (await page.getByText("Filled form is ready", { exact: true }).count()) === 0
        ? "pass"
        : "fail",
      "no output generated during validation-only flow",
    );
    record(
      "Fill validation console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Fill validation E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testFillNoFormAndXfa(browser) {
  {
    const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
    try {
      await upload(page, fixture("p1_3-no-form.pdf"));
      await page.getByText("No AcroForm fields detected", { exact: true }).waitFor({
        timeout: 30_000,
      });
      const fakeFields = await page.locator('input[aria-label="fullName"]').count();
      const disabled = await page
        .getByRole("button", { name: "Fill and download PDF" })
        .isDisabled();
      record(
        "Fill no-form handling",
        fakeFields === 0 && disabled ? "pass" : "fail",
        `fake fields=${fakeFields}, save disabled=${disabled}`,
      );
      record(
        "Fill no-form console",
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record("Fill no-form E2E", "fail", error.message);
    } finally {
      await context.close();
    }
  }
  {
    const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
    try {
      await upload(page, fixture("p1_3-xfa.pdf"));
      await page.getByText("XFA form detected", { exact: true }).waitFor({ timeout: 30_000 });
      const disabled = await page
        .getByRole("button", { name: "Fill and download PDF" })
        .isDisabled();
      record(
        "Fill XFA handling",
        disabled ? "pass" : "fail",
        `XFA warning shown; save disabled=${disabled}`,
      );
      record(
        "Fill XFA console",
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record("Fill XFA E2E", "fail", error.message);
    } finally {
      await context.close();
    }
  }
}

async function testFillUnsupportedPreserved(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
  try {
    await upload(page, fixture("p1_3-unsupported.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByText(/1 supported/).first().waitFor();
    const unsupportedText =
      (await page.getByText("Preserved but unsupported", { exact: true }).locator("..").innerText()) ||
      "";
    record(
      "Fill reports unsupported fields",
      unsupportedText.includes("interests") && unsupportedText.includes("resetButton")
        ? "pass"
        : "fail",
      unsupportedText.replace(/\s+/g, " ").slice(0, 140),
    );
    await page.getByLabel("note").fill("Updated note");
    await page.getByRole("button", { name: "Fill and download PDF" }).click();
    await page.getByText("Filled form is ready", { exact: true }).waitFor({ timeout: 120_000 });
    const output = await downloadPdf(page, path.join(OUT, "fill-unsupported.pdf"));
    const inspected = inspect(output);
    const interests = fieldByName(inspected, "interests");
    const resetButton = fieldByName(inspected, "resetButton");
    record(
      "Fill preserves unsupported fields",
      inspected.fieldCount === 3 &&
        fieldByName(inspected, "note")?.value === "Updated note" &&
        interests?.kind === "option-list" &&
        resetButton?.kind === "button" &&
        inspected.danglingAnnots === 0
        ? "pass"
        : "fail",
      `${inspected.fieldCount} fields; interests=${interests?.kind}, resetButton=${resetButton?.kind}`,
    );
    record(
      "Fill unsupported console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Fill unsupported E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testFillEncryptedMalformed(browser) {
  {
    const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
    try {
      await upload(page, fixture("phase7-encrypted.pdf"));
      await page.getByText(/password-protected|encrypted/i).first().waitFor({ timeout: 30_000 });
      record(
        "Fill encrypted PDF rejected",
        (await page.getByText("Filled form is ready", { exact: true }).count()) === 0
          ? "pass"
          : "fail",
        "password/encryption guidance shown; no output",
      );
      record(
        "Fill encrypted console",
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record("Fill encrypted E2E", "fail", error.message);
    } finally {
      await context.close();
    }
  }
  {
    const { context, page, errors } = await newPage(browser, "/tools/fill-pdf-form");
    try {
      await upload(page, fixture("phase4-malformed.pdf"));
      await page.getByText(/valid PDF|could not be read|invalid/i).first().waitFor({
        timeout: 30_000,
      });
      record(
        "Fill malformed PDF rejected",
        (await page.getByText("Filled form is ready", { exact: true }).count()) === 0
          ? "pass"
          : "fail",
        "invalid-PDF guidance shown; no output",
      );
      record(
        "Fill malformed console",
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record("Fill malformed E2E", "fail", error.message);
    } finally {
      await context.close();
    }
  }
}

async function testFillMobile(browser) {
  const { context, page, errors } = await newPage(
    browser,
    "/tools/fill-pdf-form",
    { width: 390, height: 844 },
  );
  try {
    await upload(page, fixture("p1_3-form-all.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_3-fill-mobile.png"),
      fullPage: true,
    });
    record(
      "Fill mobile layout",
      overflow <= 1 && consoleClean(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record("Fill mobile E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCreateBlankAllFields(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/create-pdf-form");
  try {
    await page.getByRole("button", { name: "Start with a blank page" }).click();
    await page.getByText("New fields", { exact: true }).waitFor();

    await page.getByLabel("Field name 1").fill("customerName");
    await page.getByLabel("Field default 1").fill("Dana Example");
    await page.getByLabel("Field required 1").check();

    await page.getByRole("button", { name: "Add checkbox" }).click();
    await page.getByLabel("Field name 2").fill("consent");
    await page.getByLabel("Field default checked 2").check();
    await page.getByLabel("Field required 2").check();

    await page.getByRole("button", { name: "Add radio group" }).click();
    await page.getByLabel("Field name 3").fill("tier");
    await page.getByLabel("Field options 3").fill("Basic\nPro\nEnterprise");
    await page.getByLabel("Field default 3").selectOption("Pro");

    await page.getByRole("button", { name: "Add dropdown" }).click();
    await page.getByLabel("Field name 4").fill("country");
    await page.getByLabel("Field options 4").fill("India\nUnited States\nGermany");
    await page.getByLabel("Field default 4").selectOption("India");

    const enabled = await page
      .getByRole("button", { name: "Create interactive PDF" })
      .isEnabled();
    record(
      "Create validates four field drafts",
      enabled ? "pass" : "fail",
      "text, checkbox, radio and dropdown drafts ready",
    );
    await page.getByRole("button", { name: "Create interactive PDF" }).click();
    await page.getByText("Interactive form is ready", { exact: true }).waitFor({
      timeout: 120_000,
    });
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_3-create-ready.png"),
      fullPage: true,
    });
    const output = await downloadPdf(page, path.join(OUT, "create-blank.pdf"));
    const inspected = inspect(output);
    const customer = fieldByName(inspected, "customerName");
    const consent = fieldByName(inspected, "consent");
    const tier = fieldByName(inspected, "tier");
    const country = fieldByName(inspected, "country");
    record(
      "Create writes real AcroForm fields",
      inspected.pageCount === 1 &&
        inspected.hasAcroForm &&
        inspected.fieldCount === 4 &&
        inspected.widgetCount >= 6 &&
        inspected.danglingAnnots === 0
        ? "pass"
        : "fail",
      `${inspected.pageCount} page, ${inspected.fieldCount} fields, ${inspected.widgetCount} widgets, ${inspected.danglingAnnots} dangling annots`,
    );
    record(
      "Create field types and defaults",
      customer?.kind === "text" &&
        customer?.value === "Dana Example" &&
        customer?.required === true &&
        consent?.kind === "checkbox" &&
        consent?.value === true &&
        tier?.kind === "radio" &&
        tier?.value === "Pro" &&
        JSON.stringify(tier?.options) === JSON.stringify(["Basic", "Pro", "Enterprise"]) &&
        country?.kind === "dropdown" &&
        country?.value === "India" &&
        JSON.stringify(country?.options) === JSON.stringify(["India", "United States", "Germany"])
        ? "pass"
        : "fail",
      JSON.stringify({
        customer: customer?.value,
        consent: consent?.value,
        tier: tier?.value,
        country: country?.value,
      }),
    );
    record(
      "Create no external requests",
      externalOrigins.size === 0 ? "pass" : "fail",
      externalOrigins.size === 0 ? "no external origins" : [...externalOrigins].join(", "),
    );
    record(
      "Create blank console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Create blank E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCreateExistingPdf(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/create-pdf-form");
  try {
    await upload(page, fixture("p1_3-no-form.pdf"));
    await page.getByText("New fields", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Add text field" }).click();
    await page.getByLabel("Field name 1").fill("notes");
    await page.getByLabel("Field default 1").fill("Existing PDF field");
    await page.getByRole("button", { name: "Create interactive PDF" }).click();
    await page.getByText("Interactive form is ready", { exact: true }).waitFor({
      timeout: 120_000,
    });
    const output = await downloadPdf(page, path.join(OUT, "create-existing.pdf"));
    const inspected = inspect(output);
    record(
      "Create on existing PDF preserves content",
      inspected.pageCount === 1 &&
        inspected.danglingAnnots === 0 &&
        fieldByName(inspected, "notes")?.value === "Existing PDF field" &&
        inspected.firstPageText.includes("APOS P1.3 no-form fixture")
        ? "pass"
        : "fail",
      `${inspected.pageCount} page, ${inspected.fieldCount} field, text preserved=${
        inspected.firstPageText.includes("APOS P1.3 no-form fixture")
      }`,
    );
    record(
      "Create existing PDF console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Create existing PDF E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCreateValidation(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/create-pdf-form");
  try {
    await page.getByRole("button", { name: "Start with a blank page" }).click();
    await page.getByText("New fields", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Add text field" }).click();
    await page.getByLabel("Field name 2").fill("text1");
    await page.getByText(/already exists in this form/).waitFor();
    const duplicateDisabled = await page
      .getByRole("button", { name: "Create interactive PDF" })
      .isDisabled();
    record(
      "Create duplicate-name validation",
      duplicateDisabled ? "pass" : "fail",
      "duplicate name blocks creation",
    );

    await page.getByLabel("Field name 2").fill("second");
    await page.getByLabel("Field X 1").fill("590");
    await page.getByText(/outside page 1/).waitFor();
    const boundsDisabled = await page
      .getByRole("button", { name: "Create interactive PDF" })
      .isDisabled();
    record(
      "Create page-bounds validation",
      boundsDisabled ? "pass" : "fail",
      "out-of-bounds field blocks creation",
    );

    await page.getByLabel("Field X 1").fill("50");
    await page.getByLabel("Field name 1").fill("nested.name");
    await page.getByText(/nested\/dotted name/).waitFor();
    const dottedDisabled = await page
      .getByRole("button", { name: "Create interactive PDF" })
      .isDisabled();
    await page.getByLabel("Field name 1").fill("text1");
    const recovered = await page
      .getByRole("button", { name: "Create interactive PDF" })
      .isEnabled();
    record(
      "Create dotted-name validation and recovery",
      dottedDisabled && recovered ? "pass" : "fail",
      "dotted name rejected; flat name re-enables creation",
    );
    record(
      "Create validation console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Create validation E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCreateXfa(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/create-pdf-form");
  try {
    await upload(page, fixture("p1_3-xfa.pdf"));
    await page.getByText("XFA form detected", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Add text field" }).click();
    const disabled = await page
      .getByRole("button", { name: "Create interactive PDF" })
      .isDisabled();
    record(
      "Create XFA blocked",
      disabled ? "pass" : "fail",
      `XFA warning shown; create disabled=${disabled}`,
    );
    record(
      "Create XFA console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Create XFA E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testCreateMobile(browser) {
  const { context, page, errors } = await newPage(
    browser,
    "/tools/create-pdf-form",
    { width: 390, height: 844 },
  );
  try {
    await page.getByRole("button", { name: "Start with a blank page" }).click();
    await page.getByRole("button", { name: "Add dropdown" }).click();
    await page.getByText("Placement preview", { exact: true }).waitFor();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_3-create-mobile.png"),
      fullPage: true,
    });
    record(
      "Create mobile layout",
      overflow <= 1 && consoleClean(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record("Create mobile E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEditAll(browser) {
  const source = fixture("p1_3-form-all.pdf");
  const before = hash(source);
  const { context, page, errors } = await newPage(browser, "/tools/edit-pdf-form");
  try {
    await upload(page, source);
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    const initialPlan = await page.getByLabel("plan", { exact: true }).inputValue();
    const initialCountry = await page.getByLabel("country", { exact: true }).inputValue();
    record(
      "Edit initial radio/dropdown values",
      initialPlan === "Basic" && initialCountry === "India" ? "pass" : "fail",
      `plan=${initialPlan}, country=${initialCountry}`,
    );

    await page.getByLabel("Rename fullName").fill("applicantName");
    await page.getByLabel("fullName", { exact: true }).fill("Carol Example");
    await page.getByLabel("Required fullName").uncheck();
    await page.getByLabel("Read-only fullName").check();
    await page
      .locator('[data-field-name="comments"]')
      .getByRole("button", { name: "Remove field" })
      .click();
    const saveEnabled = await page
      .getByRole("button", { name: "Save edited form" })
      .isEnabled();
    record(
      "Edit supports rename, value, properties and removal",
      saveEnabled ? "pass" : "fail",
      "pending edits are valid",
    );
    await page.getByRole("button", { name: "Save edited form" }).click();
    await page.getByText("Edited form is ready", { exact: true }).waitFor({
      timeout: 120_000,
    });
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_3-edit-ready.png"),
      fullPage: true,
    });
    const output = await downloadPdf(page, path.join(OUT, "edit-all.pdf"));
    const inspected = inspect(output);
    const applicant = fieldByName(inspected, "applicantName");
    record(
      "Edit output structure",
      inspected.pageCount === 2 &&
        inspected.fieldCount === 5 &&
        fieldByName(inspected, "fullName") === undefined &&
        fieldByName(inspected, "comments") === undefined &&
        inspected.danglingAnnots === 0
        ? "pass"
        : "fail",
      `${inspected.pageCount} pages, ${inspected.fieldCount} fields, ${inspected.danglingAnnots} dangling annots; fullName/comments removed`,
    );
    record(
      "Edit rename, value and flags persist",
      applicant?.kind === "text" &&
        applicant?.value === "Carol Example" &&
        applicant?.required === false &&
        applicant?.readOnly === true
        ? "pass"
        : "fail",
      JSON.stringify({
        value: applicant?.value,
        required: applicant?.required,
        readOnly: applicant?.readOnly,
      }),
    );
    record(
      "Edit preserves other field values",
      fieldByName(inspected, "plan")?.value === "Basic" &&
        fieldByName(inspected, "country")?.value === "India" &&
        fieldByName(inspected, "email") !== undefined
        ? "pass"
        : "fail",
      "plan/country/email preserved",
    );
    record(
      "Edit preserves page content",
      inspected.firstPageText.includes("APOS P1.3 Forms Fixture") ? "pass" : "fail",
      `${inspected.firstPageText.slice(0, 48)}...`,
    );
    record(
      "Edit source untouched",
      hash(source) === before ? "pass" : "fail",
      "source SHA-256 unchanged",
    );
    record(
      "Edit console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Edit all fields E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEditValidation(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/edit-pdf-form");
  try {
    await upload(page, fixture("p1_3-form-all.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByLabel("Rename email").fill("fullName");
    await page.getByText(/used more than once|already exists/).waitFor();
    const disabled = await page
      .getByRole("button", { name: "Save edited form" })
      .isDisabled();
    await page.getByLabel("Rename email").fill("contactEmail");
    const enabled = await page
      .getByRole("button", { name: "Save edited form" })
      .isEnabled();
    record(
      "Edit duplicate rename validation",
      disabled && enabled ? "pass" : "fail",
      "duplicate rename blocked; unique rename recovers",
    );
    record(
      "Edit validation console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Edit validation E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEditUnsupportedPreserved(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/edit-pdf-form");
  try {
    await upload(page, fixture("p1_3-unsupported.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    const preservedText =
      (await page.getByText("Preserved but unsupported", { exact: true }).locator("..").innerText()) ||
      "";
    record(
      "Edit reports unsupported fields",
      preservedText.includes("interests") && preservedText.includes("resetButton")
        ? "pass"
        : "fail",
      preservedText.replace(/\s+/g, " ").slice(0, 140),
    );
    await page.getByLabel("Rename note").fill("editedNote");
    await page.getByLabel("note", { exact: true }).fill("Changed text");
    await page.getByRole("button", { name: "Save edited form" }).click();
    await page.getByText("Edited form is ready", { exact: true }).waitFor({
      timeout: 120_000,
    });
    const output = await downloadPdf(page, path.join(OUT, "edit-unsupported.pdf"));
    const inspected = inspect(output);
    record(
      "Edit preserves unsupported fields",
      inspected.fieldCount === 3 &&
        fieldByName(inspected, "editedNote")?.value === "Changed text" &&
        fieldByName(inspected, "interests")?.kind === "option-list" &&
        fieldByName(inspected, "resetButton")?.kind === "button" &&
        inspected.danglingAnnots === 0
        ? "pass"
        : "fail",
      `${inspected.fieldCount} fields; interests/resetButton preserved`,
    );
    record(
      "Edit unsupported console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Edit unsupported E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEditNoFormAndXfa(browser) {
  {
    const { context, page, errors } = await newPage(browser, "/tools/edit-pdf-form");
    try {
      await upload(page, fixture("p1_3-no-form.pdf"));
      await page.getByText("No AcroForm fields detected", { exact: true }).waitFor({
        timeout: 30_000,
      });
      const disabled = await page
        .getByRole("button", { name: "Save edited form" })
        .isDisabled();
      record(
        "Edit no-form handling",
        disabled ? "pass" : "fail",
        `no fake fields; save disabled=${disabled}`,
      );
      record(
        "Edit no-form console",
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record("Edit no-form E2E", "fail", error.message);
    } finally {
      await context.close();
    }
  }
  {
    const { context, page, errors } = await newPage(browser, "/tools/edit-pdf-form");
    try {
      await upload(page, fixture("p1_3-xfa.pdf"));
      await page.getByText("XFA form detected", { exact: true }).waitFor({ timeout: 30_000 });
      const disabled = await page
        .getByRole("button", { name: "Save edited form" })
        .isDisabled();
      record(
        "Edit XFA blocked",
        disabled ? "pass" : "fail",
        `XFA warning shown; save disabled=${disabled}`,
      );
      record(
        "Edit XFA console",
        consoleClean(errors) ? "pass" : "fail",
        errors.slice(0, 2).join(" | ") || "no errors",
      );
    } catch (error) {
      record("Edit XFA E2E", "fail", error.message);
    } finally {
      await context.close();
    }
  }
}

async function testEditMultiPage(browser) {
  const { context, page, errors } = await newPage(browser, "/tools/edit-pdf-form");
  try {
    await upload(page, fixture("p1_3-form-all.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    await page.getByLabel("Show fields for page").selectOption("2");
    const commentsVisible = await page
      .locator('[data-field-name="comments"]')
      .isVisible();
    const firstPageHidden =
      (await page.locator('[data-field-name="fullName"]').count()) === 0;
    record(
      "Edit multi-page field filter",
      commentsVisible && firstPageHidden ? "pass" : "fail",
      `comments visible=${commentsVisible}, fullName hidden=${firstPageHidden}`,
    );
    record(
      "Edit multi-page console",
      consoleClean(errors) ? "pass" : "fail",
      errors.slice(0, 2).join(" | ") || "no errors",
    );
  } catch (error) {
    record("Edit multi-page E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function testEditMobile(browser) {
  const { context, page, errors } = await newPage(
    browser,
    "/tools/edit-pdf-form",
    { width: 390, height: 844 },
  );
  try {
    await upload(page, fixture("p1_3-unsupported.pdf"));
    await page.getByText("Form fields", { exact: true }).waitFor({ timeout: 30_000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    await page.screenshot({
      path: path.join(SCREENSHOTS, "p1_3-edit-mobile.png"),
      fullPage: true,
    });
    record(
      "Edit mobile layout",
      overflow <= 1 && consoleClean(errors) ? "pass" : "fail",
      `overflow=${overflow}px; ${errors.length} console errors`,
    );
  } catch (error) {
    record("Edit mobile E2E", "fail", error.message);
  } finally {
    await context.close();
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(path.dirname(REPORT), { recursive: true });
  mkdirSync(SCREENSHOTS, { recursive: true });
  const server = START_PREVIEW
    ? await preview({
        root: WEB_ROOT,
        configFile: path.join(WEB_ROOT, "vite.config.ts"),
        preview: { host: "127.0.0.1", port: 4173, strictPort: true },
      })
    : null;
  let browser;
  try {
    for (const options of [{ channel: "msedge", headless: true }, { headless: true }]) {
      try {
        browser = await chromium.launch(options);
        break;
      } catch (error) {
        console.log(`browser launch failed (${options.channel ?? "bundled"}): ${error.message}`);
      }
    }
    if (!browser) throw new Error("No usable Chromium browser.");
    await testRoutes(browser);
    await testFillAllFields(browser);
    await testFillValidationAndPages(browser);
    await testFillNoFormAndXfa(browser);
    await testFillUnsupportedPreserved(browser);
    await testFillEncryptedMalformed(browser);
    await testFillMobile(browser);
    await testCreateBlankAllFields(browser);
    await testCreateExistingPdf(browser);
    await testCreateValidation(browser);
    await testCreateXfa(browser);
    await testCreateMobile(browser);
    await testEditAll(browser);
    await testEditValidation(browser);
    await testEditUnsupportedPreserved(browser);
    await testEditNoFormAndXfa(browser);
    await testEditMultiPage(browser);
    await testEditMobile(browser);
  } finally {
    await browser?.close();
    await server?.close();
  }

  record(
    "Network privacy",
    externalOrigins.size === 0 ? "pass" : "fail",
    externalOrigins.size === 0
      ? "no external origins across all form workflows"
      : [...externalOrigins].join(", "),
  );
  record(
    "Console error sweep",
    consoleClean(consoleErrors) ? "pass" : "fail",
    consoleClean(consoleErrors)
      ? "no application console errors"
      : consoleErrors.slice(0, 3).join(" | "),
  );

  const failed = results.filter((item) => item.status !== "pass");
  const report = {
    date: new Date().toISOString(),
    base: BASE,
    total: results.length,
    passed: results.filter((item) => item.status === "pass").length,
    failed: failed.length,
    results,
  };
  writeFileSync(REPORT, JSON.stringify(report, null, 2));
  console.log(`\n${report.passed}/${report.total} checks passed; ${report.failed} failed.`);
  if (failed.length > 0) process.exitCode = 1;
}

await main();
