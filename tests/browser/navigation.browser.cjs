"use strict";

// Pfadleiste auf jeder Lernseite vor/nach Scrollen, mit/ohne Freischaltung.
// Nur isolierte, synthetische Browserprofile; keine Schülerdaten.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.EXCEL_LAB_PLAYWRIGHT || "C:/Users/PC/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { loadContent } = require("../helpers.cjs");
const { lessons } = loadContent();
const base = process.argv[2] || "http://127.0.0.1:4279/";
const KEY = "excelLab.state.v1";

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const width of [1440, 390]) {
      for (const locked of [false, true]) {
        const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width, height: 900 } });
        const progress = locked ? {} : Object.fromEntries(lessons.map(lesson => [lesson.id, { completed: true }]));
        const notebooks = {
          "l1-1": { strokes: [{ color: "ink", points: [[10, 10]] }] },
          "l1-3": { background: "cream" },
          "l1-4": { text: "  " }
        };
        await context.addInitScript(([key, value]) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, value);
        }, [KEY, JSON.stringify({ version: 1, theme: "dark", currentProfileId: "nav-test", profiles: [{ id: "nav-test", name: "nav.tes", className: "TEST", progress, notebooks, nagoldEntries: [] }] })]);
        const page = await context.newPage(), errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        for (const lesson of locked ? lessons.filter(lesson => lesson.id === "l1-2") : lessons) {
          await page.goto(base + lesson.page);
          if (!locked && lesson.id === "l1-2") {
            // Simulate reviewing several sections so the 1200 px scroll stays inside the article.
            await page.locator(".lesson-article > details:not([data-flow-locked])").evaluateAll(sections => {
              sections.slice(0, 3).forEach(section => { section.open = true; });
            });
          }
          const nav = page.locator(".lesson-page-header > .lesson-breadcrumb");
          await nav.waitFor({ state: "visible" });
          assert.deepEqual(await nav.locator(":scope > a").allTextContents(), ["Übersicht", `L${lesson.stage}`, lesson.code]);
          assert.equal(await nav.locator(":scope > a").nth(0).getAttribute("href"), "index.html#uebersicht");
          assert.equal(await nav.locator(":scope > a").nth(1).getAttribute("href"), `index.html#lernpfad/${lesson.stage}`);
          assert.equal(await nav.locator('[aria-current="page"]').getAttribute("href"), lesson.page);
          const index = lessons.indexOf(lesson);
          const previous = nav.locator(".lesson-path-arrows a");
          const next = nav.locator("[data-path-next]");
          assert.equal(await previous.getAttribute("href"), lessons[index - 1]?.page || "index.html#lernpfad/1");
          assert.equal(await next.getAttribute("aria-disabled"), String(locked || !lessons[index + 1]));
          const heights = await nav.locator(":scope > a, .lesson-path-arrow").evaluateAll(controls =>
            controls.map(control => control.getBoundingClientRect().height));
          assert.ok(heights.every(height => Math.abs(height - heights[0]) < 0.1), `${lesson.code}: Pfeile und Pfadglieder gleich hoch`);
          const initial = await nav.boundingBox();
          await page.evaluate(() => window.scrollTo(0, 1200));
          const after = await nav.boundingBox();
          assert.ok(Math.abs(initial.y - after.y) <= 1, `${lesson.code} ${width}: Pfadleiste bleibt oben`);
          for (const anchor of await nav.locator(":scope > a").all()) {
            assert.equal(await anchor.evaluate(element => {
              const box = element.getBoundingClientRect();
              return box.top >= 0 && box.bottom < innerHeight && element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
            }), true, `${lesson.code} ${width}: Glieder sichtbar und anklickbar`);
          }
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${lesson.code}: kein seitliches Überlaufen`);
          const notebook = page.locator(`.lesson-reading-tools > [data-notebook="${lesson.id}"]:last-child`);
          assert.equal(await notebook.count(), 1, `${lesson.code}: Notizbuch rechts in der Werkzeugleiste`);
          assert.equal(await page.locator(".lesson-workspace-actions [data-notebook]").count(), 0);
          if (!locked && lesson.id === "l1-2") {
            // Vergrößerte Schrift und Textmarker dürfen die Pfadleiste nicht verdecken.
            await page.evaluate(() => { document.documentElement.style.fontSize = "20px"; });
            await page.waitForFunction(() => parseFloat(document.documentElement.style.getPropertyValue("--lesson-header-height")) >= document.querySelector(".lesson-page-header").getBoundingClientRect().height - 1);
            const headerBottom = await page.locator(".lesson-page-header").evaluate(element => element.getBoundingClientRect().bottom);
            const toolsTop = await page.locator(".lesson-reading-tools").evaluate(element => parseFloat(getComputedStyle(element).top));
            assert.ok(toolsTop >= headerBottom, "Textmarker bleibt unter der Kopfzeile");
            if (width === 1440) {
              const sidebarTop = await page.locator(".lesson-page-sidebar").evaluate(element => element.getBoundingClientRect().top);
              assert.ok(sidebarTop >= headerBottom, "Abschlussleiste bleibt unter der Kopfzeile");
            }
            assert.equal(await notebook.evaluate(element => {
              const box = element.getBoundingClientRect();
              return box.top >= 0 && box.bottom < innerHeight
                && element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
            }), true, "Notizbuch beim Scrollen anklickbar");
            const position = await page.evaluate(() => window.scrollY);
            assert.ok(position > 500, "Ausgangsposition in der Lerneinheit");
            await notebook.click();
            const notes = page.locator(".notebook-dialog");
            const pages = notes.getByRole("combobox", { name: "Seite" });
            assert.equal(await pages.inputValue(), "l1-2");
            assert.deepEqual(await pages.locator("option").evaluateAll(options => options.map(option => option.value)),
              ["personal", "l1-1", "l1-2"], "Nur persönliche, befüllte und die gerade geöffnete Seite sind sichtbar");
            const headingBox = await notes.getByRole("heading", { name: "Notizbuch" }).boundingBox();
            const selectBox = await pages.boundingBox();
            if (width === 1440) {
              assert.ok(selectBox.x >= headingBox.x + headingBox.width && selectBox.y < headingBox.y + headingBox.height);
            } else {
              assert.ok(selectBox.y >= headingBox.y + headingBox.height);
            }
            assert.equal(await page.evaluate(() => window.scrollY), position, "Notizbuch öffnet an der Leseposition");
            const closeNotes = notes.getByRole("button", { name: "Notizbuch schließen", exact: true });
            const text = notes.getByRole("textbox", { name: "Notizen" });
            const textColor = notes.getByRole("group", { name: "Schriftfarbe" });
            const background = notes.getByRole("group", { name: "Hintergrund" });
            const initialStyle = await text.evaluate(element => [getComputedStyle(element).color, getComputedStyle(element).backgroundColor]);
            await textColor.getByRole("button", { name: "Blau", exact: true }).click();
            await background.getByRole("button", { name: "Creme", exact: true }).click();
            const customStyle = await text.evaluate(element => [getComputedStyle(element).color, getComputedStyle(element).backgroundColor]);
            assert.notEqual(customStyle[0], initialStyle[0]);
            assert.notEqual(customStyle[1], initialStyle[1]);
            assert.equal(await notes.getByRole("button", { name: "Speichern", exact: true }).count(), 0);
            await text.fill("Formeln mit Zelladressen");
            const pad = notes.locator("canvas");
            const undo = notes.getByRole("button", { name: "Strich rückgängig machen" });
            const redo = notes.getByRole("button", { name: "Strich wiederherstellen" });
            const sizes = notes.getByRole("group", { name: "Strichstärke" });
            assert.equal(await sizes.getByRole("button").count(), 3);
            assert.equal(await sizes.getByRole("button", { name: "Mittel" }).getAttribute("aria-pressed"), "true");
            await sizes.getByRole("button", { name: "Dick" }).click();
            assert.equal(await undo.isDisabled(), true);
            assert.equal(await redo.isDisabled(), true);
            await pad.scrollIntoViewIfNeeded();
            const canvas = await pad.boundingBox();
            await page.mouse.move(canvas.x + 20, canvas.y + 20);
            await page.mouse.down();
            await page.mouse.move(canvas.x + 70, canvas.y + 45);
            await page.mouse.up();
            const drawing = await pad.evaluate(canvas => canvas.toDataURL());
            await undo.click();
            assert.equal(await undo.isDisabled(), true);
            assert.notEqual(await pad.evaluate(canvas => canvas.toDataURL()), drawing);
            await redo.click();
            assert.equal(await pad.evaluate(canvas => canvas.toDataURL()), drawing);
            assert.equal(await redo.isDisabled(), true);
            await undo.click();
            await sizes.getByRole("button", { name: "Dünn" }).click();
            await pad.scrollIntoViewIfNeeded();
            const redraw = await pad.boundingBox();
            await page.mouse.click(redraw.x + 35, redraw.y + 35);
            assert.equal(await redo.isDisabled(), true, "neuer Strich nach Rückgängig verwirft die Wiederherstellung");
            const secondDrawing = await pad.evaluate(canvas => canvas.toDataURL());
            const eraser = notes.getByRole("button", { name: "Radierer", exact: true });
            await eraser.click();
            assert.equal(await eraser.getAttribute("aria-pressed"), "true");
            await pad.scrollIntoViewIfNeeded();
            const eraseAt = await pad.boundingBox();
            await page.mouse.click(eraseAt.x + 35, eraseAt.y + 35);
            const erasedDrawing = await pad.evaluate(canvas => canvas.toDataURL());
            assert.notEqual(erasedDrawing, secondDrawing);
            await undo.click();
            assert.equal(await pad.evaluate(canvas => canvas.toDataURL()), secondDrawing);
            await redo.click();
            assert.equal(await pad.evaluate(canvas => canvas.toDataURL()), erasedDrawing);
            await pages.selectOption("l1-1");
            assert.equal(await text.inputValue(), "");
            assert.equal(await textColor.getByRole("button", { name: "Standard", pressed: true }).count(), 1);
            assert.equal(await background.getByRole("button", { name: "Standard", pressed: true }).count(), 1);
            assert.equal(await undo.isDisabled(), false, "Eine Seite mit nur einer Skizze bleibt erreichbar");
            await text.fill("Notiz zur Getränkeliste");
            await pages.selectOption("l1-2");
            assert.equal(await text.inputValue(), "Formeln mit Zelladressen");
            assert.deepEqual(await text.evaluate(element => [getComputedStyle(element).color, getComputedStyle(element).backgroundColor]), customStyle);
            assert.equal(await textColor.getByRole("button", { name: "Blau", pressed: true }).count(), 1);
            assert.equal(await background.getByRole("button", { name: "Creme", pressed: true }).count(), 1);
            assert.equal(await pad.evaluate(canvas => canvas.toDataURL()), erasedDrawing);
            assert.match(await pages.locator('option[value="l1-1"]').textContent(), /^L1\.1/);
            await pages.selectOption("l1-1");
            await closeNotes.click();
            assert.equal(await notes.isHidden(), true);
            const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).profiles[0].notebooks["l1-2"], KEY);
            assert.equal(saved.text, "Formeln mit Zelladressen");
            assert.equal(saved.strokes.length, 2);
            assert.equal(saved.strokes[0].size, "fine");
            assert.equal(saved.strokes[1].color, "erase");
            assert.equal(saved.textColor, "blue");
            assert.equal(saved.background, "cream");
            assert.equal(await notebook.evaluate(element => document.activeElement === element), true, "Fokus geht zum ursprünglichen Symbol");
            assert.equal(await page.evaluate(() => window.scrollY), position, "Leseposition bleibt nach Schließen erhalten");
            await notebook.click();
            assert.equal(await pages.inputValue(), "l1-2");
            await text.fill("Neue Notiz");
            await page.evaluate(() => {
              const original = Storage.prototype.setItem;
              Storage.prototype.setItem = () => { throw new DOMException("blocked", "QuotaExceededError"); };
              window.restoreStorage = () => { Storage.prototype.setItem = original; };
            });
            await pages.selectOption("l1-1");
            assert.equal(await pages.inputValue(), "l1-2", "Seitenwechsel wartet auf erfolgreiches Speichern");
            await page.keyboard.press("Escape");
            assert.equal(await notes.isVisible(), true, "Skizze und Text bleiben bei Speicherfehler offen");
            assert.match(await notes.getByRole("status").innerText(), /Speichern fehlgeschlagen/);
            assert.equal(await text.inputValue(), "Neue Notiz");
            await page.evaluate(() => window.restoreStorage());
            await page.keyboard.press("Escape");
            assert.equal(await notes.isHidden(), true);
            assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).profiles[0].notebooks["l1-2"].text, KEY), "Neue Notiz");
            const personal = page.getByRole("button", { name: "Persönliches Notizbuch öffnen", exact: true });
            assert.equal(await personal.evaluate(element => element.previousElementSibling.id), "options-button");
            await personal.click();
            assert.equal(await pages.inputValue(), "personal");
            assert.equal(await text.inputValue(), "");
            await text.fill("Meine eigenen Notizen");
            await closeNotes.click();
            await page.goto(base + "index.html");
            await personal.click();
            assert.equal(await pages.inputValue(), "personal");
            assert.equal(await text.inputValue(), "Meine eigenen Notizen");
            await closeNotes.click();
            await page.goto(base + lesson.page);
            await page.evaluate(() => window.scrollTo(0, 1200));
            await nav.locator(".lesson-score-card").click();
            await page.locator(".lesson-progress-pop").waitFor({ state: "visible" });
            await page.keyboard.press("Escape");
            fs.mkdirSync(path.resolve(__dirname, "../../.tmp"), { recursive: true });
            await page.screenshot({ path: path.resolve(__dirname, `../../.tmp/navigation-scrolled-${width}.png`) });
            await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
            // Echter Klick statt nur Linkprüfung: Zurück zum Lernfortschritt.
            await nav.locator(":scope > a").nth(1).click();
            await page.waitForURL(`${base}index.html#lernpfad/${lesson.stage}`);
          }
        }
        await page.goto(base + (locked ? "l1-2.html" : "l1-1.html"));
        const next = page.locator("[data-path-next]");
        if (locked) {
          const hint = page.locator("#lesson-next-hint");
          await next.hover();
          assert.equal(await hint.isVisible(), true);
          assert.match(await hint.innerText(), /Schließe zuerst L1.2 ab/);
          await page.keyboard.press("Escape");
          assert.equal(await hint.isHidden(), true);
          const box = await next.boundingBox();
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          assert.equal(await hint.isVisible(), true);
          await page.keyboard.press("Escape");
          await next.press("Enter");
          assert.equal(await hint.isVisible(), true);
          assert.ok(page.url().endsWith("/l1-2.html"));
          await page.keyboard.press("Escape");
          assert.equal(await hint.isHidden(), true);
        } else {
          await Promise.all([page.waitForURL(base + "l1-2.html"), next.click()]);
          await Promise.all([page.waitForURL(base + "l1-1.html"), page.locator(".lesson-path-arrows a").click()]);
          await Promise.all([page.waitForURL(base + "index.html#lernpfad/1"), page.locator(".lesson-path-arrows a").click()]);
        }
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}px: ${locked ? "gesperrte L1.2" : "alle 27 Lernseiten"}, Pfadleiste mitlaufend und bedienbar`);
        await context.close();
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
