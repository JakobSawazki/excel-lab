(function () {
  "use strict";

  const content = window.EXCEL_LAB_CONTENT;
  if (!content || !window.ExcelLabSave) {
    // content.js wurde nicht geladen (Verbindung abgebrochen): Hinweis statt halb leerer Seite.
    const box = document.createElement("section");
    box.className = "page-shell page-shell-narrow";
    box.setAttribute("role", "alert");
    box.dataset.loadProblem = "";
    box.innerHTML = '<h2>Seite nicht vollständig geladen</h2>'
      + '<p>Ein Teil dieser Seite konnte nicht geladen werden, vermutlich wegen der Verbindung. '
      + 'Dein Lernstand ist davon nicht betroffen.</p>'
      + '<button class="button button-primary" type="button">Seite neu laden</button>';
    box.querySelector("button").addEventListener("click", () => window.location.reload());
    (document.querySelector("#main-content") || document.body).prepend(box);
    console.error("Excel-Lab: Inhaltsdaten fehlen (content.js nicht geladen).");
    return;
  }

  const { stages, lessons, formulas } = content;
  const formulaDetails = window.EXCEL_LAB_FORMULA_DETAILS || {};
  const formulasById = new Map(formulas.flatMap(formula => {
    const detail = formulaDetails[formula.name];
    return detail ? [[detail.id, { ...formula, detail }]] : [];
  }));
  const siteTitle = document.title;
  const nagold = window.EXCEL_LAB_NAGOLD || null;
  // Speichern, Laden und Profilbereinigung teilen Startseite und Lernseiten (save-core.js).
  const saveCore = window.ExcelLabSave;
  const glossary = Array.isArray(content.glossary) ? content.glossary : [];
  const GLOSSARY_FILTER = "Glossar";
  const STORAGE_KEY = "excelLab.state.v1";
  const RESCUE_KEY = "excelLab.state.rescue.v1";
  const VERSION = 1;
  const APP_VERSION = "0.39.0";
  const notePrompts = ["Das kann ich jetzt", "Diese Formel oder Methode merke ich mir", "Darauf achte ich"];
  const noteExamples = {
    1: ["Ich baue eine Tabelle mit einer Zeile pro Artikel und beschrifteten Spalten auf.",
      "=B2*C2 berechnet den Positionspreis. =SUMME(D2:D6) addiert die Positionspreise.",
      'Mit 0 "Flaschen" zeige ich die Einheit an. Der Zellwert bleibt eine Zahl.'],
    2: ["Ich kopiere Formeln und werte einen Zellbereich mit SUMME, MITTELWERT, MIN und MAX aus.",
      "In =B2*$F$1 passt sich B2 beim Kopieren an. $F$1 bleibt fest.",
      "Ich prüfe beim Kopieren die Bezüge in der ersten und in der letzten Formel."],
    3: ["Ich treffe mit WENN Entscheidungen und suche mit SVERWEIS Werte in einer Tabelle.",
      '=WENN(B2>=50;"Bestanden";"Noch üben") wählt einen Text passend zum Wert in B2.',
      "Mit FALSCH sucht SVERWEIS einen exakten Treffer. Fehlende Treffer prüfe ich gezielt."],
    4: ["Ich vergleiche Kategorien mit Säulen oder Balken und zeige einen zeitlichen Verlauf mit einer Linie.",
      "Ein Punktdiagramm zeigt den Zusammenhang zwischen zwei numerischen Größen.",
      "Ich beschrifte Achsen mit Einheiten und behandle eine Trendlinie als Näherung."]
  };
  // XP-Regel (Einheiten und Bonusaufgaben) steht in save-core.js.
  const POINTS_PER_LESSON = saveCore.LESSON_XP;
  const ACCOUNT_PATTERN = /^[a-zäöüß]{3}\.[a-zäöüß]{3}$/;
  const routeMap = {
    dashboard: "uebersicht",
    learning: "lernpfad",
    formulas: "formeln",
    sources: "quellen"
  };
  const routeMapReverse = Object.fromEntries(Object.entries(routeMap).map(([key, value]) => [value, key]));

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const escapeHtml = (value = "") => String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  // Rohtext eines nicht lesbaren Lernstands. Muss vor loadState() stehen.
  let unreadableState = null;
  let state = loadState();
  const deviceIdentity = loadDeviceIdentity();
  let activeView = "dashboard";
  let activeStage = "1";
  let activeFormulaCategory = "all";
  let activeFormula = null;

  function defaultState() {
    return {
      version: VERSION,
      theme: window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark",
      currentProfileId: null,
      profiles: []
    };
  }

  function loadState(fallback) {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== VERSION || !Array.isArray(parsed.profiles)) {
        if (!fallback) unreadableState = raw;
        return fallback || defaultState();
      }
      return {
        ...defaultState(),
        ...parsed,
        profiles: parsed.profiles.map((profile) => normalizeProfile(profile,
          fallback?.profiles.find((previous) => previous.id === profile?.id)))
      };
    } catch (error) {
      console.warn("Lokaler Lernstand konnte nicht gelesen werden.", error);
      if (!fallback && raw) unreadableState = raw;
      return fallback || defaultState();
    }
  }

  function syncStoredState() {
    // Another lesson tab or a BFCache restore can leave this page's memory stale.
    // Read only: never write a refreshed copy back over the authoritative storage.
    const next = loadState(state);
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    const previousProfile = currentProfile();
    const nextProfile = next.profiles.find((profile) => profile.id === next.currentProfileId);
    const sameProfile = previousProfile?.id === nextProfile?.id;
    const manager = $("#manager-dialog");
    const draft = manager.open && sameProfile ? [
      [$("#profile-edit-name"), previousProfile?.name || ""],
      [$("#profile-edit-class"), previousProfile?.className || ""]
    ].filter(([input, saved]) => input.value !== saved).map(([input]) => ({
      input, value: input.value, start: input.selectionStart, end: input.selectionEnd
    })) : [];
    state = next;
    if (!sameProfile) {
      manager.close();
      $("#profile-dialog").close();
    }
    renderAll();
    draft.forEach(({ input, value, start, end }) => {
      input.value = value;
      input.setSelectionRange(start, end);
    });
    window.dispatchEvent(new Event("excel-lab-progress-change"));
  }

  function normalizeProfile(profile, previous) {
    return saveCore.normalizeProfile(profile, previous);
  }

  function loadDeviceIdentity() {
    return { id: saveCore.deviceId() };
  }

  // Ein nicht lesbarer Lernstand wird vor dem ersten Überschreiben als
  // Rettungskopie abgelegt. Gelingt das nicht, bleibt das Original unberührt.
  function keepUnreadableState() {
    if (unreadableState === null) return true;
    try {
      const existing = localStorage.getItem(RESCUE_KEY);
      if (existing !== unreadableState) {
        localStorage.setItem(existing === null ? RESCUE_KEY : `${RESCUE_KEY}.${Date.now()}`, unreadableState);
      }
      unreadableState = null;
      return true;
    } catch (error) {
      console.warn(error);
      return false;
    }
  }

  function saveState(next = state) {
    if (!keepUnreadableState()) {
      showToast("Nicht gespeichert: Der bisherige Lernstand ist nicht lesbar und konnte nicht gesichert werden. Bitte die Lehrkraft informieren.", 20000);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      state = next;
      window.dispatchEvent(new Event("excel-lab-progress-change"));
      return true;
    } catch (error) {
      showToast("Der Lernstand konnte in diesem Browser nicht gespeichert werden.");
      console.warn(error);
    }
  }

  function createId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `profile-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function currentProfile() {
    return state.profiles.find((profile) => profile.id === state.currentProfileId) || null;
  }

  function initials(name) {
    const parts = String(name || "?").trim().split(/[.\s]+/).filter(Boolean);
    return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
  }

  function getLessonProgress(lessonId) {
    const lesson = lessons.find((item) => item.id === lessonId);
    const profile = currentProfile();
    const saved = profile?.progress?.[lessonId];
    return {
      completed: Boolean(saved?.completed),
      teacherChecked: Boolean(saved?.teacherChecked),
      masteryPassed: Boolean(saved?.masteryPassed || saved?.completed),
      bonus: Boolean(saved?.bonus),
      bonus2: Boolean(saved?.bonus2),
      checks: lesson.checks.map((_, index) => Boolean(saved?.checks?.[index]))
    };
  }

  function ensureProfile() {
    if (currentProfile()) return true;
    openProfileDialog();
    showToast("Lege zuerst ein lokales Profil an, damit dein Fortschritt gespeichert werden kann.");
    return false;
  }

  function progressStats() {
    const { completed, bonusSolved, bonusXp, xp } = saveCore.xpStats(currentProfile());
    const percent = lessons.length ? Math.round((completed / lessons.length) * 100) : 0;
    return { completed, total: lessons.length, percent, bonus: bonusSolved, bonusXp, points: xp };
  }

  function lessonAccess(lesson) {
    const index = lessons.findIndex((item) => item.id === lesson.id);
    const progress = getLessonProgress(lesson.id);
    const previousComplete = index <= 0 || getLessonProgress(lessons[index - 1].id).completed;
    return {
      index,
      // Gesperrt, solange die vorige Einheit offen ist – auch wenn diese hier schon abgeschlossen war.
      unlocked: Boolean(window.EXCEL_LAB_DEV?.enabled) || previousComplete,
      requiredPoints: Math.max(0, index * POINTS_PER_LESSON),
      points: lesson.points || POINTS_PER_LESSON
    };
  }

  function stageStats(stageId) {
    const stageLessons = lessons.filter((lesson) => lesson.stage === stageId);
    const completed = stageLessons.filter((lesson) => getLessonProgress(lesson.id).completed).length;
    return {
      completed,
      total: stageLessons.length,
      percent: stageLessons.length ? Math.round((completed / stageLessons.length) * 100) : 0
    };
  }

  function nextLesson() {
    return lessons.find((lesson) => lessonAccess(lesson).unlocked && !getLessonProgress(lesson.id).completed) || lessons[0];
  }

  function setView(view, updateHash = true, formula = null) {
    if (!routeMap[view]) view = "dashboard";
    const previousFormula = activeFormula;
    activeFormula = view === "formulas" ? formula : null;
    activeView = view;
    $$('[data-view-panel]').forEach((panel) => {
      const active = panel.dataset.viewPanel === (activeFormula ? "formulaDetail" : view);
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    $$(".nav-link").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
    if (updateHash) history.replaceState(null, "", `#${routeMap[view]}`);
    if (view === "learning") renderLessons();
    document.title = activeFormula ? `${activeFormula.name} · Formelsammlung · Excel-Lab` : siteTitle;
    if (activeFormula) renderFormulaDetail(activeFormula);
    else if (view === "formulas") renderFormulas();
    renderLocationPath();
    if (activeFormula) $("#formula-detail-heading").focus({ preventScroll: true });
    else if (previousFormula && view === "formulas") $("#formula-list-heading").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: activeFormula || previousFormula ? "instant" : "smooth" });
  }

  function renderLocationPath() {
    const stage = stages.find(item => String(item.id) === String(activeStage));
    let detail = "";
    if (activeView === "learning") detail = stage
      ? `<a href="#lernpfad/${stage.id}" aria-current="page" title="Lernfortschritt ${stage.id}">${escapeHtml(stage.code)}</a>`
      : '<a href="#lernpfad" aria-current="page">Lernpfad</a>';
    if (activeView === "formulas") detail = activeFormula
      ? `<a href="#formeln">Formelsammlung</a><span aria-hidden="true">›</span><a href="#formeln/${activeFormula.detail.id}" aria-current="page">${escapeHtml(activeFormula.name)}</a>`
      : '<a href="#formeln" aria-current="page">Formelsammlung</a>';
    if (activeView === "sources") detail = '<a href="#quellen" aria-current="page">Quellen</a>';
    // Der Pfad beginnt mit „Übersicht“ (Wunsch Jakob, 16.10.2026: ohne „BPE1“).
    $("#location-path").innerHTML = detail
      ? `<a href="#uebersicht" data-brand-home title="Zur Übersicht">Übersicht</a><span aria-hidden="true">›</span>${detail}`
      : '<a href="#uebersicht" data-brand-home aria-current="page">Übersicht</a>';
  }

  function syncRouteFromHash() {
    const [route, stageId, lessonId] = location.hash.replace(/^#/, "").split("/");
    if (route === routeMap.learning && stages.some((stage) => String(stage.id) === stageId)) {
      activeStage = stageId;
      renderStageFilters();
    }
    const formula = route === routeMap.formulas ? formulasById.get(stageId) : null;
    setView(routeMapReverse[route] || "dashboard", false, formula);
    if (route === routeMap.learning && lessonId === "merkzettel") {
      const note = document.getElementById(`merkzettel-${stageId}`);
      if (note) {
        note.open = true;
        note.querySelector("summary").focus({ preventScroll: true });
        requestAnimationFrame(() => note.scrollIntoView({ block: "start" }));
      }
    }
    if (route === routeMap.learning && lessonId && lessons.some((lesson) => lesson.id === lessonId)) {
      openLesson(lessonId);
    }
  }

  function renderAll() {
    applyTheme();
    renderProfileHeader();
    renderNavMenu();
    renderDashboard();
    renderStageFilters();
    renderLessons();
    renderFormulaFilters();
    renderFormulas();
    renderProfileManager();
  }

  function renderProfileHeader() {
    const profile = currentProfile();
    $("#profile-name").textContent = profile?.name || "Anmelden";
    $("#profile-avatar").textContent = initials(profile?.name);
  }

  function renderNavMenu() {
    const menu = $("#nav-stage-menu");
    if (!menu) return;
    window.ExcelLabNav.renderStageMenu(menu, {
      stages,
      lessons,
      lessonAttribute: "openLesson",
      status: (lesson) => ({ unlocked: lessonAccess(lesson).unlocked, completed: getLessonProgress(lesson.id).completed })
    });
  }

  function renderDashboard() {
    const stats = progressStats();
    $("#total-ring").style.setProperty("--progress", stats.percent);
    $("#total-percent").textContent = `${stats.percent}%`;
    $("#completed-count").textContent = `${stats.completed} von ${stats.total} Einheiten`;

    const next = nextLesson();
    const continueButton = $("#continue-button");
    const reviewing = stats.completed === stats.total;
    const progress = currentProfile()?.progress?.[next.id];
    const started = Object.values(progress?.reading || {}).some(confirmed => confirmed === true);
    const flow = window.EXCEL_LAB_LESSON_STEPS?.[next.id];
    const action = saveCore.nextLessonAction(progress, flow?.steps, flow?.checks);
    const continueLabel = reviewing ? "Lernpfad wiederholen" : `${next.code} ${started ? "fortsetzen" : "starten"}`;
    continueButton.innerHTML = `${continueLabel} <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h11m-4-4 4 4-4 4"/></svg>`;
    continueButton.dataset.lessonId = next.id;
    continueButton.dataset.resume = String(!reviewing && started);
    const nextAction = $("#home-next-action");
    nextAction.textContent = reviewing ? "" : action.label;
    nextAction.hidden = reviewing;
    if (reviewing) continueButton.removeAttribute("aria-describedby");
    else continueButton.setAttribute("aria-describedby", nextAction.id);

    // Use the same normalized statistics as the learning path.
    stages.forEach((stage) => {
      const stats = stageStats(stage.id);
      const bar = document.querySelector(`#organizer-progress-${stage.id}`);
      const label = document.querySelector(`#organizer-progress-label-${stage.id}`);
      if (!bar || !label) return;
      bar.max = stats.total;
      bar.value = stats.completed;
      label.querySelector("[data-organizer-completed]").textContent = `${stats.completed}/${stats.total} erledigt`;
      label.querySelector("[data-organizer-percent]").textContent = `${stats.percent}%`;
    });

    const formulaCount = $("#formula-count");
    if (formulaCount) formulaCount.textContent = `${formulas.length} Formeln`;
  }

  function renderStageFilters() {
    $("#stage-filters").innerHTML = [
      `<button class="filter-chip ${activeStage === "all" ? "is-active" : ""}" type="button" data-stage-filter="all">Alle</button>`,
      ...stages.map((stage) => `<button class="filter-chip ${String(activeStage) === String(stage.id) ? "is-active" : ""}" type="button" data-stage-filter="${stage.id}">${escapeHtml(stage.code)}</button>`)
    ].join("");
  }

  function renderLessons() {
    renderLocationPath();
    const query = ($("#lesson-search")?.value || "").trim().toLocaleLowerCase("de");
    const filteredStages = stages.filter((stage) => activeStage === "all" || String(activeStage) === String(stage.id));
    const existingGroups = new Map($$(".stage-units[data-units-overview]").map(group => [group.dataset.unitsStage, group.open]));
    const nextStage = lessons.find(lesson => !getLessonProgress(lesson.id).completed)?.stage || stages.at(-1)?.id;
    let visibleCount = 0;
    const blocks = filteredStages.map((stage) => {
      const stageLessons = lessons.filter((lesson) => {
        if (lesson.stage !== stage.id) return false;
        const haystack = [lesson.code, lesson.title, lesson.description, lesson.goal, ...lesson.tags, ...lesson.formulas.map((item) => item.code)].join(" ").toLocaleLowerCase("de");
        return !query || haystack.includes(query);
      });
      if (!stageLessons.length) return "";
      visibleCount += stageLessons.length;
      const stats = stageStats(stage.id);
      return `
        <section class="stage-block" id="stage-${stage.id}" style="--stage-color:${stage.color}">
          <header class="stage-header">
            <span class="stage-badge">${escapeHtml(stage.code)}</span>
            <div>
              <h2>${escapeHtml(stage.title)}</h2>
              <p>${escapeHtml(stage.curriculum)} · ${stageLessons.length} Lerneinheiten</p>
            </div>
          <span class="stage-progress"><strong>${stats.completed}/${stats.total}</strong> erledigt</span>
          </header>
          <div class="stage-progress-bar" aria-label="${stats.percent} Prozent in ${escapeHtml(stage.code)} abgeschlossen"><span style="--width:${stats.percent}%;--stage-color:${stage.color}"></span></div>
          <details class="stage-units" data-units-stage="${stage.id}" ${activeStage === "all" && !query ? "data-units-overview" : ""} ${query || activeStage !== "all" || (existingGroups.get(String(stage.id)) ?? (stage.id === nextStage)) ? "open" : ""}>
            <summary>Lerneinheiten ${escapeHtml(stage.code)}</summary>
            <div class="lesson-cards">
              ${stageLessons.map((lesson) => lessonCard(lesson, stage)).join("")}
            </div>
          </details>
          ${query ? "" : chapterNote(stage)}
        </section>`;
    }).join("");
    $("#lesson-list").innerHTML = blocks;
    $("#learning-empty").hidden = visibleCount > 0;

    const stats = progressStats();
    $("#learning-summary").innerHTML = `
      <span class="summary-icon">${stats.points}<small>XP</small></span>
      <p><strong>${stats.completed} von ${stats.total} ${stats.total === 1 ? "Einheit" : "Einheiten"} erledigt.</strong> Arbeite der Reihe nach. Jede bestätigte Einheit bringt ${POINTS_PER_LESSON} XP und schaltet das nächste Kapitel frei.${stats.bonusXp ? ` Jede gelöste Bonusaufgabe bringt zusätzlich ${stats.bonusXp} XP (${stats.bonus} gelöst).` : ""}</p>
      <span class="mini-progress"><span class="progress-track"><span style="--width:${stats.percent}%;--chapter-color:var(--green)"></span></span><small>${stats.percent}% Gesamtfortschritt</small></span>`;
  }

  function chapterNote(stage) {
    const profile = currentProfile();
    const entries = profile?.chapterNotes?.[stage.id] || [];
    return `<details class="chapter-note" id="merkzettel-${stage.id}">
      <summary>Mein Excel-Merkzettel · ${escapeHtml(stage.code)}</summary>
      ${profile ? `<p>Halte in eigenen Worten fest, was du aus diesem Kapitel mitnimmst.</p>
      <div data-note-stage="${stage.id}" data-note-profile="${escapeHtml(profile.id)}">
        ${notePrompts.map((prompt, index) => `<label>${prompt}
          <textarea rows="3" maxlength="${saveCore.NOTE_LIMIT}" data-note-field="${index}">${escapeHtml(entries[index] || "")}</textarea>
        </label>`).join("")}
        <button class="button button-secondary" type="button" data-print-note aria-describedby="note-print-help-${stage.id}" ${entries.some(line => line.trim()) ? "" : "disabled"}>Als PDF speichern oder drucken</button>
        <small id="note-print-help-${stage.id}">Wähle im Druckdialog „Als PDF speichern“ oder deinen Drucker.</small>
        <p class="chapter-note-status" role="status"></p>
      </div>` : '<p>Lege ein Profil an, um deine Notizen zu speichern.</p><button class="button button-secondary" type="button" data-note-profile-start>Profil anlegen</button>'}
      <details class="chapter-note-example">
        <summary>Musterzusammenfassung anzeigen</summary>
        <ul>${noteExamples[stage.id].map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
      </details>
    </details>`;
  }

  function saveChapterNote(input) {
    const editor = input.closest("[data-note-stage]");
    const { noteStage, noteProfile } = editor.dataset;
    const next = loadState(state);
    const profile = next.profiles.find(item => item.id === next.currentProfileId && item.id === noteProfile);
    if (!profile) return;
    const entries = [...(profile.chapterNotes?.[noteStage] || ["", "", ""])];
    entries[Number(input.dataset.noteField)] = input.value;
    profile.chapterNotes = saveCore.normalizeChapterNotes({ ...profile.chapterNotes, [noteStage]: entries });
    if (!Object.keys(profile.chapterNotes).length) delete profile.chapterNotes;
    const saved = saveState(next);
    editor.querySelector(".chapter-note-status").textContent = saved ? "Im Lernprofil gespeichert." : "Speichern fehlgeschlagen.";
    editor.querySelector("[data-print-note]").disabled = ![...editor.querySelectorAll("textarea")].some(field => field.value.trim());
  }

  function printChapterNote(editor) {
    const stage = stages.find(item => String(item.id) === editor.dataset.noteStage);
    const profile = currentProfile();
    if (!stage || !profile || profile.id !== editor.dataset.noteProfile) return;
    const sheet = $("#chapter-note-print");
    sheet.replaceChildren();
    const append = (tag, value) => {
      const element = document.createElement(tag);
      element.textContent = value;
      sheet.append(element);
    };
    append("h1", `Mein Excel-Merkzettel · ${stage.code}`);
    append("h2", stage.title);
    append("p", [profile.name, profile.className].filter(Boolean).join(" · "));
    editor.querySelectorAll("textarea").forEach((field, index) => {
      if (!field.value.trim()) return;
      append("h3", notePrompts[index]);
      append("p", field.value.trim());
    });
    const title = document.title;
    document.title = `Excel-Lab-${stage.code}-Merkzettel`;
    document.body.classList.add("printing-chapter-note");
    window.addEventListener("afterprint", () => {
      document.body.classList.remove("printing-chapter-note");
      document.title = title;
      sheet.replaceChildren();
    }, { once: true });
    window.print();
  }

  function lessonCard(lesson, stage) {
    const progress = getLessonProgress(lesson.id);
    const access = lessonAccess(lesson);
    const statusIcon = progress.completed
      ? `<svg class="lesson-status-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m6.5 12.5 3.3 3.3 7.7-8.1"/></svg>`
      : access.unlocked
        ? `<svg class="lesson-status-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M5.5 12h12m-4.5-4.5L17.5 12 13 16.5"/></svg>`
        : `<svg class="lesson-status-icon lesson-status-icon-lock" aria-hidden="true" viewBox="0 0 24 24"><rect x="6.5" y="10.5" width="11" height="8" rx="2"/><path d="M9 10.5V8a3 3 0 0 1 6 0v2.5M12 14v1.5"/></svg>`;
    return `
      <button class="lesson-card ${progress.completed ? "is-complete" : ""} ${access.unlocked ? "" : "is-locked"}" type="button" data-open-lesson="${lesson.id}" style="--stage-color:${stage.color}" ${access.unlocked ? "" : 'aria-disabled="true"'}>
        <span>
          <span class="lesson-meta"><span class="lesson-code">${escapeHtml(lesson.code)}</span><span>${escapeHtml(lesson.duration)}</span><span>·</span><span>${access.points} XP</span></span>
          <h3>${escapeHtml(lesson.title)}</h3>
          <p>${access.unlocked ? escapeHtml(lesson.description) : "Noch gesperrt. Schließe zuerst das vorherige Kapitel ab."}</p>
          <span class="lesson-tags">${lesson.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</span>
        </span>
        <span class="lesson-status" aria-label="${progress.completed ? "Erledigt" : access.unlocked ? "Einheit öffnen" : "Gesperrt"}">${statusIcon}</span>
      </button>`;
  }

  function renderFormulaFilters() {
    const categories = [...new Set(formulas.map((formula) => formula.category))];
    $("#formula-filters").innerHTML = [
      `<button class="filter-chip ${activeFormulaCategory === "all" ? "is-active" : ""}" type="button" data-formula-filter="all">Alle</button>`,
      ...categories.map((category) => `<button class="filter-chip ${activeFormulaCategory === category ? "is-active" : ""}" type="button" data-formula-filter="${escapeHtml(category)}">${escapeHtml(category)}</button>`),
      ...(glossary.length ? [`<button class="filter-chip ${activeFormulaCategory === GLOSSARY_FILTER ? "is-active" : ""}" type="button" data-formula-filter="${GLOSSARY_FILTER}">${GLOSSARY_FILTER}</button>`] : [])
    ].join("");
  }

  function renderFormulas() {
    const query = ($("#formula-search")?.value || "").trim().toLocaleLowerCase("de");
    const visible = formulas.filter((formula) => {
      const categoryMatches = activeFormulaCategory === "all" || formula.category === activeFormulaCategory;
      const haystack = [formula.name, formula.alias, formula.category, formula.syntax, formula.description, formula.example].join(" ").toLocaleLowerCase("de");
      return categoryMatches && (!query || haystack.includes(query));
    });
    $("#formula-grid").innerHTML = visible.map((formula) => {
      const detail = formulaDetails[formula.name];
      const title = escapeHtml(formula.name);
      return `
      <article class="formula-card">
        <div class="formula-card-header">
          <div><span class="category">${escapeHtml(formula.category)}</span><h2>${detail ? `<a class="formula-card-link" href="#formeln/${detail.id}"${termHint(formula.alias)}>${title}</a>` : title}</h2></div>
          ${formulaCopyButton(formula.syntax, `Formel ${formula.name} kopieren`)}
        </div>
        <p>${escapeHtml(formula.description)}</p>
        <code class="formula-code">${escapeHtml(formula.syntax)}</code>
        <div class="formula-example"><strong>Beispiel</strong><span>${escapeHtml(formula.example)}</span></div>
      </article>`;
    }).join("");
    // Glossar: unter „Alle“ nach den Formeln, unter „Glossar“ allein; die Suche gilt für beides.
    const showGlossary = activeFormulaCategory === "all" || activeFormulaCategory === GLOSSARY_FILTER;
    const terms = showGlossary ? glossary.filter((entry) => !query || [entry.term, entry.alias, entry.text, entry.lesson].join(" ").toLocaleLowerCase("de").includes(query)) : [];
    $("#glossary-list").innerHTML = terms.map((entry) => `
      <div class="glossary-entry">
        <dt${termHint(entry.alias)}>${escapeHtml(entry.term)}</dt>
        <dd>${escapeHtml(entry.text)} <span class="glossary-lesson">${escapeHtml(entry.lesson)}</span></dd>
      </div>`).join("");
    $("#glossary").hidden = terms.length === 0;
    $("#formula-empty").hidden = visible.length > 0 || terms.length > 0;
  }

  function termHint(alias) {
    if (!alias) return "";
    const hint = escapeHtml(`Auch genannt: ${alias}`);
    return ` title="${hint}" aria-description="${hint}"`;
  }

  function formulaCopyButton(formula, label) {
    if (!formula.startsWith("=")) return "";
    return `<button class="copy-button" type="button" data-copy-formula="${escapeHtml(formula)}" aria-label="${escapeHtml(label)}" title="Formel kopieren">
      <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
    </button>`;
  }

  function renderFormulaDetail({ name, alias, category, description, detail }) {
    const { cells, target, formula, result, task, explanation, practice, fix } = detail;
    const addresses = [...Object.keys(cells), target];
    const columns = addresses.map(address => address.charCodeAt(0));
    const rows = addresses.map(address => Number(address.slice(1)));
    const firstColumn = Math.min(...columns);
    const firstRow = Math.min(...rows);
    const letters = Array.from({ length: Math.max(...columns) - firstColumn + 1 }, (_, i) => String.fromCharCode(firstColumn + i));
    const numbers = Array.from({ length: Math.max(...rows) - firstRow + 1 }, (_, i) => firstRow + i);
    $("#view-formula-detail").innerHTML = `
      <div class="page-shell page-shell-narrow formula-detail">
        <header class="page-intro">
          <a class="formula-back" href="#formeln">‹ Zur Formelsammlung</a>
          <p class="eyebrow">${escapeHtml(category)}</p>
          <h1 id="formula-detail-heading" tabindex="-1"${termHint(alias)}>${escapeHtml(name)}</h1>
          <p>${escapeHtml(description)}</p>
        </header>
        <section class="formula-detail-panel" aria-labelledby="formula-sheet-heading">
          <h2 id="formula-sheet-heading">Beispiel in Excel</h2>
          <p>${escapeHtml(task)}</p>
          <div class="formula-sheet">
            <div class="formula-detail-bar">
              <strong>${target}</strong><span aria-hidden="true">fx</span>
              <code>${escapeHtml(formula)}</code>
              ${formulaCopyButton(formula, "Beispielformel kopieren")}
            </div>
            <div class="formula-sheet-scroll" tabindex="0" role="region" aria-label="Tabellenblatt">
              <table aria-label="Zellwerte im Excel-Beispiel">
                <thead><tr><td></td>${letters.map(letter => `<th scope="col">${letter}</th>`).join("")}</tr></thead>
                <tbody>${numbers.map(row => `<tr><th scope="row">${row}</th>${letters.map(letter => {
                  const address = letter + row;
                  return address === target
                    ? `<td class="formula-result">${escapeHtml(result)}</td>`
                    : `<td>${escapeHtml(cells[address] ?? "")}</td>`;
                }).join("")}</tr>`).join("")}</tbody>
              </table>
            </div>
          </div>
          <p class="formula-result-caption"><strong>${formula.startsWith("=") ? "Ergebnis" : "Anzeige"} in ${target}</strong> ${escapeHtml(result)}</p>
        </section>
        <section class="formula-detail-panel" aria-labelledby="formula-explanation-heading">
          <h2 id="formula-explanation-heading">${category === "Fehlermeldungen" ? "Warum erscheint das?" : "So funktioniert es"}</h2>
          <p>${escapeHtml(explanation)}</p>
          <h3>In Excel ausprobieren</h3>
          <p>${formula.startsWith("=") ? `Übertrage die Eingabewerte aus der Tabelle. Gib in die markierte Zelle ${target} die Formel aus der Bearbeitungsleiste ein und drücke die Eingabetaste. ` : ""}${Object.values(cells).some(value => value.includes("€")) ? "Gib Eurobeträge als Zahlen ein und wähle dafür das Währungsformat. " : ""}${escapeHtml(practice)}</p>
          ${fix ? `<div class="formula-detail-bar formula-fix"><code>${escapeHtml(fix)}</code>${formulaCopyButton(fix, "Korrigierte Formel kopieren")}</div>` : ""}
        </section>
      </div>`;
  }

  function openLesson(lessonId, trigger) {
    const lesson = lessons.find((item) => item.id === lessonId);
    if (!lesson) return;
    const access = lessonAccess(lesson);
    if (!access.unlocked && trigger?.matches(".nav-chapter-link")) {
      window.ExcelLabNav.showChapterLock(trigger, lessons[access.index - 1].code);
      return;
    }
    if (!window.EXCEL_LAB_DEV?.enabled && !ensureProfile()) return;
    if (!access.unlocked) {
      showToast(`Dieses Kapitel wird freigeschaltet, sobald ${lessons[access.index - 1].code} abgeschlossen ist.`);
      return;
    }
    closeLearningMenu();
    // Jede Einheit hat eine eigene Lernseite (tests/lessons.test.js erzwingt das).
    if (lesson.page) {
      const resume = trigger?.id === "continue-button" && trigger.dataset.resume === "true";
      window.location.href = resume ? `${lesson.page}#fortsetzen` : lesson.page;
    }
  }

  function openProfileDialog() {
    const dialog = $("#profile-dialog");
    if (!dialog.open) dialog.showModal();
    requestAnimationFrame(() => $("#profile-name-input").focus());
  }

  function renderProfileManager() {
    const current = currentProfile();
    $("#profile-list").innerHTML = current
      ? [current].map((profile) => {
        const completed = lessons.filter((lesson) => Boolean(profile.progress?.[lesson.id]?.completed)).length;
        const points = progressStats().points;
        return `
          <div class="profile-list-item ${profile.id === current?.id ? "is-current" : ""}">
            <span class="profile-avatar">${escapeHtml(initials(profile.name))}</span>
            <div><strong>${escapeHtml(profile.name)}</strong><small>${escapeHtml(profile.className || "ohne Klasse")} · ${completed}/${lessons.length} erledigt</small></div>
          </div>`;
      }).join("")
      : "<p>Noch kein lokales Profil vorhanden.</p>";
    // Gesamtfortschritt als Balken in der Karte, Einzelheiten darunter (profile-progress.js).
    const card = $("#profile-list .profile-list-item");
    if (card && window.ExcelLabProfileProgress) {
      const [progressButton, progressDetail] = window.ExcelLabProfileProgress.render(current, "home");
      card.append(progressButton);
      card.after(progressDetail);
    }
    $("#export-button").disabled = !current;
    $("#nagold-total").disabled = !current;
    $("#nagold-total-value").textContent = `${nagoldTotal(current)} EP`;
    $("#nagold-total").setAttribute("aria-label", `${nagoldTotal(current)} EP: Tabelle bearbeiten`);
    $("#profile-edit-form").hidden = !current;
    $("#profile-edit-name").value = current?.name || "";
    $("#profile-edit-class").value = current?.className || "";
    $("#developer-profile-actions").hidden = !window.EXCEL_LAB_DEV?.enabled;
    $("#reset-button").disabled = !current;
    $("#rescue-button").hidden = rescueCopy() === null;
    const saveCompleted = current ? lessons.filter((lesson) => Boolean(current.progress?.[lesson.id]?.completed)).length : 0;
    $("#save-status").textContent = current
      ? `${current.name} · ${current.className || "ohne Klasse"} · ${progressStats().points} XP · ${nagoldTotal(current)} EP · ${saveCompleted}/${lessons.length} erledigt`
      : "Noch kein Lernprofil in diesem Browser. Du kannst eine gespeicherte Datei laden.";
  }

  function validateProfileFields(nameInput, classInput) {
    nameInput.value = nameInput.value.trim().toLocaleLowerCase("de");
    classInput.value = classInput.value.trim().replace(/\s+/g, " ").toLocaleUpperCase("de");
    nameInput.setCustomValidity(ACCOUNT_PATTERN.test(nameInput.value) ? "" : "Bitte das Format abc.xyz verwenden.");
    classInput.setCustomValidity(classInput.value.length >= 3 ? "" : "Bitte die vollständige Klassenbezeichnung eintragen.");
    return nameInput.reportValidity() && classInput.reportValidity();
  }

  function editCurrentProfile() {
    syncStoredState();
    const profile = currentProfile();
    if (!profile || !$("#manager-dialog").open) return;
    const nameInput = $("#profile-edit-name");
    const classInput = $("#profile-edit-class");
    if (nameInput.readOnly || !validateProfileFields(nameInput, classInput)) return;
    if (profile.name !== nameInput.value || profile.className !== classInput.value) {
      const updated = { ...profile, name: nameInput.value, className: classInput.value, updatedAt: new Date().toISOString() };
      if (!saveState({ ...state, profiles: state.profiles.map(item => item.id === profile.id ? updated : item) })) {
        $(".profile-details-feedback").textContent = "Die Profilangaben konnten nicht gespeichert werden.";
        return;
      }
      renderAll();
    }
    nameInput.form.dispatchEvent(new Event("profile-details-saved"));
  }

  function createProfile(name, className) {
    const profile = normalizeProfile({
      id: createId(),
      name,
      className,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      progress: {}
    });
    state.profiles.push(profile);
    state.currentProfileId = profile.id;
    saveState();
    renderAll();
    showToast(`Profil „${profile.name}“ wurde lokal angelegt.`);
  }

  function exportProgress() {
    syncStoredState();
    const profile = currentProfile();
    if (!profile) { openProfileDialog(); showToast("Lege zuerst ein Profil an oder lade deine Speicherdatei über das Laden-Symbol."); return; }
    try {
      saveCore.download(profile, APP_VERSION);
      renderRecentSaves();
      showToast("Speicherdatei zum Download bereitgestellt.");
    } catch (error) { showToast(error.message || "Die Speicherdatei konnte nicht erstellt werden."); }
  }

  // Zuletzt gespeichert: Die letzten fünf Speicherstände bleiben zusätzlich im
  // Browser. Eine Webseite kann Dateien im Download-Ordner nicht selbst wieder
  // öffnen; die Liste ersetzt deshalb das erneute Heraussuchen am selben Gerät.
  const recentSaves = () => saveCore.recentSaves();

  function renderRecentSaves() {
    const list = recentSaves();
    const select = $("#recent-saves");
    select.replaceChildren(...list.map((item, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = saveCore.describeSave(item);
      return option;
    }));
    $("#recent-saves-box").hidden = list.length === 0;
  }

  function loadRecentSave() {
    const item = recentSaves()[Number($("#recent-saves").value)];
    if (!item) return;
    try { applyImportedPayload(item.payload); }
    catch (error) { showToast(error.message || "Der Speicherstand konnte nicht geladen werden."); }
  }

  // Übernimmt einen geprüften Speicherstand; gemeinsam für Datei und Liste.
  function applyImportedPayload(payload) {
    // Erst auf einer Kopie arbeiten; kein scheinbar erfolgreicher Import bei
    // vollem Speicher und kein Überschreiben jüngerer Änderungen anderer Tabs.
    const staged = JSON.parse(JSON.stringify(loadState(state)));
    if (saveCore.mergeImport(staged, payload, (question) => window.confirm(question)) === "cancelled") {
      showToast("Laden abgebrochen. Dein Lernstand ist unverändert.");
      return;
    }
    if (!keepUnreadableState()) throw new Error("Der bisherige Stand konnte nicht als Rettungskopie gesichert werden. Laden abgebrochen.");
    saveCore.persistImport(staged);
    state = staged;
    window.dispatchEvent(new Event("excel-lab-progress-change"));
    renderAll();
    const imported = currentProfile();
    if (!saveCore.resumeLoadedPosition(payload, imported)) showToast(saveCore.describeLoadedProfile(imported), 8500);
  }

  async function loadProgressFile() {
    if (typeof window.showOpenFilePicker !== "function") {
      $("#import-file").click();
      return;
    }
    try {
      const [handle] = await window.showOpenFilePicker({
        startIn: "downloads",
        multiple: false,
        excludeAcceptAllOption: true,
        types: [{ description: "Excel-Lab Speicherdatei", accept: { "application/json": [".json"] } }]
      });
      if (handle) await importProgress(await handle.getFile());
    } catch (error) {
      if (error.name === "AbortError") return;
      // Browser ohne nutzbare File-System-Access-API behalten die normale Dateiauswahl.
      $("#import-file").click();
    }
  }

  async function importProgress(file) {
    if (!file) return;
    try {
      applyImportedPayload(await saveCore.readFile(file));
    } catch (error) {
      showToast(error.message || "Die Speicherdatei konnte nicht geladen werden.");
    } finally {
      $("#import-file").value = "";
    }
  }

  function rescueCopy() {
    if (unreadableState !== null) return unreadableState;
    try { return localStorage.getItem(RESCUE_KEY); } catch { return null; }
  }

  // Die Rettungskopie ist der unveränderte Rohtext des nicht lesbaren Lernstands.
  function downloadRescueCopy() {
    const copy = rescueCopy();
    if (copy === null) return;
    const url = URL.createObjectURL(new Blob([copy], { type: "text/plain" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${new Date().toISOString().slice(0, 10)}_Excel-Lab_Rettungskopie.txt`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("Rettungskopie zum Download bereitgestellt. Gib die Datei deiner Lehrkraft.");
  }

  function resetProgress() {
    if (!window.EXCEL_LAB_DEV?.enabled) return;
    try {
      // Frischen Browserstand verwenden und andere Profile exakt erhalten.
      const rawState = localStorage.getItem(STORAGE_KEY);
      const staged = JSON.parse(rawState || "null");
      if (staged?.version !== VERSION || !Array.isArray(staged.profiles)) throw new Error("Der Browserstand ist nicht lesbar. Es wurde nichts zurückgesetzt.");
      const profile = staged.profiles.find(item => item.id === staged.currentProfileId);
      if (!profile || !window.confirm(`Das gesamte Profil „${profile.name}“ (${profile.className || "ohne Klasse"}) zurücksetzen? Kürzel, Klasse, XP, EP-Tabelle und Textmarkierungen werden aus diesem Browserprofil entfernt. Vorher wird eine Sicherungsdatei zum Download bereitgestellt und eine lokale Rücksicherung angelegt. Andere Profile bleiben erhalten. Anschließend kannst du ein neues Kürzel und eine neue Klasse eingeben.`)) return;
      // Kein Löschen, wenn Download-Erstellung oder Rücksicherung scheitern.
      saveCore.download(profile, APP_VERSION);
      if (localStorage.getItem(STORAGE_KEY) !== rawState) throw new Error("Der Lernstand wurde inzwischen geändert. Bitte den aktuellen Stand prüfen und erneut versuchen.");
      staged.profiles.splice(staged.profiles.indexOf(profile), 1);
      staged.currentProfileId = null;
      saveCore.persistImport(staged, "Zurücksetzen");
      state = staged;
      $("#manager-dialog").close();
      $("#profile-form").reset();
      $("#profile-name-input").setCustomValidity("");
      $("#profile-class-input").setCustomValidity("");
      window.dispatchEvent(new Event("excel-lab-progress-change"));
      renderAll();
      openProfileDialog();
      showToast("Profil vollständig zurückgesetzt. Sicherungsdatei zum Download bereitgestellt. Gib jetzt dein neues Kürzel und deine Klasse ein.");
    } catch (error) {
      showToast(`Zurücksetzen abgebrochen. ${error.message || "Der bisherige Stand bleibt erhalten."}`, 12000);
    }
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    $("meta[name='theme-color']").setAttribute("content", state.theme === "light" ? "#f4f7f4" : "#0b1422");
  }

  function toggleTheme() {
    state.theme = state.theme === "light" ? "dark" : "light";
    saveState();
    applyTheme();
    showToast(state.theme === "light" ? "Helles Farbschema aktiviert." : "Dunkles Farbschema aktiviert.");
  }

  // Bedienung des Lernpfad-Menüs liegt in nav-menu.js.
  let learningMenu = null;
  function closeLearningMenu() {
    learningMenu?.close();
  }

  async function copyFormula(value) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.append(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    showToast("Formel kopiert.");
  }

  function nagoldTotal(profile = currentProfile()) {
    return nagold && profile ? nagold.total(profile) : 0;
  }

  // Die EP-Tabelle selbst liegt in nagold-table.js (gemeinsam mit den Lernseiten).
  function bindNagoldEvents() {
    const table = window.ExcelLabNagoldTable;
    if (!nagold || !table) { $("#nagold-total").hidden = true; return; }
    $("#nagold-total").addEventListener("click", () => {
      const profile = currentProfile();
      if (!profile) return;
      table.open({
        entries: nagold.entriesFor(profile),
        returnFocus: $("#nagold-total"),
        // Wird bei jeder gültigen Änderung aufgerufen (automatisches Speichern).
        save(entries) {
          const current = currentProfile();
          if (!current || current.id !== profile.id) return false;
          current.nagoldEntries = entries;
          current.updatedAt = new Date().toISOString();
          saveState();
          renderProfileManager();
          return true;
        }
      });
    });
  }

  function showToast(message, duration = 3200) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    $("#toast-region").append(toast);
    window.setTimeout(() => toast.remove(), duration);
  }

  function bindEvents() {
    learningMenu = window.ExcelLabNav.bindMenu($("#learning-menu"), $("#learning-path-button"));
    document.addEventListener("click", (event) => {
      const brandHome = event.target.closest("[data-brand-home]");
      if (brandHome) {
        event.preventDefault();
        closeLearningMenu();
        setView("dashboard");
        return;
      }

      const navButton = event.target.closest("[data-view]");
      if (navButton) {
        closeLearningMenu();
        setView(navButton.dataset.view);
      }

      const goView = event.target.closest("[data-go-view]");
      if (goView) setView(goView.dataset.goView);

      const chapter = event.target.closest("[data-stage-open]");
      if (chapter) {
        closeLearningMenu();
        activeStage = chapter.dataset.stageOpen;
        renderStageFilters();
        setView("learning");
        requestAnimationFrame(() => $(`#stage-${activeStage}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }

      const lessonButton = event.target.closest("[data-open-lesson]");
      if (lessonButton) openLesson(lessonButton.dataset.openLesson, lessonButton);

      const stageFilter = event.target.closest("[data-stage-filter]");
      if (stageFilter) {
        activeStage = stageFilter.dataset.stageFilter;
        renderStageFilters();
        renderLessons();
      }

      const formulaFilter = event.target.closest("[data-formula-filter]");
      if (formulaFilter) {
        activeFormulaCategory = formulaFilter.dataset.formulaFilter;
        renderFormulaFilters();
        renderFormulas();
      }

      const copyButton = event.target.closest("[data-copy-formula]");
      if (copyButton) copyFormula(copyButton.dataset.copyFormula);

      const closeButton = event.target.closest("[data-close-dialog]");
      if (closeButton) closeButton.closest("dialog")?.close();

      const switchButton = event.target.closest("[data-switch-profile]");
      if (switchButton) {
        state.currentProfileId = switchButton.dataset.switchProfile;
        saveState();
        renderAll();
        $("#manager-dialog").close();
        showToast("Profil gewechselt.");
      }
    });

    $("#lesson-search").addEventListener("input", renderLessons);
    $("#lesson-list").addEventListener("input", (event) => {
      if (event.target.matches("[data-note-field]")) saveChapterNote(event.target);
    });
    $("#lesson-list").addEventListener("click", (event) => {
      if (event.target.closest("[data-note-profile-start]")) ensureProfile();
      const button = event.target.closest("[data-print-note]");
      if (button) printChapterNote(button.closest("[data-note-stage]"));
    });
    $("#formula-search").addEventListener("input", renderFormulas);
    $("#theme-toggle").addEventListener("click", toggleTheme);
    $("#profile-button").addEventListener("click", () => {
      renderProfileManager();
      $("#manager-dialog").showModal();
    });
    saveCore.bindFileActions({ save: exportProgress, load: loadProgressFile, openManager: () => {
      renderProfileManager();
      renderRecentSaves();
      if (!$("#save-dialog").open) $("#save-dialog").showModal();
    } });
    $("#export-button").addEventListener("click", exportProgress);
    $("#recent-load").addEventListener("click", loadRecentSave);
    bindNagoldEvents();
    $("#import-button").addEventListener("click", loadProgressFile);
    $("#import-file").addEventListener("change", (event) => importProgress(event.target.files?.[0]));
    $("#profile-edit-form").addEventListener("submit", (event) => {
      event.preventDefault();
      editCurrentProfile();
    });
    $("#new-profile-button").addEventListener("click", () => {
      if (!window.EXCEL_LAB_DEV?.enabled) return;
      $("#manager-dialog").close();
      $("#profile-form").reset();
      openProfileDialog();
    });
    $("#reset-button").addEventListener("click", resetProgress);
    $("#rescue-button").addEventListener("click", downloadRescueCopy);
    $("#continue-button").addEventListener("click", (event) => openLesson(event.currentTarget.dataset.lessonId, event.currentTarget));

    $("#profile-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const accountInput = $("#profile-name-input");
      if (!validateProfileFields(accountInput, $("#profile-class-input"))) return;
      if (!event.currentTarget.reportValidity()) return;
      createProfile(accountInput.value, $("#profile-class-input").value);
      $("#profile-dialog").close();
      event.currentTarget.reset();
    });

    $("#profile-name-input").addEventListener("input", (event) => {
      event.target.value = event.target.value.toLocaleLowerCase("de").replace(/\s+/g, "");
      event.target.setCustomValidity("");
    });
    $("#profile-class-input").addEventListener("input", (event) => {
      event.target.value = event.target.value.toLocaleUpperCase("de");
      event.target.setCustomValidity("");
    });
    $$("#profile-edit-form input").forEach((input) => input.addEventListener("input", () => input.setCustomValidity("")));
    $$('dialog:not(.notebook-dialog)').forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });

    window.addEventListener("excel-lab-dev-change", renderAll);
    window.addEventListener("hashchange", syncRouteFromHash);
    window.addEventListener("storage", (event) => {
      if ((event.key === STORAGE_KEY || event.key === null) &&
          (!event.storageArea || event.storageArea === localStorage)) syncStoredState();
    });
    window.addEventListener("pageshow", syncStoredState);
    window.addEventListener("focus", syncStoredState);
  }

  function init() {
    bindEvents();
    saveCore.bindUpgradeControl($("#save-dialog .dialog-content"), APP_VERSION);
    renderAll();
    syncRouteFromHash();
    if (unreadableState !== null) {
      showToast("Der gespeicherte Lernstand war nicht lesbar und bleibt als Rettungskopie im Browser erhalten. Lade deine letzte Speicherdatei über das Laden-Symbol oder Alt+O.", 20000);
    }
    if (!currentProfile() && !window.EXCEL_LAB_DEV?.enabled) window.setTimeout(openProfileDialog, 250);
    // Rückweg aus dem Lernnachweis: Das X dort führt zurück in die Profil-Übersicht.
    try {
      if (sessionStorage.getItem("excelLab.openProfile") === "1") {
        sessionStorage.removeItem("excelLab.openProfile");
        if (currentProfile()) { renderProfileManager(); $("#manager-dialog").showModal(); }
      }
    } catch { /* Ohne Sitzungsspeicher öffnet sich die Startseite ohne Profilfenster. */ }
  }

  init();
})();
