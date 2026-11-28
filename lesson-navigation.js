(function () {
  "use strict";

  const content = window.EXCEL_LAB_CONTENT;
  const header = document.querySelector(".lesson-page-header");
  if (!content || !header) return;

  const { stages, lessons } = content;
  const nav = document.createElement("nav");
  nav.className = "main-nav lesson-main-nav";
  nav.setAttribute("aria-label", "Hauptnavigation");
  nav.innerHTML = `
    <div class="nav-dropdown" id="learning-menu">
      <a class="nav-link nav-learning-link is-active" id="learning-path-button" href="index.html#lernpfad" aria-expanded="false" aria-controls="nav-stage-menu">Lernpfad</a>
      <button class="nav-menu-toggle" type="button" data-learning-toggle aria-label="Lernschritte und Kapitel anzeigen" aria-expanded="false" aria-controls="nav-stage-menu"><svg class="nav-chevron" aria-hidden="true" viewBox="0 0 20 20"><path d="m5.5 7.5 4.5 4.5 4.5-4.5"/></svg></button>
      <div class="nav-dropdown-menu" id="nav-stage-menu" aria-label="Lernschritte und Kapitel"></div>
    </div>
    <a class="nav-link" href="index.html#formeln">Formelsammlung</a>
    <a class="nav-link" href="index.html#quellen">Quellen</a>`;
  header.insertBefore(nav, header.querySelector(".header-actions"));

  const breadcrumb = header.querySelector(".lesson-breadcrumb");
  if (breadcrumb) {
    const index = lessons.findIndex(item => item.code === breadcrumb.querySelector("strong")?.textContent.trim());
    const lesson = lessons[index];
    const stage = stages.find(item => item.id === lesson?.stage);
    if (lesson && stage) {
      breadcrumb.innerHTML = `<a href="index.html#uebersicht" title="Zur Übersicht">Übersicht</a><span aria-hidden="true">›</span><a href="index.html#lernpfad/${stage.id}" title="Lernfortschritt ${stage.id}">${stage.code}</a><span aria-hidden="true">›</span><a href="${lesson.page}" aria-current="page">${lesson.code}</a>`;
      const previous = lessons[index - 1];
      const following = lessons[index + 1];
      const backLabel = previous ? `Zurück zu ${previous.code}` : "Zur Übersicht von L1";
      const forwardLabel = following ? `Weiter zu ${following.code}` : "Nächste Lerneinheit";
      const controls = document.createElement("span");
      controls.className = "lesson-path-arrows";
      controls.innerHTML = `
        <a class="lesson-path-arrow" href="${previous?.page || "index.html#lernpfad/1"}" aria-label="${backLabel}" title="${backLabel}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4.5-5.5 5.5 5.5 5.5"/></svg></a>
        <button class="lesson-path-arrow" type="button" data-path-next aria-label="${forwardLabel}" aria-disabled="true" aria-describedby="lesson-next-hint"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7.5 4.5 5.5 5.5-5.5 5.5"/></svg></button>
        <span class="lesson-path-arrow-hint" id="lesson-next-hint" role="tooltip">${following ? `Schließe zuerst ${lesson.code} ab, um ${following.code} zu öffnen.` : "Du bist in der letzten Lerneinheit."}</span>`;
      const next = controls.querySelector("[data-path-next]");
      const showHint = () => { delete controls.dataset.hintDismissed; };
      const hideHint = () => {
        delete controls.dataset.hintOpen;
        controls.dataset.hintDismissed = "";
      };
      next.addEventListener("focus", showHint);
      controls.addEventListener("pointerenter", showHint);
      controls.addEventListener("pointerleave", () => { delete controls.dataset.hintOpen; });
      document.addEventListener("click", event => {
        if (!controls.contains(event.target)) hideHint();
      });
      document.addEventListener("keydown", event => {
        if (event.key === "Escape") hideHint();
      });
      breadcrumb.append(controls);
    }
    breadcrumb.setAttribute("aria-label", "Aktueller Lernpfad");
    breadcrumb.classList.add("location-path");
    // Die Pfadleiste gehört zur mitlaufenden Kopfzeile, nicht darunter in
    // den scrollenden Seiteninhalt. Gilt auch bei gesperrten Einheiten.
    header.append(breadcrumb);
    // Fortschritt dieser Einheit als schmaler Balken rechts in der Pfadleiste
    // (Wunsch Jakob, 16.10.2026); lesson-core.js füllt die Werte über die IDs.
    const score = document.querySelector(".lesson-score-card");
    if (score) {
      breadcrumb.append(score);
      // Klick (oder Enter/Leertaste) zeigt die Einzelheiten; Esc und ein Klick daneben schließen.
      const pop = document.createElement("div");
      pop.className = "lesson-progress-pop";
      pop.id = "lesson-progress-pop";
      pop.hidden = true;
      score.append(pop);
      score.tabIndex = 0;
      score.setAttribute("role", "button");
      score.setAttribute("aria-haspopup", "true");
      score.setAttribute("aria-controls", pop.id);
      score.setAttribute("aria-expanded", "false");
      score.title = "Fortschritt: Einzelheiten anzeigen";
      const toggle = (show) => { pop.hidden = !show; score.setAttribute("aria-expanded", String(show)); score.classList.toggle("is-open", show); };
      score.addEventListener("click", (event) => { if (!pop.contains(event.target)) toggle(pop.hidden); });
      score.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(pop.hidden); }
        if (event.key === "Escape") toggle(false);
      });
      document.addEventListener("click", (event) => { if (!score.contains(event.target)) toggle(false); });
      document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !pop.hidden) { toggle(false); score.focus(); } });
    }
  }

  // Schriftgröße, schmale Fenster und Profilanzeige können die Kopfzeile
  // verändern. Mitlaufende Werkzeuge und Sprungziele halten Abstand dazu.
  function updateHeaderHeight() {
    document.documentElement.style.setProperty("--lesson-header-height", `${Math.ceil(header.getBoundingClientRect().height)}px`);
  }
  updateHeaderHeight();
  if (typeof ResizeObserver === "function") new ResizeObserver(updateHeaderHeight).observe(header);
  else window.addEventListener("resize", updateHeaderHeight);

  const menu = nav.querySelector("#learning-menu");
  const menuBody = nav.querySelector("#nav-stage-menu");
  const learningLink = nav.querySelector("#learning-path-button");

  function profile() {
    let state;
    try { state = JSON.parse(localStorage.getItem("excelLab.state.v1") || "null"); } catch { state = null; }
    return Array.isArray(state?.profiles) ? state.profiles.find((item) => item.id === state.currentProfileId) : null;
  }

  function access(lesson, activeProfile = profile()) {
    const index = lessons.findIndex((item) => item.id === lesson.id);
    const completed = Boolean(activeProfile?.progress?.[lesson.id]?.completed);
    const previousComplete = index === 0 || Boolean(activeProfile?.progress?.[lessons[index - 1]?.id]?.completed);
    return {
      completed,
      unlocked: Boolean(window.EXCEL_LAB_DEV?.enabled) || previousComplete,
      requiredPoints: Math.max(0, index * 100)
    };
  }

  function renderMenu() {
    const activeProfile = profile();
    window.ExcelLabNav.renderStageMenu(menuBody, {
      stages,
      lessons,
      lessonAttribute: "lessonOpen",
      status: (lesson) => access(lesson, activeProfile)
    });
  }

  const menuControl = window.ExcelLabNav.bindMenu(menu, learningLink);
  const closeMenu = menuControl.close;

  nav.addEventListener("click", (event) => {
    const stageButton = event.target.closest("[data-stage-open]");
    if (stageButton) {
      location.href = `index.html#lernpfad/${stageButton.dataset.stageOpen}`;
      return;
    }

    const chapterButton = event.target.closest("[data-lesson-open]");
    if (chapterButton) {
      const lesson = lessons.find((item) => item.id === chapterButton.dataset.lessonOpen);
      if (!lesson) return;
      if (!access(lesson).unlocked) {
        window.ExcelLabNav.showChapterLock(chapterButton, lessons[lessons.indexOf(lesson) - 1].code);
        return;
      }
      if (!window.EXCEL_LAB_DEV?.enabled && !profile()) {
        location.href = "index.html#uebersicht";
        return;
      }
      if (lesson.page) location.href = lesson.page;
      else location.href = `index.html#lernpfad/${lesson.stage}/${lesson.id}`;
      return;
    }

    if (event.target.closest("a.nav-link")) closeMenu();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "excelLab.state.v1" || event.key === null) renderMenu();
  });
  window.addEventListener("excel-lab-dev-change", renderMenu);
  window.addEventListener("pageshow", renderMenu);
  renderMenu();
})();
