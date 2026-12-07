"use strict";

// Aufruf: node tests/browser/task-guidance.browser.cjs http://127.0.0.1:4279/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { chromium } = require(process.env.EXCEL_LAB_PLAYWRIGHT
  || "C:/Users/PC/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { loadContent } = require("../helpers.cjs");
const { lessons } = loadContent();
const index = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../../lesson-steps.js"), "utf8"), index);
const flows = index.window.EXCEL_LAB_LESSON_STEPS;
const base = process.argv[2] || "http://127.0.0.1:4279/";
const KEY = "excelLab.state.v1";
const taskKeys = {
  "l1-1": "flow-task-aufgabe1-heading", "l1-2": "flow-task-aufgabe-heading", "l1-3": "flow-task-aufgabe-heading",
  "l1-4": "flow-task-aufgabe-heading", "l1-5": "flow-task-aufgabe-heading", "l1-6": "flow-task-aufgabe-heading",
  "l2-1": "flow-task-l21-task-heading", "l2-2": "flow-task-l22-section-5", "l2-3": "flow-task-l23-task-heading",
  "l2-4": "flow-task-l24-task-heading", "l2-5": "flow-task-l25-task-heading",
  "l3-1": "flow-task-l31-task-heading", "l3-2": "flow-task-l32-task-heading", "l3-3": "flow-task-05",
  "l3-4": "section-04", "l3-5": "section-05", "l3-6": "section-05", "l3-7": "section-04", "l3-8": "flow-task-l38-case-work",
  "l4-1": "section-04", "l4-2": "section-04", "l4-3": "section-04", "l4-4": "section-04",
  "l4-5": "section-04", "l4-6": "section-04", "l4-7": "section-03", "l4-8": "section-04"
};
const legacyDone = { completed: true, teacherChecked: true, masteryPassed: true, checks: [true, true, true] };

function seedBefore(lesson, step) {
  const steps = flows[lesson.id].steps;
  const position = steps.findIndex(([key]) => key === step);
  assert.ok(position > 0, lesson.id);
  const progress = Object.fromEntries(lessons.slice(0, lessons.indexOf(lesson)).map(item => [item.id, legacyDone]));
  progress[lesson.id] = { reading: Object.fromEntries(steps.slice(0, position).map(([key]) => [key, true])) };
  return { id: "task-test", name: "auf.gab", className: "TEST", progress };
}

async function setProfile(page, profile) {
  await page.evaluate(({ key, profile }) => localStorage.setItem(key, JSON.stringify({
    version: 1, theme: "dark", profiles: [profile], currentProfileId: profile.id
  })), { key: KEY, profile });
}

const stepInput = (page, step) => page.locator(`[data-reading-block="${step}"]`);
const stepPanel = (page, step) => stepInput(page, step).locator("xpath=ancestor::details[1]");

async function resumeFromHome(page, lesson, step) {
  await page.goto(base + "index.html");
  assert.equal(await page.locator("#home-next-action").textContent(), flows[lesson.id].steps.find(([key]) => key === step)[1]);
  await page.getByRole("button", { name: `${lesson.code} fortsetzen` }).click();
  await page.waitForURL(base + lesson.page + "#fortsetzen");
  await stepInput(page, step).waitFor({ state: "visible" });
}

async function verifyCheckpoint(page, lesson, step) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    stepPanel(page, step).getByRole("button", { name: "Zwischenstand sichern" }).click()
  ]);
  const payload = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  assert.match(download.suggestedFilename(), /\.json$/);
  const confirmations = Object.fromEntries(Object.entries(payload.profile.progress[lesson.id].reading).filter(([, done]) => done));
  assert.deepEqual(confirmations, seedBefore(lesson, step).progress[lesson.id].reading);
  await setProfile(page, { id: "other", name: "tes.alt", className: "TEST", progress: {} });
  await page.goto(base + "index.html");
  await page.setInputFiles("#import-file", {
    name: download.suggestedFilename(), mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload))
  });
  await page.locator("#toast-region").getByText(/Lernstand erfolgreich geladen.*auf\.gab/).waitFor();
  assert.equal(new URL(page.url()).pathname.split("/").pop(), lesson.page);
  await stepInput(page, step).waitFor({ state: "visible" });
  await resumeFromHome(page, lesson, step);
}

(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    assert.deepEqual(Object.keys(taskKeys), lessons.map(({ id }) => id));
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
      try {
        await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        const page = await context.newPage(), errors = [];
        page.on("pageerror", err => errors.push(err.message));
        await page.goto(base + "index.html");
        for (const lesson of lessons) {
          const task = taskKeys[lesson.id];
          await setProfile(page, seedBefore(lesson, task));
          await page.goto(base + lesson.page + "#fortsetzen");
          const panel = stepPanel(page, task);
          await stepInput(page, task).waitFor({ state: "visible" });
          assert.equal(await panel.getAttribute("open"), "", lesson.id);
          assert.equal(await stepInput(page, task).isEnabled(), true, lesson.id);
          assert.match(await page.locator(".lesson-files code").textContent(), /\.xlsx$/);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, lesson.id);

          if (lesson.id === "l1-2") {
            assert.deepEqual((await panel.locator("#l12-input-data tbody tr:first-child").innerText()).split(/\s+/),
              ["4","Hefte","2,50","30","75","=B4*C4"]);
            assert.deepEqual(await panel.locator("#l12-input-data tbody tr:not(:first-child) td:last-child").allTextContents(), ["","","",""]);
            assert.equal(await panel.locator("#l12-input-data").evaluate(table => table.parentElement.scrollWidth <= table.parentElement.clientWidth + 1), true);
            await panel.getByText("Wo kommen Summe und Budget hin?").click();
            assert.match(await panel.locator("#l12-summary-layout").innerText(), /D9, D13, D16 und D19/);
            const [lookup] = await Promise.all([page.waitForEvent("popup"), panel.getByRole("link", { name: "SUMME nachschlagen (neuer Tab)" }).click()]);
            await lookup.getByRole("heading", { name: "SUMME", exact: true }).waitFor();
            await lookup.close();
            assert.equal(await panel.getAttribute("open"), "");
          }
          if (lesson.id === "l1-3") {
            await panel.getByText("Keine Datei aus L1.1? Getränkeliste hier nachbauen").click();
            const backup = panel.locator("#l13-starting-table");
            assert.deepEqual(await backup.locator("tbody tr").count(), 6);
            assert.match(await backup.innerText(), /=B2\*C2[\s\S]*=SUMME\(D2:D6\)/);
            assert.match(await panel.locator("#l13-flaschen-example").innerText(), /30 Flaschen[\s\S]*43,40 €/);
          }
          if (lesson.id === "l2-1") {
            await panel.getByText("Vorhersage prüfen", { exact: true }).click();
            assert.match(await panel.locator(".lesson-task-help").first().innerText(), /=D6\*E6[\s\S]*=D7\*E7/);
          }
          if (lesson.id === "l3-5") assert.match(await panel.locator(".lesson-task-help").first().innerText(), /7 liefert die genaue Suche 10,00 €.*6 liefert sie zuerst #NV/);
          if (lesson.id === "l4-7") assert.match(await panel.locator(".lesson-task-help").first().innerText(), /vier Zeitpunkte.*fünf Filialen.*„Gesamt“/);

          const pauses = { "l1-6": "flow-task-l16-section-5", "l2-3": "flow-task-l23-section-6" };
          if (pauses[lesson.id]) {
            await setProfile(page, seedBefore(lesson, pauses[lesson.id]));
            await resumeFromHome(page, lesson, pauses[lesson.id]);
            await verifyCheckpoint(page, lesson, pauses[lesson.id]);
          }
          if (lesson.id === "l3-8") {
            await setProfile(page, seedBefore(lesson, "section-03"));
            await resumeFromHome(page, lesson, "section-03");
            assert.equal(await stepInput(page, task).isDisabled(), true);
            await stepInput(page, "section-03").check();
            await stepInput(page, task).waitFor({ state: "visible" });
            assert.equal(await stepInput(page, "section-10").isDisabled(), true);
            await verifyCheckpoint(page, lesson, task);
            assert.equal(await panel.locator(':scope > .lesson-disclosure-body > details[id^="l38-case-"]').count(), 6);
            await panel.getByText("Mitarbeiterprovision mit zwei Stufen", { exact: true }).click();
            await panel.getByText("Vereinsbeitrag und Geburtsdatum", { exact: true }).click();
            await stepInput(page, task).check();
            await resumeFromHome(page, lesson, "section-10");
            assert.match(await page.locator("#lesson-next-action").innerText(), /Beide Fälle und ihre Tests vorlegen/);

            const oldProfile = seedBefore(lesson, "section-03");
            oldProfile.progress[lesson.id] = legacyDone;
            await setProfile(page, oldProfile);
            await page.reload();
            assert.equal(await stepInput(page, task).isChecked(), true);
            assert.equal(await page.locator("#lesson-page-status").textContent(), "Abgeschlossen");
            assert.equal(await page.locator("#lesson-points-status").textContent(), "100 von 100 XP");
          }
        }
        assert.deepEqual(errors, []);
        console.log(`Alle 27 Aufgabenstarts bei ${width} px geprüft, einschließlich Formellinks und Wiedereinstieg in langen Einheiten.`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
