(function () {
  "use strict";

  // Gemeinsamer Kern für Speichern und Laden (Startseite und Lernseiten) und
  // für die XP-Regel (auch Lernnachweis und Klassenübersicht).
  // Hier stehen Dateiformat, Bereinigung eines Profils, XP-Berechnung,
  // Dateiname, „Zuletzt gespeichert“ und das Übernehmen einer Datei. Die
  // Seiten (app.js, lesson-save.js) kümmern sich nur um Anzeige und Meldungen.
  const { lessons, stages } = window.EXCEL_LAB_CONTENT || {};
  if (!Array.isArray(lessons)) return;

  const FORMAT = 1;
  const SAVES_KEY = "excelLab.saves.v1";
  const DEVICE_KEY = "excelLab.device.v1";
  const MAX_SAVES = 5;
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const STATE_KEY = "excelLab.state.v1";
  const IMPORT_BACKUP_KEY = "excelLab.importBackup.v1";
  const nagold = () => window.EXCEL_LAB_NAGOLD || null;
  const NOTE_LIMIT = 500;
  const NOTEBOOK_LIMITS = Object.freeze({ text: 8000, strokes: 80, points: 180, width: 1000, height: 600 });
  const NOTEBOOK_COLORS = Object.freeze({
    ink: "#18382e", green: "#167244", blue: "#175dad", purple: "#723bb0", red: "#b83240", orange: "#9b500a"
  });
  const NOTEBOOK_SIZES = Object.freeze({ fine: 2, normal: 4, bold: 8 });
  const NOTEBOOK_TEXT_STYLES = Object.freeze({
    textColor: Object.freeze({ standard: "Standard", green: "Grün", blue: "Blau", purple: "Violett", red: "Rot" }),
    background: Object.freeze({ standard: "Standard", white: "Weiß", cream: "Creme", mint: "Mint", graphite: "Graphit" })
  });
  const notebookKeys = new Set(["personal", ...lessons.map(lesson => lesson.id), ...(stages || []).map(stage => `l${stage.id}`)]);

  function normalizeNotebook(entry) {
    const text = typeof entry?.text === "string" ? entry.text.slice(0, NOTEBOOK_LIMITS.text) : "";
    const strokes = (Array.isArray(entry?.strokes) ? entry.strokes.slice(0, NOTEBOOK_LIMITS.strokes) : [])
      .flatMap(stroke => {
        const color = stroke?.color;
        if (typeof color !== "string" || (color !== "erase" && !Object.hasOwn(NOTEBOOK_COLORS, color))
          || !Array.isArray(stroke.points)) return [];
        const points = stroke.points.slice(0, NOTEBOOK_LIMITS.points).filter(point =>
          Array.isArray(point) && point.length === 2 && point.every(Number.isInteger)
          && point[0] >= 0 && point[0] <= NOTEBOOK_LIMITS.width && point[1] >= 0 && point[1] <= NOTEBOOK_LIMITS.height);
        const size = stroke.size;
        const customSize = color !== "erase" && typeof size === "string" && size !== "normal" && Object.hasOwn(NOTEBOOK_SIZES, size);
        return points.length ? [{ color, points, ...(customSize ? { size } : {}) }] : [];
      });
    const { textColor, background } = entry || {};
    return {
      text, strokes,
      ...(typeof textColor === "string" && textColor !== "standard" && Object.hasOwn(NOTEBOOK_TEXT_STYLES.textColor, textColor) ? { textColor } : {}),
      ...(typeof background === "string" && background !== "standard" && Object.hasOwn(NOTEBOOK_TEXT_STYLES.background, background) ? { background } : {})
    };
  }

  function normalizeNotebooks(notebooks) {
    return Object.fromEntries([...notebookKeys].flatMap(key => {
      const entry = normalizeNotebook(notebooks?.[key]);
      return entry.text || entry.strokes.length || entry.textColor || entry.background ? [[key, entry]] : [];
    }));
  }

  function normalizeChapterNotes(notes) {
    return Object.fromEntries((stages || []).flatMap(({ id }) => {
      const entry = notes?.[id];
      if (!Array.isArray(entry)) return [];
      const lines = [0, 1, 2].map(index => typeof entry[index] === "string"
        ? entry[index].slice(0, NOTE_LIMIT) : "");
      return lines.some(line => line.trim()) ? [[id, lines]] : [];
    }));
  }

  function createId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `profile-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  // Anonyme Kennung dieser Browser-Installation, keine Hardwarekennung.
  function deviceId() {
    try {
      const saved = JSON.parse(localStorage.getItem(DEVICE_KEY) || "null");
      if (saved?.id && typeof saved.id === "string") return saved.id.slice(0, 24);
    } catch {
      // Eine beschädigte Kennung wird durch eine neue lokale Kennung ersetzt.
    }
    const id = `XL-${createId().replace(/[^a-z0-9]/gi, "").slice(0, 10).toLocaleUpperCase("de")}`;
    try { localStorage.setItem(DEVICE_KEY, JSON.stringify({ id })); }
    catch { /* Die App bleibt auch ohne gespeicherte Kennung nutzbar. */ }
    return id;
  }

  function completedCount(profile) {
    return lessons.filter((lesson) => Boolean(profile?.progress?.[lesson.id]?.completed)).length;
  }

  // XP-Regel an einer Stelle für Profilknopf, Startseite, Lernnachweis und
  // Klassenübersicht: 100 XP je abgeschlossener Einheit, je gelöster
  // Bonusaufgabe die XP aus bonus-tasks.js. Je Einheit gibt es bis zu zwei
  // Bonusaufgaben (`bonus` und `bonus2` im Lernstand); sie zählen nur, wenn es
  // die Aufgabe gibt.
  const LESSON_XP = 100;

  function bonusSolved(lessonId, row) {
    const bonus = window.EXCEL_LAB_BONUS || {};
    return Number(Boolean(bonus.tasks?.[lessonId] && row?.bonus)) + Number(Boolean(bonus.extra?.[lessonId] && row?.bonus2));
  }

  function xpStats(profile) {
    const bonus = window.EXCEL_LAB_BONUS || {};
    const bonusXp = bonus.xp || 0;
    const completed = completedCount(profile);
    const bonusDone = lessons.reduce((sum, lesson) => sum + bonusSolved(lesson.id, profile?.progress?.[lesson.id]), 0);
    const bonusAvailable = lessons.reduce((sum, lesson) => sum + Number(Boolean(bonus.tasks?.[lesson.id])) + Number(Boolean(bonus.extra?.[lesson.id])), 0);
    return {
      completed,
      lessons: lessons.length,
      bonusSolved: bonusDone,
      bonusAvailable,
      bonusXp,
      lessonXp: LESSON_XP,
      xp: completed * LESSON_XP + bonusDone * bonusXp,
      maximum: lessons.length * LESSON_XP + bonusAvailable * bonusXp
    };
  }

  const xp = (profile) => xpStats(profile).xp;

  // Textmarker (0.31.0, wie in WorkbenchLab): je Einheit höchstens 400 Stellen
  // mit Absatz-Kennung, Zeichenbereich, markiertem Text und Farbe.
  const MARK_COLORS = new Set(["yellow", "mint", "coral", "green"]);
  function normalizeHighlights(candidate) {
    const result = {};
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return result;
    for (const lesson of lessons) {
      const entries = candidate[lesson.id];
      if (!Array.isArray(entries)) continue;
      const clean = entries.slice(0, 400).filter((item) => item
        && typeof item.block === "string" && /^b-\d{1,4}$/.test(item.block)
        && Number.isInteger(item.start) && Number.isInteger(item.end)
        && item.start >= 0 && item.end > item.start && item.end <= 20000
        && typeof item.quote === "string" && item.quote.length === item.end - item.start
        && MARK_COLORS.has(item.color)).map(({ block, start, end, quote, color }) => ({ block, start, end, quote, color }));
      if (clean.length) result[lesson.id] = clean;
    }
    return result;
  }

  function normalizeProfile(profile, previous) {
    assertNagoldEntries(profile);
    const chapterNotes = normalizeChapterNotes(profile?.chapterNotes);
    const notebooks = normalizeNotebooks(profile?.notebooks);
    const safeProgress = {};
    if (profile && profile.progress && typeof profile.progress === "object") {
      lessons.forEach((lesson) => {
        const candidate = profile.progress[lesson.id];
        if (!candidate || typeof candidate !== "object") return;
        safeProgress[lesson.id] = {
          completed: Boolean(candidate.completed),
          teacherChecked: Boolean(candidate.teacherChecked),
          // Abschlüsse aus der Zeit vor den Verständnis-Checks gelten als bestanden.
          masteryPassed: Boolean(candidate.masteryPassed || candidate.completed),
          bonus: Boolean(candidate.bonus),
          bonus2: Boolean(candidate.bonus2),
          ...(candidate.summaryDownloaded === true ? { summaryDownloaded: true } : {}),
          ...(candidate.summaryDownloaded === true && candidate.summaryRead === true ? { summaryRead: true } : {}),
          // Additive format-1 field: old completed lessons remain valid; do
          // not create an empty map for legacy files (absence is meaningful).
          ...(candidate.reading && typeof candidate.reading === "object" && !Array.isArray(candidate.reading)
            ? { reading: Object.fromEntries(Object.entries(candidate.reading)
              .filter(([key, value]) => /^[a-zA-Z0-9_-]{1,80}$/.test(key) && typeof value === "boolean")
              .slice(0, 64)) } : {}),
          checks: Array.isArray(candidate.checks)
            ? lesson.checks.map((_, index) => Boolean(candidate.checks[index]))
            : lesson.checks.map(() => false)
        };
      });
    }
    const rules = nagold();
    return {
      id: typeof profile?.id === "string" ? profile.id.slice(0, 80) : createId(),
      name: typeof profile?.name === "string" ? profile.name.trim().toLocaleLowerCase("de").slice(0, 40) || "lernprofil" : "lernprofil",
      className: typeof profile?.className === "string" ? profile.className.trim().toLocaleUpperCase("de").slice(0, 32) : "",
      createdAt: typeof profile?.createdAt === "string" ? profile.createdAt : previous?.createdAt || new Date().toISOString(),
      updatedAt: typeof profile?.updatedAt === "string" ? profile.updatedAt : previous?.updatedAt || new Date().toISOString(),
      progress: safeProgress,
      ...(Object.keys(chapterNotes).length ? { chapterNotes } : {}),
      ...(Object.keys(notebooks).length ? { notebooks } : {}),
      // EP-Tabelle: alte Lernstände erhalten je abgeschlossener Einheit eine Zeile.
      // Ohne nagold.js bleiben die vorhandenen Zeilen unverändert erhalten.
      nagoldEntries: rules ? rules.entriesFor(profile) : Array.isArray(profile?.nagoldEntries) ? profile.nagoldEntries : [],
      highlights: normalizeHighlights(profile?.highlights)
    };
  }

  function normalizeReadingPosition(position) {
    const lesson = lessons.find(item => item.id === position?.lessonId);
    if (!lesson || !Number.isFinite(position.scrollY) || position.scrollY < 0 || position.scrollY > 1e7) return null;
    const mark = position.anchor;
    const anchor = typeof mark?.block === "string" && /^b-\d{1,5}$/.test(mark.block)
      && typeof mark.text === "string" && mark.text.length > 0 && mark.text.length <= 80
      && Number.isFinite(mark.offset) && Math.abs(mark.offset) <= 1e6
      ? { block: mark.block, text: mark.text, offset: mark.offset } : null;
    const openSections = Array.isArray(position.openSections)
      ? position.openSections.slice(0, 100).filter(key => typeof key === "string" && key.length <= 160)
      : null;
    return { lessonId: lesson.id, scrollY: position.scrollY,
      ...(openSections && { openSections }), ...(anchor && { anchor }) };
  }

  const READING_RETURN = "excelLab.readingReturn.v1";

  function resumeLoadedPosition(payload, profile) {
    const position = normalizeReadingPosition(payload.readingPosition);
    if (!position || !profile) return false;
    const index = lessons.findIndex(lesson => lesson.id === position.lessonId);
    // Eine Leseposition schaltet keine Lerneinheit frei.
    if (index > 0 && !profile.progress?.[lessons[index - 1].id]?.completed) return false;
    try { sessionStorage.setItem(READING_RETURN, JSON.stringify({ profileId: profile.id, position })); }
    catch { return false; }
    const destination = new URL(lessons[index].page, location.href);
    destination.searchParams.set("leseposition", "1");
    location.assign(destination);
    return true;
  }

  function takeReadingPosition(lessonId, profile) {
    const url = new URL(location.href);
    if (url.searchParams.get("leseposition") !== "1" || !profile) return null;
    let request;
    try {
      request = JSON.parse(sessionStorage.getItem(READING_RETURN) || "null");
      if (request?.profileId !== profile.id || request.position?.lessonId !== lessonId) return null;
      sessionStorage.removeItem(READING_RETURN);
    } catch { return null; }
    url.searchParams.delete("leseposition");
    try { history.replaceState(history.state, "", url); } catch { /* Die Position ist bereits übernommen. */ }
    return normalizeReadingPosition(request.position);
  }

  function buildPayload(profile, appVersion, readingPosition) {
    const rules = nagold();
    const position = normalizeReadingPosition(readingPosition);
    return {
      app: "Excel-Lab",
      version: FORMAT,
      appVersion,
      exportedAt: new Date().toISOString(),
      exportedBy: { accountName: profile.name, className: profile.className, points: xp(profile), nagold: rules ? rules.total(profile) : 0 },
      device: { id: deviceId(), type: "anonyme Browser-Installation", operatingSystem: /win/i.test(navigator.platform || "") ? "Windows" : "nicht erkannt" },
      profile,
      ...(position && { readingPosition: position })
    };
  }

  // Dateiname: Berliner Datum, Excel-Lab, Kürzel und Browser-Kennung.
  function fileName(payload) {
    const parts = new Intl.DateTimeFormat("en", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(payload.exportedAt));
    const part = (type) => parts.find((item) => item.type === type).value;
    const safe = (value) => String(value).replace(/[^a-z0-9äöüß._-]+/gi, "-").replace(/^-+|-+$/g, "") || "lernprofil";
    return `${part("year")}-${part("month")}-${part("day")}_Excel-Lab_${safe(payload.profile.name)}_${safe(payload.device.id)}.json`;
  }

  // Zuletzt gespeichert: Die letzten fünf Speicherstände bleiben zusätzlich im
  // Browser. Eine Webseite kann Dateien im Download-Ordner nicht selbst wieder
  // öffnen; die Liste ersetzt das erneute Heraussuchen am selben Gerät.
  function recentSaves() {
    try {
      const list = JSON.parse(localStorage.getItem(SAVES_KEY) || "[]");
      return Array.isArray(list)
        ? list.filter((item) => item && typeof item.savedAt === "string" && item.payload?.app === "Excel-Lab" && item.payload?.version === FORMAT && item.payload?.profile).slice(0, MAX_SAVES)
        : [];
    } catch { return []; }
  }

  function remember(payload, name) {
    try { localStorage.setItem(SAVES_KEY, JSON.stringify([{ savedAt: payload.exportedAt, fileName: name, payload }, ...recentSaves()].slice(0, MAX_SAVES))); }
    catch { /* Ohne freien Speicher bleibt es bei der Datei; der Download ist davon unabhängig. */ }
  }

  function previousDaySave(profile, now = new Date()) {
    if (!profile) return null;
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short" });
    const today = day.format(now);
    let latest = null;
    let latestTime = -Infinity;
    for (const item of recentSaves()) {
      const owner = item.payload.profile;
      const time = Date.parse(item.savedAt);
      if (owner.name !== profile.name || owner.className !== profile.className ||
          !Number.isFinite(time) || time <= latestTime || day.format(time) >= today) continue;
      latest = item;
      latestTime = time;
    }
    return latest;
  }

  function profileFieldValue(field, value) {
    const clean = value.trim();
    return field === "name" ? clean.toLocaleLowerCase("de") : clean.toLocaleUpperCase("de");
  }

  function profileFieldError(field, value) {
    if (field === "name") {
      return /^[a-zäöüß]{3}\.[a-zäöüß]{3}[0-9]{0,9}$/.test(value) ? "" :
        "Gib dein Kürzel wie abc.xyz oder abc.xyz1 ein.";
    }
    return /^[\p{L}\p{N}][\p{L}\p{N}_-]{2,31}$/u.test(value) ? "" :
      "Gib deine vollständige Klassenbezeichnung ohne Leerzeichen ein, z. B. 1BK1W1.";
  }

  function describeSave(item) {
    const by = item.payload.exportedBy || {};
    const date = new Date(item.savedAt);
    const when = Number.isNaN(date.getTime()) ? "Zeit unbekannt" : new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(date);
    return `${when} · ${String(by.accountName || item.payload.profile.name || "").slice(0, 40)} · ${Number(by.points) || 0} XP · ${Number(by.nagold) || 0} EP`;
  }

  function describeLoadedProfile(profile) {
    return `Lernstand erfolgreich geladen. ${profile.name} · ${profile.className} · ${completedCount(profile)} von ${lessons.length} Einheiten abgeschlossen · ${xp(profile)} XP · ${nagold()?.total(profile) || 0} EP.`;
  }

  function nextLessonAction(progress, steps, checkCount) {
    if (!steps) return { kind: "step", label: "Aktuellen Pflichtabschnitt öffnen" };
    const step = steps.find(([key]) => progress?.reading?.[key] !== true);
    if (step) return { kind: "step", key: step[0], label: step[1] };
    if (!progress?.masteryPassed) return { kind: "mastery", label: "Verständnis-Check beantworten" };
    if (Array.from({ length: checkCount }, (_, index) => progress.checks?.[index]).some(checked => !checked)) {
      return { kind: "checks", label: "Eigene Arbeit prüfen" };
    }
    if (!progress.teacherChecked) return { kind: "teacher", label: "Auf Rückmeldung der Lehrkraft warten" };
    if (!progress.summaryDownloaded) return { kind: "download", label: "Merkblatt herunterladen" };
    if (!progress.summaryRead) return { kind: "summary", label: "Merkblatt lesen und bestätigen" };
    return { kind: "complete", label: "Lerneinheit abschließen" };
  }

  // Erzeugt die Speicherdatei, bietet sie zum Download an und merkt sie sich.
  function download(profile, appVersion, readingPosition) {
    const payload = buildPayload(profile, appVersion, readingPosition);
    prepareImport(payload);
    const name = fileName(payload);
    downloadPayload(payload, name);
    remember(payload, name);
    return name;
  }

  function downloadPayload(payload, name) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    if (blob.size > MAX_FILE_BYTES) throw new Error("Die Speicherdatei überschreitet 10 MB. Bitte wende dich an die Lehrkraft; dein Stand bleibt erhalten.");
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readFile(file) {
    if (file.size > MAX_FILE_BYTES) throw new Error("Datei ist zu groß (höchstens 10 MB).");
    const text = await file.text();
    if (text.length > MAX_FILE_BYTES) throw new Error("Datei ist zu groß (höchstens 10 MB).");
    try { return JSON.parse(text); }
    catch { throw new Error("Die Datei ist kein lesbares JSON. Bitte bewahre das Original auf und wähle eine andere Speicherdatei."); }
  }

  // Format 1 bleibt lesbar, unabhängig von der App-Version. Unbekannte Formate
  // niemals als leeren Stand behandeln; Migrationen brauchen eigene Tests.
  function prepareImport(payload) {
    if (payload?.app !== "Excel-Lab" || payload?.version !== FORMAT || !payload?.profile || typeof payload.profile !== "object" || Array.isArray(payload.profile)) {
      throw new Error("Keine gültige Excel-Lab-Exportdatei oder noch nicht unterstütztes Dateiformat. Bitte das Original behalten und die Lehrkraft ansprechen.");
    }
    if (typeof payload.profile.name !== "string" || !payload.profile.name.trim()
      || (payload.profile.progress !== undefined && (!payload.profile.progress || typeof payload.profile.progress !== "object" || Array.isArray(payload.profile.progress)))) {
      throw new Error("Das Profil in der Speicherdatei ist unvollständig oder nicht lesbar. Keine Daten übernommen. Bitte das Original aufbewahren.");
    }
    const rules = nagold();
    if (!rules) throw new Error("EP konnte nicht geladen werden. Bitte die Seite neu laden; es wurden keine Daten übernommen.");
    const profile = normalizeProfile(payload.profile);
    if (Object.hasOwn(payload.exportedBy || {}, "nagold")
      && (typeof payload.exportedBy.nagold !== "number" || payload.exportedBy.nagold !== rules.total(profile))) {
      throw new Error("Die EP-Summe passt nicht zur Tabelle in der Datei. Keine Daten übernommen. Bitte das Original durch die Lehrkraft prüfen lassen.");
    }
    return profile;
  }

  function assertNagoldEntries(profile) {
    const rules = nagold();
    if (profile && Object.hasOwn(profile, "nagoldEntries") && rules) {
      if (!Array.isArray(profile.nagoldEntries) || profile.nagoldEntries.length > rules.maxEntries) {
        throw new Error("Die EP-Tabelle ist nicht vollständig lesbar oder zu groß. Keine Daten übernommen. Bitte das Original zur Prüfung aufbewahren.");
      }
      profile.nagoldEntries.forEach((entry, index) => {
        if (rules.normalizeEntries([entry]).length !== 1 || entry.purpose.trim().length > 160
          || (entry.lessonId !== undefined && !lessons.some(lesson => lesson.id === entry.lessonId))) {
          throw new Error(`EP-Zeile ${index + 1} kann nicht verlustfrei übernommen werden. Keine Daten übernommen. Bitte das Original zur Prüfung aufbewahren.`);
        }
      });
    }
  }

  // Eine Rücksicherung vor JEDEM Import und vollständigen Profil-Reset.
  // Scheitert ein Schreibvorgang (z.B.
  // Speicher voll), bleibt der bisherige Stand unverändert und kein Erfolg wird gemeldet.
  function persistImport(state, operation = "Laden") {
    const serialized = JSON.stringify(state);
    const previous = localStorage.getItem(STATE_KEY);
    try {
      if (previous !== null) localStorage.setItem(IMPORT_BACKUP_KEY, previous);
      localStorage.setItem(STATE_KEY, serialized);
    } catch {
      throw new Error(`${operation} konnte nicht sicher gespeichert werden (Browserspeicher möglicherweise voll). Dein bisheriger Stand bleibt erhalten. Bitte zuerst eine Speicherdatei sichern.`);
    }
  }

  function upgradePayload(payload, appVersion) {
    const profile = prepareImport(payload);
    const { readingPosition, ...rest } = payload;
    return { ...rest, ...buildPayload(profile, appVersion, readingPosition), upgradedFrom: {
      version: payload.version, appVersion: payload.appVersion || "unbekannt", exportedAt: payload.exportedAt || null
    } };
  }

  // Gleicher Upgrade-Weg auf Startseite und allen Lernseiten. Nur Dateikopie:
  // weder Browserprofil noch Originaldatei werden überschrieben.
  function bindUpgradeControl(container, appVersion) {
    const button = document.createElement("button");
    button.type = "button"; button.className = "button button-secondary save-maintenance-button";
    button.id = "upgrade-save-button"; button.textContent = "Speicherdatei aktualisieren";
    const input = document.createElement("input");
    input.type = "file"; input.accept = "application/json,.json"; input.hidden = true;
    input.id = "upgrade-save-file";
    const feedback = document.createElement("p");
    feedback.setAttribute("role", "status"); feedback.hidden = true;
    const backupButton = document.createElement("button");
    backupButton.type = "button"; backupButton.className = "button button-secondary save-maintenance-button";
    backupButton.id = "import-backup-button"; backupButton.textContent = "Vorherigen Stand sichern";
    const refreshBackup = () => {
      try { backupButton.hidden = !localStorage.getItem(IMPORT_BACKUP_KEY); }
      catch { backupButton.hidden = true; }
    };
    refreshBackup();
    window.addEventListener("excel-lab-progress-change", refreshBackup);
    window.addEventListener("storage", refreshBackup);
    backupButton.addEventListener("click", () => {
      feedback.hidden = false;
      try {
        const backup = JSON.parse(localStorage.getItem(IMPORT_BACKUP_KEY) || "null");
        const profile = backup?.profiles?.find(item => item.id === backup.currentProfileId);
        if (!profile) throw new Error("Kein vorheriges aktives Profil vorhanden. Bitte die Lehrkraft ansprechen.");
        const payload = buildPayload(profile, appVersion);
        prepareImport(payload);
        downloadPayload(payload, fileName(payload).replace(/\.json$/, "_vor-dem-laden.json"));
        feedback.textContent = "Vorheriger Stand zum Download bereitgestellt. Zum Wiederherstellen diese Datei über „Laden“ auswählen.";
      } catch (error) { feedback.textContent = error.message; }
    });
    button.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files?.[0]; if (!file) return;
      feedback.hidden = false;
      try {
        const updated = upgradePayload(await readFile(file), appVersion);
        downloadPayload(updated, fileName(updated).replace(/\.json$/, "_aktualisiert.json"));
        feedback.textContent = `Datei geprüft: ${nagold().total(updated.profile)} EP, ${updated.profile.nagoldEntries.length} Tabellenzeilen. Aktualisierte Kopie zum Download bereitgestellt. Zum Übernehmen anschließend „Laden“ wählen. Original und aktueller Lernstand sind unverändert.`;
      } catch (error) { feedback.textContent = error.message; }
      finally { input.value = ""; }
    });
    container.append(button, input, backupButton, feedback);
    compactSaveDialog(container, button, backupButton);
  }

  // Eine kompakte Darstellung für Startseite und Lernseiten. IDs und
  // Ereignisbindungen bleiben erhalten; nur die Bedienelemente werden angeordnet.
  function compactSaveDialog(container, upgradeButton, backupButton) {
    const icons = {
      save: "M5 4h11l4 4v12H4V4h1M8 4v5h7V4M8 20v-6h8v6",
      load: "M3 7h7l2 2h9v11H3V7ZM3 7V4h7l2 3M12 12v5m-3-3 3 3 3-3",
      update: "M5 3h10l4 4v5M5 3v18h6M14 3v5h5M14 17h7m-3-3 3 3-3 3",
      history: "M4 7v5h5M4 12a8 8 0 1 1 2 6M12 8v5l3 2",
      rescue: "M12 3 3 7v5c0 4 4 7 9 9 5-2 9-5 9-9V7l-9-4ZM12 8v7m-3-3 3 3 3-3"
    };
    function decorate(button, icon, iconOnly = false) {
      if (!button) return;
      const label = button.textContent.trim();
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", icons[icon]); svg.append(path);
      if (!iconOnly) { button.prepend(svg); return; }
      const name = document.createElement("span"); name.className = "sr-only"; name.textContent = label;
      button.replaceChildren(svg, name); button.setAttribute("aria-label", label); button.title = label;
      const wrapper = document.createElement("span"); wrapper.className = "tip-wrap save-tool";
      button.before(wrapper); wrapper.append(button);
      const tip = document.createElement("span");
      tip.className = "tip"; tip.id = `${button.id}-tip`; tip.setAttribute("role", "tooltip"); tip.textContent = label;
      button.setAttribute("aria-describedby", tip.id); wrapper.append(tip);
      return wrapper;
    }
    decorate(container.querySelector("#export-button"), "save");
    decorate(container.querySelector("#import-button"), "load");
    decorate(container.querySelector("#recent-load"), "load", true);
    const tools = document.createElement("div"); tools.className = "save-tools";
    tools.setAttribute("role", "group"); tools.setAttribute("aria-label", "Weitere Speicherfunktionen");
    const label = document.createElement("small"); label.textContent = "Datei-Werkzeuge"; tools.append(label);
    upgradeButton.before(tools);
    for (const [control, icon] of [[upgradeButton, "update"], [backupButton, "history"], [container.querySelector("#rescue-button"), "rescue"]]) {
      const wrapper = decorate(control, icon, true); if (wrapper) tools.append(wrapper);
    }
    const intro = container.querySelector(".save-dialog-intro");
    if (intro) intro.textContent = "Datei speichern und auf einem anderen PC laden.";
  }

  // Übernimmt eine Speicherdatei in `state` (wird verändert). Dieselbe Person
  // (Kürzel und Klasse) wird ersetzt statt als weiteres Profil angelegt;
  // weniger Abschlüsse nur nach Rückfrage über `confirm(text)`.
  // Ergebnis: "loaded" oder "cancelled"; ungültige Dateien werfen einen Fehler.
  function mergeImport(state, payload, confirm, { automatic = false } = {}) {
    const imported = prepareImport(payload);
    imported.updatedAt = new Date().toISOString();
    const existing = state.profiles.find((profile) => profile.name === imported.name && profile.className === imported.className);
    if (existing) {
      const rowKey = entry => JSON.stringify([entry.date, entry.time, entry.purpose, entry.points, entry.lessonId || ""]);
      const incoming = imported.nagoldEntries.map(rowKey);
      const missingRows = nagold().entriesFor(existing).some(entry => {
        const index = incoming.indexOf(rowKey(entry));
        if (index < 0) return true;
        incoming.splice(index, 1); return false;
      });
      const warnings = [];
      if (automatic && Object.entries(existing.progress || {}).some(([id, step]) => {
        if (!step || typeof step !== "object") return false;
        const restored = imported.progress[id];
        return (step.completed && !restored?.completed)
          || (step.teacherChecked && !restored?.teacherChecked)
          || (step.masteryPassed && !restored?.masteryPassed)
          || (step.summaryRead && !restored?.summaryRead)
          || (Array.isArray(step.checks) && step.checks.some((checked, index) => checked && !restored?.checks?.[index]))
          || Object.entries(step.reading || {}).some(([block, read]) => read && !restored?.reading?.[block]);
      })) warnings.push("Diese ältere Sicherung enthält weniger bestätigte Schritte als dein aktueller Browserstand.");
      if (Object.entries(existing.chapterNotes || {}).some(([id, entry]) =>
        JSON.stringify(entry) !== JSON.stringify(imported.chapterNotes?.[id]))) {
        warnings.push("Die Datei enthält andere oder weniger Einträge auf deinen Excel-Merkzetteln.");
      }
      if (Object.entries(normalizeNotebooks(existing.notebooks)).some(([id, entry]) =>
        JSON.stringify(entry) !== JSON.stringify(imported.notebooks?.[id]))) {
        warnings.push("Die Datei enthält andere oder weniger Notizen und Skizzen in deinen Notizbüchern.");
      }
      if (completedCount(imported) < completedCount(existing)) warnings.push(`Die Datei enthält weniger abgeschlossene Einheiten (${completedCount(imported)}) als dein Stand in diesem Browser (${completedCount(existing)}).`);
      if (missingRows || xp(imported) < xp(existing)) warnings.push(`EP: ${nagold().total(existing)} → ${nagold().total(imported)}. Vorhandene EP-Zeilen oder XP fehlen bzw. sind verändert.`);
      if (warnings.length && !confirm(`${warnings.join("\n")}\nTrotzdem laden? Der bisherige Browserstand wird zuvor lokal gesichert.`)) return "cancelled";
      imported.id = existing.id;
      imported.createdAt = existing.createdAt;
      state.profiles[state.profiles.indexOf(existing)] = imported;
    } else {
      imported.id = createId();
      state.profiles.push(imported);
    }
    state.currentProfileId = imported.id;
    return "loaded";
  }

  // AltGr belongs to text entry/developer mode, never to file actions.
  function isFileShortcut(event, code) {
    return Boolean(event?.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && !event.repeat && !event.isComposing && !event.defaultPrevented
      && !event.getModifierState?.("AltGraph") && event.code === code);
  }
  const isSaveShortcut = event => isFileShortcut(event, "KeyS");
  const isLoadShortcut = event => isFileShortcut(event, "KeyO");

  // One consistent pair of direct actions on homepage and every lesson.
  // Shift-click or Shift+Enter on Load opens the file management dialog.
  function bindFileActions({ save, load, openManager }) {
    const saveButton = document.querySelector("#save-button");
    if (!saveButton || saveButton.dataset.fileActionsBound) return;
    saveButton.dataset.fileActionsBound = "true";
    const loadButton = document.createElement("button");
    loadButton.id = "load-button";
    loadButton.type = "button";
    loadButton.className = "icon-button load-button";
    loadButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 7V4h7l2 3h9v13H3V7Z"/><path d="M3 7h7l2 2h9M12 12v5m-3-3 3 3 3-3"/></svg>';
    saveButton.after(loadButton);
    for (const [button, label, shortcut, action] of [
      [saveButton, "Speichern", "Alt+S", save], [loadButton, "Laden", "Alt+O", event => event.shiftKey ? openManager() : load()]
    ]) {
      const text = `${label} · ${shortcut}`;
      button.title = text;
      button.setAttribute("aria-label", text);
      button.setAttribute("aria-keyshortcuts", shortcut);
      button.removeAttribute("aria-haspopup");
      button.removeAttribute("aria-controls");
      const wrapper = document.createElement("span");
      wrapper.className = "tip-wrap file-action";
      button.before(wrapper); wrapper.append(button);
      const tip = document.createElement("span");
      tip.className = "tip";
      tip.id = `${button.id}-tip`;
      tip.setAttribute("role", "tooltip");
      tip.textContent = button === loadButton ? text + " · Umschalt+Klick oder Umschalt+Enter für Speicherdateien" : text;
      button.setAttribute("aria-describedby", tip.id);
      wrapper.append(tip);
      button.addEventListener("click", action);
    }
    const themeButton = saveButton.closest(".header-actions")?.querySelector("#theme-toggle, #lesson-theme-toggle");
    if (themeButton) loadButton.closest(".file-action").after(themeButton);
    document.addEventListener("click", event => {
      if (!event.target.closest("[data-open-save-tools]")) return;
      document.querySelector("#options-dialog")?.close();
      openManager();
    });
    document.addEventListener("keydown", event => {
      const action = isSaveShortcut(event) ? save : isLoadShortcut(event) ? load : null;
      if (!action) return;
      event.preventDefault();
      action();
    });
  }

  // Kurze Rückmeldung unten auf der Seite (Bereich #toast-region), falls vorhanden.
  function notify(text) {
    const region = document.querySelector("#toast-region");
    if (!region) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = text;
    region.append(toast);
    setTimeout(() => toast.remove(), 4000);
  }

  window.ExcelLabSave = Object.freeze({
    NOTE_LIMIT, normalizeChapterNotes,
    NOTEBOOK_LIMITS, NOTEBOOK_COLORS, NOTEBOOK_SIZES, NOTEBOOK_TEXT_STYLES, normalizeNotebook,
    FORMAT, SAVES_KEY, DEVICE_KEY, LESSON_XP, createId, deviceId, completedCount, bonusSolved, xpStats, xp, normalizeProfile,
    buildPayload, fileName, recentSaves, remember, previousDaySave, profileFieldValue, profileFieldError, describeSave, describeLoadedProfile, nextLessonAction, download, mergeImport, isSaveShortcut, isLoadShortcut, bindFileActions, notify, normalizeHighlights, MARK_COLORS,
    MAX_FILE_BYTES, IMPORT_BACKUP_KEY, readFile, prepareImport, persistImport, upgradePayload, bindUpgradeControl,
    resumeLoadedPosition, takeReadingPosition
  });
})();
