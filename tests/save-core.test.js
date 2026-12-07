"use strict";

// Prüft den gemeinsamen Kern für Speichern und Laden (save-core.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { read } = require("./helpers.cjs");

function load() {
  const store = new Map();
  const sandbox = {
    window: {},
    navigator: { platform: "Win32" },
    localStorage: { getItem: (key) => (store.has(key) ? store.get(key) : null), setItem: (key, value) => store.set(key, String(value)) }
  };
  vm.runInNewContext(read("content.js"), sandbox, { filename: "content.js" });
  vm.runInNewContext(read("bonus-tasks.js"), sandbox, { filename: "bonus-tasks.js" });
  vm.runInNewContext(read("nagold.js"), sandbox, { filename: "nagold.js" });
  vm.runInNewContext(read("save-core.js"), sandbox, { filename: "save-core.js" });
  return { core: sandbox.window.ExcelLabSave, store, lessons: sandbox.window.EXCEL_LAB_CONTENT.lessons };
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const done = { completed: true, teacherChecked: true, masteryPassed: true, checks: [true, true, true] };

test("Notizbücher behalten Text und Farbstriche pro Kapitel und Einheit in der Speicherdatei", () => {
  const { core } = load();
  const stroke = { color: "blue", points: [[0, 0], [75, 120], [1000, 600]], size: "bold" };
  const eraserStroke = { color: "erase", points: [[75, 120]] };
  const notebooks = {
    personal: { text: "Eigene Fragen", strokes: [] },
    l1: { text: "Mein Lernschritt", strokes: [] },
    "l1-1": { text: "Menge × Preis", strokes: [stroke, eraserStroke], textColor: "blue", background: "cream" },
    "l1-3": { text: "", strokes: [], background: "mint" }
  };
  const profile = core.normalizeProfile({ name: "tes.pro", className: "TEST", notebooks: {
    ...notebooks,
    unknown: { text: "Ungültiger Abschnitt" },
    "l1-2": { textColor: ["red"], background: "url(https://invalid.example/)", strokes: [{ color: "bad", points: [[0, 0]] }, { color: "red", points: [[-1, 4]] }] }
  } });
  const payload = plain(core.buildPayload(profile, "0.36.0"));
  assert.deepEqual(plain(core.prepareImport(payload).notebooks), notebooks);
  delete payload.profile.notebooks;
  const state = { profiles: [profile] };
  assert.equal(core.mergeImport(state, payload, message => {
    assert.match(message, /Notizen und Skizzen/);
    return false;
  }), "cancelled");
  assert.deepEqual(plain(state.profiles[0].notebooks), notebooks);
});

test("PDF- und Lesestatus bleiben beim Speichern und Laden am richtigen Ort", () => {
  const { core } = load();
  const profile = core.normalizeProfile({ name: "tes.pro", progress: {
    "l1-1": done,
    "l1-2": { summaryDownloaded: true, summaryRead: true },
    "l1-3": { summaryRead: true }
  } });
  const { progress } = core.prepareImport(plain(core.buildPayload(profile, "0.36.0")));
  assert.equal(progress["l1-1"].completed, true);
  assert.equal(progress["l1-1"].summaryRead, undefined);
  assert.equal(progress["l1-2"].summaryDownloaded, true);
  assert.equal(progress["l1-2"].summaryRead, true);
  assert.equal(progress["l1-3"].summaryRead, undefined);
});

test("Merkzettel bleiben in Speicherdateien erhalten und ältere Stände fragen vor dem Ersetzen nach", () => {
  const { core } = load();
  const chapterNotes = { 1: ["Mengen formatieren", '0 "Flaschen"', ""], 4: ["Diagramme auswählen", "", "Achsen beschriften"] };
  const profile = core.normalizeProfile({ id: "note-test", name: "tes.pro", className: "WGW EK1",
    chapterNotes: { ...chapterNotes, 9: ["Kein Kapitel"], 2: [" ", 42] } });
  assert.deepEqual(plain(profile.chapterNotes), chapterNotes);
  const payload = core.buildPayload(profile, "0.35.1");
  assert.deepEqual(plain(core.prepareImport(plain(payload)).chapterNotes), chapterNotes);

  const olderPayload = plain(payload);
  delete olderPayload.profile.chapterNotes;
  const state = { profiles: [profile] };
  assert.equal(core.mergeImport(state, olderPayload, message => {
    assert.match(message, /Excel-Merkzetteln/);
    return false;
  }), "cancelled");
  assert.deepEqual(plain(state.profiles[0].chapterNotes), chapterNotes);
});

test("Umbenennung in EP: alte Feldnamen und gespeicherte Anlässe verlustfrei beibehalten", () => {
  const { core } = load();
  const entries = [
    { date: "2026-10-19", time: "10:00", purpose: "NAGOLD aus alter Datei", points: 5 },
    { date: "2026-10-19", time: "10:05", purpose: "Korrektur", points: -2 }
  ];
  const old = { app: "Excel-Lab", version: 1, appVersion: "0.21.0",
    exportedBy: { nagold: 3 }, profile: { name: "tes.pro", className: "WGW EK1", nagoldEntries: entries } };
  const imported = plain(core.prepareImport(old));
  const saved = plain(core.buildPayload(imported, "0.32.0"));
  assert.equal(saved.version, 1);
  assert.equal(saved.exportedBy.nagold, 3);
  assert.deepEqual(saved.profile.nagoldEntries, entries);
  assert.equal(Object.hasOwn(saved.profile, "epEntries"), false);
  assert.equal(Object.hasOwn(saved.exportedBy, "ep"), false);
  const reimported = plain(core.prepareImport(saved));
  assert.deepEqual(reimported.nagoldEntries, entries);
  assert.match(core.describeSave({ payload: saved }), /3 EP$/);
});

test("Lesebestätigungen bleiben in Format 1 erhalten; alte Abschlüsse und EP unverändert", () => {
  const { core } = load();
  const profile = { id: "read", name: "tes.pro", className: "WGW EK1",
    progress: { "l1-1": { ...done, reading: { "ziel-heading": true, "grundlagen-heading": false, "invalid key": true, invalid: "true" } }, "l1-2": done },
    nagoldEntries: [{ date: "2026-10-19", time: "10:00", purpose: "Mitarbeit", points: 3 }] };
  const normalized = plain(core.normalizeProfile(profile));
  assert.deepEqual(normalized.progress["l1-1"].reading, { "ziel-heading": true, "grundlagen-heading": false });
  assert.equal(Object.hasOwn(normalized.progress["l1-2"], "reading"), false, "alte Abschlüsse nicht mit leerem reading-Feld entwerten");
  assert.equal(normalized.progress["l1-2"].completed, true);
  assert.deepEqual(normalized.nagoldEntries, profile.nagoldEntries);
  const payload = plain(core.buildPayload(normalized, "0.32.0"));
  assert.equal(payload.version, 1);
  const imported = plain(core.prepareImport(JSON.parse(JSON.stringify(payload))));
  assert.deepEqual(imported.progress["l1-1"].reading, normalized.progress["l1-1"].reading);
  assert.deepEqual(imported.nagoldEntries, profile.nagoldEntries);
});

test("Bereinigung: bekannte Einheiten, Kleinbuchstaben, Klasse groß, alte Abschlüsse gelten als bestanden", () => {
  const { core } = load();
  const profile = plain(core.normalizeProfile({
    id: "abc", name: "  ANN.BEI ", className: " wgw ek1 ",
    progress: { "l1-1": { completed: true, checks: [true, "x", 0, true] }, "l9-9": done, "l1-2": "kaputt" }
  }));
  assert.equal(profile.id, "abc");
  assert.equal(profile.name, "ann.bei");
  assert.equal(profile.className, "WGW EK1");
  assert.deepEqual(Object.keys(profile.progress), ["l1-1"], "unbekannte und kaputte Einträge entfallen");
  assert.equal(profile.progress["l1-1"].masteryPassed, true);
  assert.deepEqual(profile.progress["l1-1"].checks, [true, true, false], "so viele Haken wie die Einheit hat");
  assert.deepEqual(profile.nagoldEntries.map((entry) => entry.lessonId), ["l1-1"], "alter Stand: EP-Zeile je Abschluss");
});

test("XP: 100 je Abschluss, Bonus nur mit vorhandener Aufgabe", () => {
  const { core } = load();
  assert.equal(core.xp({ progress: { "l1-1": { ...done, bonus: true, bonus2: true }, "l1-2": { completed: false, bonus: true } } }), 100 + 50 + 50 + 50);
  assert.equal(core.xp(null), 0);
  assert.equal(core.completedCount({ progress: { "l1-1": done, "l1-2": done, unbekannt: done } }), 2);
});

test("XP-Regel an einer Stelle: Kennzahlen für Profil, Lernnachweis und Klassenübersicht", () => {
  const { core, lessons } = load();
  const stats = plain(core.xpStats({ progress: { "l1-1": { ...done, bonus: true, bonus2: true }, "l1-2": done } }));
  assert.equal(stats.completed, 2);
  assert.equal(stats.lessons, lessons.length);
  assert.equal(stats.bonusSolved, 2);
  assert.equal(stats.xp, 2 * 100 + 2 * stats.bonusXp);
  assert.equal(stats.maximum, lessons.length * 100 + stats.bonusAvailable * stats.bonusXp);
  assert.equal(core.bonusSolved("l1-1", { bonus: true, bonus2: true }), 2);
  assert.equal(core.bonusSolved("l1-1", undefined), 0);
  for (const file of ["app.js", "xp.js", "nachweis.js", "lehrkraft.js"]) {
    assert.doesNotMatch(read(file), /EXCEL_LAB_BONUS/, `${file}: eigene XP-Rechnung`);
  }
  for (const page of ["nachweis.html", "lehrkraft.html"]) {
    const html = read(page);
    assert.ok(html.indexOf("save-core.js") > 0 && html.indexOf("save-core.js") < html.indexOf(page.replace(".html", ".js?")), `${page}: save-core.js vor dem Seitenskript`);
  }
});

test("Speicherdatei: Format 1, Kennzahlen, Dateiname mit Datum, Kürzel und Browser-Kennung", () => {
  const { core, store } = load();
  const profile = core.normalizeProfile({ name: "ann.bei", className: "WGW EK1", progress: { "l1-1": done }, nagoldEntries: [{ date: "2026-10-16", time: "08:00", purpose: "Anwesenheit", points: 2 }] });
  const payload = plain(core.buildPayload(profile, "9.9.9"));
  assert.equal(payload.app, "Excel-Lab");
  assert.equal(payload.version, 1);
  assert.equal(payload.appVersion, "9.9.9");
  assert.deepEqual(payload.exportedBy, { accountName: "ann.bei", className: "WGW EK1", points: 100, nagold: 2 });
  assert.match(payload.device.id, /^XL-[A-Z0-9]{1,10}$/);
  assert.equal(JSON.parse(store.get(core.DEVICE_KEY)).id, payload.device.id, "Kennung bleibt gespeichert");
  assert.equal(core.buildPayload(profile, "9.9.9").device.id, payload.device.id, "dieselbe Kennung beim zweiten Mal");
  assert.match(core.fileName(payload), new RegExp(`^\\d{4}-\\d{2}-\\d{2}_Excel-Lab_ann\\.bei_${payload.device.id}\\.json$`));
});

test("Speicherdatei behält eine gültige Leseposition auch beim Aktualisieren", () => {
  const { core } = load();
  const profile = core.normalizeProfile({ name: "ann.bei", className: "WGW EK1", progress: { "l1-1": done } });
  const position = { lessonId: "l1-2", scrollY: 1234.5, openSections: ["aufgabe-heading"],
    anchor: { block: "b-24", text: "Material", offset: -18 } };
  const payload = core.buildPayload(profile, "0.38.2", position);
  assert.deepEqual(plain(payload.readingPosition), position);
  assert.deepEqual(plain(core.upgradePayload(payload, "9.9.9").readingPosition), position);
  const invalid = { ...payload, readingPosition: { lessonId: "https://example.test", scrollY: 200 } };
  assert.equal(core.upgradePayload(invalid, "9.9.9").readingPosition, undefined);
  assert.equal(core.buildPayload(profile, "9.9.9").readingPosition, undefined);
});

test("Zuletzt gespeichert: höchstens fünf, neueste zuerst, fremde Einträge entfallen", () => {
  const { core, store } = load();
  const profile = core.normalizeProfile({ name: "ann.bei", className: "WGW EK1", progress: {} });
  for (let index = 0; index < 7; index++) {
    const payload = core.buildPayload(profile, "1");
    payload.exportedAt = `2026-10-16T0${index}:00:00.000Z`;
    core.remember(payload, `datei-${index}.json`);
  }
  const list = plain(core.recentSaves());
  assert.equal(list.length, 5);
  assert.equal(list[0].fileName, "datei-6.json");
  assert.match(core.describeSave(list[0]), /ann\.bei · 0 XP · 0 EP$/);
  store.set(core.SAVES_KEY, JSON.stringify([{ savedAt: "x", payload: { app: "Anderes" } }, "kaputt"]));
  assert.deepEqual(plain(core.recentSaves()), []);
  store.set(core.SAVES_KEY, "{kaputt");
  assert.deepEqual(plain(core.recentSaves()), []);
});

test("Laden: dieselbe Person wird ersetzt, Rückfrage bei weniger Abschlüssen, andere Person neu", () => {
  const { core } = load();
  const state = { version: 1, currentProfileId: "a", profiles: [
    core.normalizeProfile({ id: "a", name: "ann.bei", className: "WGW EK1", createdAt: "2026-09-01T00:00:00.000Z", progress: { "l1-1": done, "l1-2": done } })] };
  const file = (progress, name = "ann.bei") => ({ app: "Excel-Lab", version: 1, profile: { id: "fremd", name, className: "WGW EK1", progress } });
  const questions = [];
  assert.equal(core.mergeImport(state, file({ "l1-1": done }), (question) => { questions.push(question); return false; }), "cancelled");
  assert.match(questions[0], /weniger abgeschlossene Einheiten \(1\) als dein Stand in diesem Browser \(2\)/);
  assert.equal(state.profiles[0].progress["l1-2"].completed, true, "Abbrechen ändert nichts");
  assert.equal(core.mergeImport(state, file({ "l1-1": done, "l1-2": done, "l1-3": done }), () => { throw new Error("keine Rückfrage erwartet"); }), "loaded");
  assert.equal(state.profiles.length, 1);
  assert.equal(state.profiles[0].id, "a", "Kennung bleibt");
  assert.equal(state.profiles[0].createdAt, "2026-09-01T00:00:00.000Z");
  assert.equal(core.completedCount(state.profiles[0]), 3);
  assert.equal(core.mergeImport(state, file({}, "ben.zwe"), () => true), "loaded");
  assert.equal(state.profiles.length, 2);
  assert.notEqual(state.profiles[1].id, "fremd", "neue Person erhält eine eigene Kennung");
  assert.equal(state.currentProfileId, state.profiles[1].id);
  for (const invalid of [null, {}, { app: "Excel-Lab", version: 2, profile: {} }, { app: "Excel-Lab", version: 1, profile: [] }, { app: "Anderes", version: 1, profile: {} }]) {
    assert.throws(() => core.mergeImport(state, invalid, () => true), /Keine gültige Excel-Lab-Exportdatei/);
  }
});

test("Startseite und Lernseiten laden save-core.js vor app.js und lesson-save.js", () => {
  const fs = require("node:fs");
  const { root } = require("./helpers.cjs");
  for (const file of fs.readdirSync(root).filter((name) => /^(index|l\d-\d)\.html$/.test(name))) {
    const html = read(file);
    const core = html.indexOf("save-core.js");
    assert.ok(core > 0, `${file}: save-core.js fehlt`);
    for (const user of ["app.js", "lesson-save.js"]) {
      const at = html.indexOf(`src="${user}`);
      if (at > 0) assert.ok(core < at, `${file}: save-core.js nach ${user}`);
    }
  }
});

test("Textmarker: Bereinigung der Markierungen im Profil", () => {
  const { core } = load();
  const good = { block: "b-3", start: 2, end: 7, quote: "Hallo", color: "mint" };
  const cleaned = plain(core.normalizeHighlights({
    "l1-1": [good, { ...good, color: "lila" }, { ...good, block: "x-1" }, { ...good, quote: "zu lang" }, { ...good, start: 7 }, "kaputt"],
    "l9-9": [good],
    "l1-2": []
  }));
  assert.deepEqual(cleaned, { "l1-1": [good] });
  assert.deepEqual(plain(core.normalizeHighlights(null)), {});
  assert.deepEqual(plain(core.normalizeProfile({ name: "ann.bei", progress: {}, highlights: { "l1-1": [good] } }).highlights), { "l1-1": [good] }, "bleibt im Profil und damit in der Speicherdatei");
});

test("Alle Lernseiten laden highlighter.js nach save-core.js", () => {
  const fs = require("node:fs");
  const { root } = require("./helpers.cjs");
  for (const file of fs.readdirSync(root).filter((name) => /^l\d-\d\.html$/.test(name))) {
    const html = read(file);
    assert.ok(html.indexOf("highlighter.js") > html.indexOf("save-core.js") && html.indexOf("save-core.js") > 0, file);
  }
});

test("Alte Format-1-Dateien: fehlende Zeit, deutsche Datumsangaben und ganzzahlige Punktetexte bleiben erhalten", () => {
  const { core } = load();
  const old = { app: "Excel-Lab", version: 1, appVersion: "0.1.0", profile: {
    name: "alt.pro", className: "WGW EK1", progress: { "l1-1": done },
    nagoldEntries: [
      { date: "2026-10-16", purpose: "Startkapital", points: 5 },
      { date: "19.10.2026", time: "8:5", purpose: "Anwesenheit", points: "2" },
      { purpose: "Abzug", points: "-3" }
    ], highlights: { "l1-1": [{ block: "b-1", start: 0, end: 3, quote: "Text".slice(0, 3), color: "mint" }] }
  } };
  const original = JSON.stringify(old);
  const updated = plain(core.upgradePayload(old, "0.31.0"));
  assert.equal(updated.version, 1);
  assert.equal(updated.exportedBy.nagold, 4);
  assert.equal(updated.profile.nagoldEntries.length, 3);
  assert.deepEqual(updated.profile.nagoldEntries[1], { date: "2026-10-19", time: "08:05", purpose: "Anwesenheit", points: 2 });
  assert.deepEqual(updated.profile.nagoldEntries[2], { date: "", time: "", purpose: "Abzug", points: -3 });
  assert.deepEqual(updated.profile.highlights, old.profile.highlights);
  assert.equal(JSON.stringify(old), original, "Upgrade verändert das Original nicht");
  assert.deepEqual(plain(core.prepareImport(updated)), updated.profile, "erneutes Laden ohne Verlust");
});

test("EP: beschädigte Zeilen, abgeschnittene Tabellen und widersprüchliche Summen blockieren vollständig", () => {
  const { core } = load();
  const row = { date: "2026-10-19", time: "08:00", purpose: "Mitarbeit", points: 3 };
  const file = entries => ({ app: "Excel-Lab", version: 1, profile: { name: "tes.pro", progress: {}, nagoldEntries: entries } });
  for (const invalid of [null, {}, [row, { ...row, points: 6 }], [row, { ...row, date: "31.02.2026" }],
    [row, { ...row, purpose: "x".repeat(161) }], [row, { ...row, lessonId: "l99-1" }], Array(1028).fill(row)]) {
    const state = { version: 1, profiles: [], currentProfileId: null };
    const before = JSON.stringify(state);
    assert.throws(() => core.mergeImport(state, file(invalid), () => true), /EP/);
    assert.equal(JSON.stringify(state), before);
  }
  assert.throws(() => core.prepareImport({ ...file([row]), exportedBy: { nagold: 12 } }), /Summe/);
  assert.throws(() => core.prepareImport({ app: "Excel-Lab", version: 99, profile: {} }), /nicht unterstütztes Dateiformat/);
  assert.throws(() => core.normalizeProfile(file([null]).profile), /EP/, "auch lokal nicht still ausfiltern");
});

test("Auch gleiche EP-Summe schützt vor Verlust einzelner Eintragungen, einschließlich Duplikaten", () => {
  const { core } = load();
  const row = { date: "2026-10-19", purpose: "Mitarbeit", points: 2 };
  const existing = core.normalizeProfile({ id: "p", name: "tes.pro", className: "WGW EK1", progress: {}, nagoldEntries: [row, row] });
  const state = { version: 1, currentProfileId: "p", profiles: [existing] };
  const before = JSON.stringify(state), questions = [];
  const incoming = { app: "Excel-Lab", version: 1, profile: { ...existing, nagoldEntries: [{ ...row, points: 4 }] } };
  assert.equal(core.mergeImport(state, incoming, question => { questions.push(question); return false; }), "cancelled");
  assert.match(questions[0], /EP: 4 → 4/);
  assert.equal(JSON.stringify(state), before);
});

test("Import-Rücksicherung: bei Schreibfehler bleibt der bisherige Stand erhalten", () => {
  const { core, store } = load();
  const key = "excelLab.state.v1", old = '{"version":1,"profiles":[]}';
  store.set(key, old);
  const next = { version: 1, profiles: [], currentProfileId: null };
  core.persistImport(next);
  assert.equal(store.get(core.IMPORT_BACKUP_KEY), old);
  assert.equal(store.get(key), JSON.stringify(next));
  const oldSet = store.set.bind(store);
  store.set = (name, value) => { if (name === key) throw new Error("QuotaExceededError"); return oldSet(name, value); };
  assert.throws(() => core.persistImport({ version: 1, profiles: [{ name: "neu" }] }), /nicht sicher gespeichert/);
  assert.equal(store.get(key), JSON.stringify(next));
  assert.equal(store.get(core.IMPORT_BACKUP_KEY), JSON.stringify(next));
  store.set = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => core.persistImport({ profiles: [] }), /nicht sicher gespeichert/);
  assert.equal(store.get(key), JSON.stringify(next));
});

test("Dateigrenze gilt gemeinsam: größere gültige JSON-Dateien bleiben ladbar", async () => {
  const { core } = load();
  const text = JSON.stringify({ note: "x".repeat(1000001) });
  assert.equal((await core.readFile({ size: text.length, text: async () => text })).note.length, 1000001);
  await assert.rejects(core.readFile({ size: core.MAX_FILE_BYTES + 1 }), /10 MB/);
  await assert.rejects(core.readFile({ size: 1, text: async () => "{" }), /kein lesbares JSON/);
});
