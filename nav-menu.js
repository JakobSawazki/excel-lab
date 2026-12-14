(function () {
  "use strict";

  // Lernpfad-Menü der Hauptnavigation: Aufbau und Bedienung für die Startseite
  // (app.js) und die Lernseiten (lesson-navigation.js). Beide Seiten liefern nur
  // noch den Lernstand und reagieren auf die Auswahl.

  function node(tag, className, textContent) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (textContent !== undefined) element.textContent = textContent;
    return element;
  }

  // status(lesson) liefert { unlocked, completed }. lessonAttribute ist der
  // data-Name der Kapitelknöpfe ("openLesson" → data-open-lesson).
  function renderStageMenu(menuBody, { stages, lessons, status, lessonAttribute }) {
    menuBody.replaceChildren();
    for (const stage of stages) {
      const stageLessons = lessons.filter((lesson) => lesson.stage === stage.id);
      const entry = node("div", "nav-stage-entry");
      const button = node("button", "nav-stage-button");
      button.type = "button";
      button.dataset.stageOpen = String(stage.id);
      button.append(node("span", "nav-stage-badge", stage.code));
      const stageText = node("span");
      stageText.append(node("strong", "", stage.shortTitle), node("small", "", `${stageLessons.length} Kapitel`));
      button.append(stageText);

      const toggle = node("button", "nav-stage-toggle");
      toggle.type = "button";
      toggle.dataset.stageToggle = String(stage.id);
      toggle.setAttribute("aria-label", `Kapitel von ${stage.code} anzeigen`);
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-controls", `nav-chapters-${stage.id}`);
      toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="m7.5 5.5 4.5 4.5-4.5 4.5"/></svg>';

      const flyout = node("div", "nav-chapter-flyout");
      flyout.id = `nav-chapters-${stage.id}`;
      flyout.setAttribute("role", "group");
      flyout.setAttribute("aria-label", `Kapitel ${stage.code}`);
      const heading = node("p");
      heading.append(node("span", "", stage.code), document.createTextNode(` ${stage.title}`));
      flyout.append(heading);

      for (const lesson of stageLessons) {
        const current = status(lesson);
        const chapter = node("button", `nav-chapter-link${current.unlocked ? "" : " is-locked"}`);
        chapter.type = "button";
        chapter.dataset[lessonAttribute] = lesson.id;
        const indicator = node("span", "nav-chapter-status");
        if (!current.unlocked) {
          indicator.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="4.5" y="8.5" width="11" height="8" rx="2"/><path d="M7 8.5V6a3 3 0 0 1 6 0v2.5"/></svg><span class="sr-only">Gesperrt</span>';
        } else if (current.completed) {
          indicator.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="m4.5 10 3.5 3.5 7.5-7.5"/></svg><span class="sr-only">Erledigt</span>';
        }
        chapter.append(
          indicator,
          node("span", "nav-chapter-code", lesson.code),
          node("strong", "", lesson.title)
        );
        if (current.unlocked) chapter.append(node("small", "", `${lesson.points || 100} XP`));
        flyout.append(chapter);
      }
      entry.append(button, toggle, flyout);
      menuBody.append(entry);
    }
  }

  function clearChapterHint(menu) {
    const hint = menu.querySelector(".nav-chapter-hint");
    if (!hint) return;
    hint.previousElementSibling?.removeAttribute("aria-describedby");
    hint.remove();
  }

  function showChapterLock(button, prerequisite) {
    clearChapterHint(button.closest(".nav-dropdown"));
    const hint = node("span", "nav-chapter-hint", `Schließe zuerst ${prerequisite} ab.`);
    hint.id = "nav-chapter-lock-hint";
    hint.setAttribute("role", "tooltip");
    hint.setAttribute("aria-live", "polite");
    button.after(hint);
    button.setAttribute("aria-describedby", hint.id);
    hint.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }

  // Öffnen und Schließen per Maus, Fokus, Pfeilknöpfen und Escape.
  function bindMenu(menu, learningButton) {
    const nav = menu.closest(".main-nav");
    const more = node("button", "nav-link mobile-more");
    more.type = "button";
    more.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 5h18M3 12h18M3 19h18"/></svg>Menü';
    menu.after(more);
    function showLinks(open) {
      nav.classList.toggle("more-open", open);
      more.setAttribute("aria-expanded", String(open));
    }
    showLinks(false);
    more.addEventListener("click", () => showLinks(!nav.classList.contains("more-open")));
    document.addEventListener("click", event => {
      if (!more.contains(event.target)) showLinks(false);
    });
    nav.addEventListener("focusout", event => {
      if (!nav.contains(event.relatedTarget)) showLinks(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && nav.classList.contains("more-open")) {
        showLinks(false);
        more.focus();
      }
    });
    let suppressFocusOpen = false;
    // Mit der Maus öffnet schon das Zeigen. Ein Klick auf den Pfeil soll das
    // gerade geöffnete Menü dann nicht wieder schließen.
    let hovering = false;
    let closeTimer;
    let stageTimer;

    function closeStages() {
      clearTimeout(stageTimer);
      clearChapterHint(menu);
      menu.querySelectorAll(".nav-stage-entry.is-open").forEach((entry) => entry.classList.remove("is-open"));
      menu.querySelectorAll("[data-stage-toggle]").forEach((button) => button.setAttribute("aria-expanded", "false"));
    }

    function openStage(entry) {
      closeStages();
      if (!menu.contains(entry)) return;
      entry.classList.add("is-open");
      entry.querySelector("[data-stage-toggle]").setAttribute("aria-expanded", "true");
    }

    function close() {
      clearTimeout(closeTimer);
      menu.classList.remove("is-open");
      menu.querySelectorAll("[aria-expanded]").forEach((button) => button.setAttribute("aria-expanded", "false"));
      closeStages();
    }

    function setOpen(open) {
      if (!open) { close(); return; }
      clearTimeout(closeTimer);
      menu.classList.add("is-open");
      learningButton.setAttribute("aria-expanded", "true");
      menu.querySelector("[data-learning-toggle]").setAttribute("aria-expanded", "true");
    }

    menu.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") { hovering = true; setOpen(true); }
    });
    menu.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") {
        hovering = false;
        clearTimeout(closeTimer);
        clearTimeout(stageTimer);
        closeTimer = setTimeout(close, 1000);
      }
    });
    menu.addEventListener("pointerover", (event) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const entry = event.target.closest(".nav-stage-entry");
      if (entry && entry.contains(event.relatedTarget)) return;
      clearTimeout(stageTimer);
      if (!entry || entry.classList.contains("is-open")) return;
      // Das angezeigte Untermenü bleibt beim diagonalen Mausweg erreichbar.
      // Erst ein kurzes Verweilen auf einer anderen Zeile wechselt den Lernschritt.
      if (menu.querySelector(".nav-stage-entry.is-open")) {
        stageTimer = setTimeout(() => openStage(entry), 200);
      } else {
        openStage(entry);
      }
    });
    menu.addEventListener("focusin", (event) => {
      if (event.target === learningButton && !suppressFocusOpen) setOpen(true);
      const stageButton = event.target.closest(".nav-stage-button");
      if (stageButton) openStage(stageButton.closest(".nav-stage-entry"));
    });
    menu.addEventListener("focusout", (event) => {
      if (!menu.contains(event.relatedTarget)) close();
    });
    menu.addEventListener("click", (event) => {
      if (event.target.closest("[data-learning-toggle]")) {
        setOpen(hovering || !menu.classList.contains("is-open"));
        return;
      }
      const stageToggle = event.target.closest("[data-stage-toggle]");
      if (stageToggle) {
        const entry = stageToggle.closest(".nav-stage-entry");
        if ((hovering && event.detail > 0) || !entry.classList.contains("is-open")) openStage(entry);
        else closeStages();
      }
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest(`#${menu.id}`)) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !menu.classList.contains("is-open")) return;
      close();
      suppressFocusOpen = true;
      learningButton.focus();
      suppressFocusOpen = false;
    });

    return { close, setOpen };
  }

  window.ExcelLabNav = Object.freeze({ renderStageMenu, bindMenu, showChapterLock });
})();
