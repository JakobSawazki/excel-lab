(function () {
  "use strict";

  // Gemeinsamer Ablauf aller eigenen Lernseiten: Zugang, Verständnis-Check,
  // eigene Checks, Lehrkraftbestätigung, Abschluss und XP. Die Seiten
  // l1-1.js bis l4-8.js übergeben nur noch ihre Antworten und Hinweise.
  const KEY = "excelLab.state.v1";
  const NUMBER_WORDS = { 1: "eine", 2: "zwei", 3: "drei", 4: "vier", 5: "fünf", 6: "sechs" };
  const $ = (selector) => document.querySelector(selector);

  // Fehlen die Inhaltsdaten ganz, wurde content.js nicht geladen (Verbindung
  // abgebrochen). Statt einer kommentarlos gesperrten Seite erscheint ein Hinweis.
  function showLoadProblem(id) {
    const prefix = id.replace("-", "");
    let box = $(`#${prefix}-access`);
    if (!box) {
      box = document.createElement("section");
      box.className = "page-shell page-shell-narrow";
      ($("#lesson-main") || document.body).prepend(box);
    }
    box.id = box.id || "lesson-load-problem";
    box.hidden = false;
    box.removeAttribute("aria-labelledby");
    box.setAttribute("role", "alert");
    box.dataset.loadProblem = "";
    box.innerHTML = '<h2>Seite nicht vollständig geladen</h2>'
      + '<p>Ein Teil dieser Seite konnte nicht geladen werden, vermutlich wegen der Verbindung. '
      + 'Dein Lernstand ist davon nicht betroffen.</p>'
      + '<button class="button button-primary" type="button">Seite neu laden</button>';
    box.querySelector("button").addEventListener("click", () => window.location.reload());
    console.error("Excel-Lab: Inhaltsdaten fehlen (content.js nicht geladen).");
  }

  function start(config) {
    const lessons = window.EXCEL_LAB_CONTENT?.lessons || [];
    if (!lessons.length) { showLoadProblem(config.id); return; }
    const index = lessons.findIndex((item) => item.id === config.id);
    if (index < 0) throw new Error(`Excel-Lab: unbekannte Lerneinheit ${config.id}.`);
    const lesson = lessons[index];
    const previous = lessons[index - 1] || null;
    const following = lessons[index + 1] || null;
    const ID = lesson.id;
    const code = lesson.code;
    const points = lesson.points || 100;
    const prefix = ID.replace("-", "");
    const answers = config.answers;
    const hints = config.hints;
    const questionWord = NUMBER_WORDS[Object.keys(answers).length] || String(Object.keys(answers).length);

    const checks = Array.from(document.querySelectorAll("[data-page-check]"));
    const checkWord = NUMBER_WORDS[checks.length] || String(checks.length);
    const form = $(`#${prefix}-mastery-form`);
    const masteryStatus = $(`#${prefix}-mastery-status`);
    const masterySection = $(`#${prefix}-mastery-section`);
    const dev = () => Boolean(window.EXCEL_LAB_DEV?.enabled);
    let state, profile;

    // Stable per-block keys; tasks, optional material, sources and the quiz
    // retain their own checks and are not additional reading obligations.
    const readingBlocks = Array.from(document.querySelectorAll(".lesson-article > .lesson-disclosure"))
      .filter((section) => !section.matches(".task-section, .material-section")
        && section !== masterySection
        && !/Quellen|Optional/i.test(section.querySelector(":scope > summary .section-index")?.textContent || ""))
      .map((section, index) => {
        const summary = section.querySelector(":scope > summary");
        const heading = summary.querySelector("h2, h3");
        const number = summary.querySelector(".section-index")?.textContent.match(/^\s*(\d+)/)?.[1];
        const key = heading?.id || `section-${number || index + 1}`;
        const label = document.createElement("label");
        label.className = "lesson-reading-check";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.dataset.readingBlock = key;
        input.setAttribute("aria-label", `${heading?.textContent || "Informationsblock"}: gelesen und verstanden`);
        label.append(input, document.createTextNode("Gelesen und verstanden"));
        section.querySelector(":scope > .lesson-disclosure-body").append(label);
        const badge = document.createElement("span");
        badge.className = "lesson-reading-badge";
        badge.textContent = "✓ Gelesen";
        badge.hidden = true;
        summary.append(badge);
        return { section, summary, key, input, badge };
      });
    const readingLabel = document.createElement("label");
    readingLabel.className = checks[0]?.closest("label")?.className || "";
    const readingCheck = document.createElement("input");
    readingCheck.type = "checkbox";
    readingCheck.id = "page-reading-check";
    readingCheck.disabled = true;
    readingCheck.setAttribute("aria-describedby", "page-reading-status");
    const readingStatus = document.createElement("span");
    readingStatus.id = "page-reading-status";
    readingStatus.setAttribute("aria-live", "polite");
    readingLabel.append(readingCheck, readingStatus);
    if (readingBlocks.length) checks[0]?.closest("label")?.before(readingLabel);
    let readingProfileId;

    const summaryCard = document.createElement("section");
    summaryCard.className = "lesson-summary-card";
    summaryCard.innerHTML = '<h3>Merkblatt zur Lerneinheit</h3>'
      + '<p>Lade die Zusammenfassung herunter und lies sie vor dem Abschluss.</p>'
      + '<button class="button button-secondary" type="button" data-summary-download>Merkblatt als PDF herunterladen</button>'
      + '<p><a data-summary-preview target="_blank" rel="noopener noreferrer">PDF im Browser ansehen</a></p>'
      + '<label class="completion-check"><input type="checkbox" data-summary-read><span>Ich habe das Merkblatt gelesen.</span></label>'
      + '<p role="status" data-summary-status></p>';
    const summaryUrl = `assets/merkblaetter/${ID}.pdf`;
    const summaryDownload = summaryCard.querySelector("[data-summary-download]");
    const summaryRead = summaryCard.querySelector("[data-summary-read]");
    const summaryStatus = summaryCard.querySelector("[data-summary-status]");
    summaryCard.querySelector("[data-summary-preview]").href = summaryUrl;
    $("#page-complete-button").before(summaryCard);
    let summaryBusy = false;

    function allRead(current) {
      return readingBlocks.every(({ key }) => current.reading[key] === true);
    }

    // Antwortmöglichkeiten bei jedem Seitenaufruf neu mischen. In den Seiten
    // steht die richtige Antwort sonst meist an derselben Stelle (b, c, a).
    form.querySelectorAll(".mastery-question").forEach((question) => {
      const options = Array.from(question.querySelectorAll("label"));
      const feedback = question.querySelector(".mastery-feedback");
      if (options.length < 2 || options.some((option) => option.parentElement !== feedback?.parentElement)) return;
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
      options.forEach((option) => feedback.before(option));
    });

    function refresh() {
      const oldId = profile?.id;
      try { state = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { state = null; }
      profile = Array.isArray(state?.profiles) ? state.profiles.find((item) => item.id === state.currentProfileId) : null;
      if (oldId !== profile?.id) {
        // Antworten gehören zum Profil, mit dem sie ausgewählt wurden.
        for (const item of bonusItems) {
          if (!item.ui) continue;
          item.ui.input.value = "";
          item.ui.feedback.textContent = "";
          delete item.ui.feedback.dataset.result;
        }
        form.reset();
        form.querySelectorAll(".mastery-question").forEach((question) => {
          delete question.dataset.result;
          question.querySelector(".mastery-feedback").textContent = "";
        });
      }
    }

    function unlocked() {
      return dev() || !previous || Boolean(profile?.progress?.[previous.id]?.completed);
    }

    function progress() {
      const saved = profile?.progress?.[ID];
      return {
        completed: Boolean(saved?.completed),
        teacherChecked: Boolean(saved?.teacherChecked),
        masteryPassed: Boolean(saved?.masteryPassed || saved?.completed),
        bonus: Boolean(saved?.bonus),
        bonus2: Boolean(saved?.bonus2),
        summaryDownloaded: saved?.summaryDownloaded === true,
        summaryRead: saved?.summaryDownloaded === true && saved?.summaryRead === true,
        reading: Object.fromEntries(readingBlocks.map(({ key }) => [key,
          saved?.reading && typeof saved.reading === "object"
            ? saved.reading[key] === true : Boolean(saved?.completed)])),
        checks: checks.map((_, i) => Boolean(saved?.checks?.[i]))
      };
    }

    // Freiwillige Vertiefungsaufgaben aus bonus-tasks.js: je Aufgabe ein eigener
    // Abschnitt vor dem Verständnis-Check, Prüfung über einen Kontrollwert,
    // einmalig Bonus-XP. Die erste Aufgabe speichert `bonus`, die zweite `bonus2`.
    const bonusXp = window.EXCEL_LAB_BONUS?.xp || 0;
    const bonusItems = [
      ["bonus", window.EXCEL_LAB_BONUS?.tasks?.[ID], "Bonusaufgabe 1", ""],
      ["bonus2", window.EXCEL_LAB_BONUS?.extra?.[ID], "Bonusaufgabe 2", "-2"]
    ].filter((item) => item[1]).map(([key, task, label, suffix]) => ({ key, task, label, suffix, ui: null }));

    function richText(target, text) {
      String(text).split("`").forEach((part, i) => {
        if (!part) return;
        if (i % 2) { const element = document.createElement("code"); element.textContent = part; target.append(element); }
        else target.append(document.createTextNode(part));
      });
      return target;
    }

    function make(tag, className, text) {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) richText(element, text);
      return element;
    }

    function bonusTable(data) {
      const wrapper = make("div", "l16-table-scroll");
      const table = make("table", "l16-data-table bonus-table");
      if (data.caption) table.append(make("caption", "", data.caption));
      const headRow = document.createElement("tr");
      data.head.forEach((cell) => { const th = make("th", "", cell); th.scope = "col"; headRow.append(th); });
      const head = document.createElement("thead"); head.append(headRow);
      const body = document.createElement("tbody");
      data.rows.forEach((row) => {
        const tr = document.createElement("tr");
        row.forEach((cell, i) => { const element = make(i ? "td" : "th", "", cell); if (!i) element.scope = "row"; tr.append(element); });
        body.append(tr);
      });
      table.append(head, body); wrapper.append(table);
      return wrapper;
    }

    function parseNumber(value) {
      // Deutsche Schreibweise: 1.234,56 €; auch 1234.56 wird angenommen.
      let text = String(value).trim().replace(/[€%\s]|km\/h|l\/100\s*km|Stück/gi, "");
      if (!text) return NaN;
      if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
      else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "");
      return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
    }

    function buildBonus() {
      if (!masterySection) return;
      bonusItems.forEach(buildBonusItem);
    }

    function buildBonusItem(item) {
      const bonusTask = item.task;
      const base = `${prefix}-bonus${item.suffix}`;
      const section = make("details", "lesson-disclosure task-section bonus-section");
      section.id = `${base}-section`;
      const summary = document.createElement("summary");
      const heading = make("h2", "", bonusTask.title);
      heading.id = `${base}-heading`;
      const badge = make("span", "bonus-badge", `+${bonusXp} XP`);
      const icon = make("span", "lesson-disclosure-icon", "+");
      icon.setAttribute("aria-hidden", "true");
      const index = make("span", "section-index", item.label);
      index.append(badge);
      summary.append(index, heading, icon);
      const body = make("div", "lesson-disclosure-body");
      body.append(make("p", "bonus-intro", `Freiwillig und zusätzlich: Diese Aufgabe bringt einmalig ${bonusXp} Bonus-XP. Für den Abschluss von ${code} ist sie nicht nötig.`));
      body.append(make("p", "bonus-workbook", `Füge in deiner Arbeitsmappe ${code}.xlsx unten mit + ein neues Tabellenblatt ein. Nenne es „${item.label}“, bearbeite die Aufgabe dort und speichere dieselbe Arbeitsmappe.`));
      body.append(make("p", "", bonusTask.situation));
      if (bonusTask.table) body.append(bonusTable(bonusTask.table));
      if (bonusTask.table2) body.append(bonusTable(bonusTask.table2));
      const steps = make("ol", "instruction-list");
      bonusTask.steps.forEach((step, i) => {
        const entry = document.createElement("li");
        const text = document.createElement("div");
        text.append(make("p", "", step));
        entry.append(make("span", "", String(i + 1)), text);
        steps.append(entry);
      });
      body.append(steps);
      const bonusForm = make("form", "bonus-form");
      bonusForm.noValidate = true;
      const label = make("label", "bonus-label");
      label.htmlFor = `${base}-input`;
      label.append(make("strong", "", "Dein Kontrollwert"), make("span", "", bonusTask.question));
      const row = make("div", "bonus-row");
      const input = document.createElement("input");
      input.id = `${base}-input`;
      input.type = "text";
      input.inputMode = "decimal";
      input.autocomplete = "off";
      input.placeholder = "z. B. 12,50";
      input.setAttribute("aria-describedby", `${base}-feedback`);
      const button = make("button", "button button-primary", "Kontrollwert prüfen");
      button.type = "submit";
      row.append(input);
      if (bonusTask.unit) row.append(make("span", "bonus-unit", bonusTask.unit));
      row.append(button);
      const feedback = make("p", "bonus-feedback");
      feedback.id = `${base}-feedback`;
      feedback.setAttribute("role", "status");
      bonusForm.append(label, row, feedback);
      body.append(bonusForm);
      section.append(summary, body);
      masterySection.before(section);
      item.ui = { section, input, button, feedback, badge };

      bonusForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const oldProfileId = profile?.id;
        refresh();
        if (!unlocked() || !profile || oldProfileId !== profile.id || dev() || progress()[item.key]) { render(); return; }
        const value = parseNumber(input.value);
        if (Number.isNaN(value)) {
          feedback.dataset.result = "incorrect";
          feedback.textContent = "Gib eine Zahl ein, zum Beispiel 12,50.";
          return;
        }
        if (Math.abs(value - bonusTask.answer) > (bonusTask.tolerance ?? 0.005)) {
          feedback.dataset.result = "incorrect";
          feedback.textContent = `Noch nicht richtig. ${bonusTask.hint}`;
          return;
        }
        const next = progress();
        next[item.key] = true;
        const saved = save(next);
        render();
        if (saved) toast(`Bonusaufgabe gelöst: +${bonusXp} XP.`);
      });
    }

    // Vorgabe Jakob (16.10.2026): Lernende sichern ihren Stand selbst als Datei.
    const SAVE_HINT = "Jetzt über das Disketten-Symbol speichern.";
    function toast(message, duration = 4500) {
      const element = document.createElement("div");
      element.className = "toast";
      element.textContent = message;
      $("#toast-region").append(element);
      setTimeout(() => element.remove(), duration);
    }

    function persist() {
      try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
      catch {
        toast("Speichern im Browser nicht möglich. Prüfe die Browsereinstellungen, bevor du weiterarbeitest.");
        refresh();
        return false;
      }
    }

    function save(next) {
      if (dev() || !profile) return false;
      profile.progress = profile.progress && typeof profile.progress === "object" ? profile.progress : {};
      // Eine Rücknahme ändert nur diese Einheit. Die Folgeeinheit ist gesperrt,
      // solange diese offen ist; ihre Abschlüsse, Checks und XP bleiben erhalten.
      profile.progress[ID] = next;
      profile.updatedAt = new Date().toISOString();
      return persist();
    }

    function render() {
      const open = unlocked();
      const current = progress();
      const editable = open && Boolean(profile) && !dev();
      const read = allRead(current);
      const count = current.checks.filter(Boolean).length + Number(current.teacherChecked) + Number(current.masteryPassed)
        + Number(readingBlocks.length > 0 && read) + Number(current.summaryRead);
      const percent = open ? current.completed ? 100 : Math.round(count / (checks.length + 4 + Number(readingBlocks.length > 0)) * 100) : 0;
      summaryDownload.disabled = summaryBusy;
      summaryRead.checked = current.summaryRead;
      summaryRead.disabled = !editable || !current.summaryDownloaded || current.completed;
      readingCheck.checked = read;
      const readCount = readingBlocks.filter(({ key }) => current.reading[key]).length;
      readingStatus.textContent = read ? "Gelesen · alle Informationsblöcke bestätigt" : `Gelesen · ${readCount} von ${readingBlocks.length} Informationsblöcken`;
      readingBlocks.forEach(({ input, key, badge }) => {
        input.checked = current.reading[key];
        input.disabled = !editable;
        badge.hidden = !current.reading[key];
      });
      if (readingProfileId !== profile?.id) {
        readingProfileId = profile?.id;
        const firstUnread = readingBlocks.find(({ key }) => !current.reading[key]);
        readingBlocks.forEach((block) => { block.section.open = block === firstUnread; });
      }
      // Ohne gespeicherten Lernstand gilt wie auf der Startseite die Vorgabe des Geräts.
      const light = state ? state.theme === "light" : window.matchMedia("(prefers-color-scheme: light)").matches;
      document.documentElement.dataset.theme = light ? "light" : "dark";
      $("meta[name='theme-color']").content = light ? "#f4f7f4" : "#0b1422";

      const content = $(`#${prefix}-content`);
      const access = $(`#${prefix}-access`);
      const accessMessage = $(`#${prefix}-access-message`);
      if (content) content.hidden = !open;
      if (access) access.hidden = open;
      if (accessMessage && previous) {
        accessMessage.textContent = profile
          ? `Schließe ${previous.code} mit allen eigenen Checks und der Lehrkraftbestätigung ab. Danach kannst du hier weiterlernen.`
          : `Lege auf der Startseite dein Lernprofil an und schließe ${previous.code} ab.`;
      }

      $("#lesson-profile-name").textContent = profile ? `${profile.name} · ${profile.className}` : "Profil anlegen";
      $("#lesson-profile-avatar").textContent = String(profile?.name || "?").split(/[.\s]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
      $("#lesson-score-ring").style.setProperty("--progress", percent);
      $("#lesson-page-percent").textContent = `${percent}%`;
      $("#lesson-page-status").textContent = !open ? "Noch gesperrt" : current.completed ? "Abgeschlossen" : count ? "In Arbeit" : "Noch nicht begonnen";
      const bonusSolved = bonusItems.filter((item) => current[item.key]).length;
      $("#lesson-points-status").textContent = `${open && current.completed ? points : 0} von ${points} XP${bonusSolved ? ` · Bonus +${bonusSolved * bonusXp} XP` : ""}`;
      // Einzelheiten zum Fortschritt im Fenster am Balken der Pfadleiste (Klick).
      const pop = document.querySelector("#lesson-progress-pop");
      if (pop) {
        const rows = [
          ["Status", $("#lesson-page-status").textContent, current.completed],
          ["Gelesen", `${readCount} von ${readingBlocks.length}`, read],
          ["Eigene Arbeitsschritte", `${current.checks.filter(Boolean).length} von ${checks.length}`, current.checks.every(Boolean)],
          ["Verständnis-Check", current.masteryPassed ? "bestanden" : "noch offen", current.masteryPassed],
          ["Merkblatt", current.summaryRead ? "gelesen" : "noch offen", current.summaryRead],
          ["Lehrkraft", current.teacherChecked ? "bestätigt" : "noch offen", current.teacherChecked],
          ["XP", `${open && current.completed ? points : 0} von ${points}`, current.completed]
        ];
        if (bonusItems.length) rows.push(["Bonusaufgaben", `${bonusSolved} von ${bonusItems.length} (+${bonusSolved * bonusXp} XP)`, bonusSolved === bonusItems.length]);
        pop.replaceChildren(...[Object.assign(document.createElement("strong"), { textContent: `Fortschritt ${code} · ${percent} %` }),
          ...rows.map(([label, value, done]) => {
            const row = document.createElement("p");
            row.className = done ? "is-done" : "";
            row.append(Object.assign(document.createElement("span"), { textContent: label }), Object.assign(document.createElement("b"), { textContent: value }));
            return row;
          })]);
      }
      for (const item of bonusItems) {
        if (!item.ui) continue;
        const solved = current[item.key];
        item.ui.input.disabled = !editable || solved;
        item.ui.button.disabled = !editable || solved;
        item.ui.button.hidden = solved;
        item.ui.section.classList.toggle("is-solved", solved);
        item.ui.badge.textContent = solved ? `✓ +${bonusXp} XP` : `+${bonusXp} XP`;
        if (solved) {
          item.ui.feedback.dataset.result = "correct";
          item.ui.feedback.textContent = `Richtig – ${bonusXp} Bonus-XP wurden gutgeschrieben.`;
          item.ui.input.value = String(item.task.answer).replace(".", ",");
        } else if (item.ui.feedback.dataset.result === "correct") {
          delete item.ui.feedback.dataset.result;
          item.ui.feedback.textContent = "";
          item.ui.input.value = "";
        }
      }

      checks.forEach((element, i) => { element.checked = current.checks[i]; element.disabled = !editable; });
      $("#page-teacher-check").checked = current.teacherChecked;
      $("#page-teacher-check").disabled = !editable;
      form.querySelectorAll("input, button").forEach((element) => { element.disabled = !editable || current.masteryPassed; });
      form.querySelectorAll(".mastery-question, button[type='submit']").forEach((element) => { element.hidden = current.masteryPassed; });
      masteryStatus.classList.toggle("is-passed", current.masteryPassed);
      masteryStatus.textContent = current.masteryPassed
        ? "Verständnis-Check bestanden. Prüfe die Aufgabenblätter in deiner Arbeitsmappe und besprich sie mit der Lehrkraft."
        : `Noch nicht bestanden. Für den Abschluss müssen alle ${questionWord} Antworten stimmen.`;

      const button = $("#page-complete-button");
      button.disabled = !open || dev();
      button.textContent = !profile && !previous ? "Zuerst Lernprofil anlegen" : current.completed ? `✓ ${code} wieder öffnen` : `${code} abschließen`;
      button.classList.toggle("button-primary", !current.completed);
      button.classList.toggle("button-secondary", current.completed);
      $("#page-completion-note").textContent = !profile && !previous
        ? "Lege auf der Startseite zuerst dein Lernprofil mit Account und Klassenbezeichnung an."
        : current.completed
          ? following
            ? `${points} XP wurden gutgeschrieben. Beim Wiederöffnen ist ${following.code} gesperrt, bis du ${code} wieder abgeschlossen hast. Dort Erreichtes bleibt erhalten.`
            : `${points} XP wurden gutgeschrieben. Du hast die letzte Einheit bearbeitet. Sichere deinen Lernstand über das Profilmenü.`
          : `Informationsblöcke lesen, Verständnis-Check bestehen, alle ${checkWord} eigenen Checks und die Lehrkraftbestätigung abhaken sowie das Merkblatt herunterladen und lesen. Erst der Abschluss schreibt ${points} XP gut.`;

      const nextLink = $("#next-lesson-link");
      const ready = open && (current.completed || dev());
      nextLink.classList.toggle("is-disabled", !ready);
      nextLink.setAttribute("aria-disabled", String(!ready));
      nextLink.tabIndex = ready ? 0 : -1;
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const oldProfileId = profile?.id;
      refresh();
      if (!unlocked() || !profile || oldProfileId !== profile.id || progress().masteryPassed || dev()) { render(); return; }
      let allCorrect = true;
      for (const [name, answer] of Object.entries(answers)) {
        const question = form.querySelector(`[data-mastery-question="${name}"]`);
        const selected = question.querySelector("input:checked")?.value;
        const correct = selected === answer;
        question.dataset.result = correct ? "correct" : "incorrect";
        question.querySelector(".mastery-feedback").textContent = correct ? "Richtig." : selected ? hints[name] : "Wähle eine Antwort.";
        allCorrect = allCorrect && correct;
      }
      if (!allCorrect) {
        masteryStatus.textContent = "Noch nicht bestanden. Lies die Hinweise und versuche es erneut.";
        form.querySelector('.mastery-question[data-result="incorrect"]')?.scrollIntoView({ block: "nearest" });
        return;
      }
      const next = progress();
      next.masteryPassed = true;
      const saved = save(next);
      render();
      if (saved) toast("Verständnis-Check bestanden. Zeige nun deine Arbeitsmappe der Lehrkraft.");
    });

    document.addEventListener("change", (event) => {
      if (!event.target.matches("[data-page-check], #page-teacher-check, [data-reading-block]") || dev()) return;
      const oldProfileId = profile?.id;
      refresh();
      if (!unlocked() || !profile || oldProfileId !== profile.id) { render(); return; }
      const next = progress();
      const readingBlock = readingBlocks.find(({ input }) => input === event.target);
      if (readingBlock) next.reading[readingBlock.key] = event.target.checked;
      else if (event.target.id === "page-teacher-check") next.teacherChecked = event.target.checked;
      else next.checks[Number(event.target.dataset.pageCheck)] = event.target.checked;
      const revoked = next.completed && (!next.teacherChecked || !next.checks.every(Boolean) || !allRead(next));
      if (revoked) next.completed = false;
      const saved = save(next);
      render();
      if (saved && readingBlock && event.target.checked) {
        readingBlock.section.open = false;
        const followingBlock = readingBlocks.slice(readingBlocks.indexOf(readingBlock) + 1)
          .find(({ key }) => !next.reading[key]) || readingBlocks.find(({ key }) => !next.reading[key]);
        if (followingBlock) {
          followingBlock.section.open = true;
          followingBlock.summary.focus({ preventScroll: true });
          followingBlock.summary.scrollIntoView({ block: "nearest", behavior: "instant" });
        } else {
          const task = document.querySelector(".lesson-article > .task-section");
          if (task) {
            task.open = true;
            const summary = task.querySelector(":scope > summary");
            summary?.focus({ preventScroll: true });
            summary?.scrollIntoView({ block: "nearest", behavior: "instant" });
          }
          toast("Alle Informationsblöcke gelesen. Weiter mit deiner Aufgabe.");
        }
      }
      if (saved && revoked) {
        toast(following
          ? `Abschluss zurückgenommen. ${following.code} ist wieder gesperrt.`
          : "Abschluss zurückgenommen. Deine übrigen Einheiten bleiben unverändert.");
      }
    });

    summaryDownload.addEventListener("click", async () => {
      refresh();
      const startedWith = profile?.id;
      summaryBusy = true;
      summaryStatus.textContent = "PDF wird geladen …";
      render();
      try {
        const response = await fetch(summaryUrl);
        if (!response.ok) throw new Error("PDF konnte nicht geladen werden");
        const pdf = await response.blob();
        if (await pdf.slice(0, 5).text() !== "%PDF-") throw new Error("Ungültige PDF");
        const url = URL.createObjectURL(pdf);
        const link = document.createElement("a");
        link.href = url;
        link.download = `Excel-Lab-${code}-Merkblatt.pdf`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        refresh();
        if (profile && profile.id === startedWith && unlocked() && !dev()) {
          const next = progress();
          next.summaryDownloaded = true;
          summaryStatus.textContent = save(next)
            ? "Download gestartet. Bestätige nach dem Lesen das Kästchen."
            : "Download gestartet. Der Lernstand konnte nicht gespeichert werden.";
        } else {
          summaryStatus.textContent = "Download gestartet.";
        }
      } catch {
        summaryStatus.textContent = "PDF konnte nicht geladen werden. Versuche den Download erneut.";
      } finally {
        summaryBusy = false;
        render();
      }
    });

    summaryRead.addEventListener("change", () => {
      const startedWith = profile?.id;
      refresh();
      const next = progress();
      if (profile && profile.id === startedWith && unlocked() && !dev() && next.summaryDownloaded && !next.completed) {
        next.summaryRead = summaryRead.checked;
        save(next);
        summaryStatus.textContent = next.summaryRead ? "Lesebestätigung gespeichert." : "";
      }
      render();
    });

    $("#page-complete-button").addEventListener("click", () => {
      if (dev()) return;
      const oldProfileId = profile?.id;
      refresh();
      if (!unlocked() || oldProfileId !== profile?.id) { render(); return; }
      if (!profile) { window.location.href = "index.html#uebersicht"; return; }
      const next = progress();
      if (!next.completed && !allRead(next)) {
        const block = readingBlocks.find(({ key }) => !next.reading[key]);
        block.section.open = true;
        block.summary.focus({ preventScroll: true });
        block.summary.scrollIntoView({ block: "start", behavior: "instant" });
        toast("Lies die Informationsblöcke und bestätige jeweils: Gelesen und verstanden.");
        return;
      }
      if (!next.completed && !next.masteryPassed) {
        masterySection.open = true;
        masterySection.scrollIntoView({ block: "start", behavior: "smooth" });
        toast("Bestehe zuerst den Verständnis-Check.");
        return;
      }
      if (!next.completed && !next.checks.every(Boolean)) { toast(`Hake zuerst alle ${checkWord} eigenen Arbeitsschritte ab.`); return; }
      if (!next.completed && !next.teacherChecked) { toast("Die Bestätigung durch die Lehrkraft fehlt noch."); return; }
      if (!next.completed && !next.summaryRead) {
        (next.summaryDownloaded ? summaryRead : summaryDownload).focus();
        toast("Lade das Merkblatt herunter und bestätige, dass du es gelesen hast.");
        return;
      }
      next.completed = !next.completed;
      // Beim Abschluss kommt einmalig eine Zeile mit 5 EP in die Tabelle des Profils.
      const nagold = window.EXCEL_LAB_NAGOLD;
      const now = new Date();
      const nagoldAdded = Boolean(next.completed && !dev() && profile && nagold
        && nagold.addLessonEntry(profile, lesson, nagold.today(now), nagold.clock(now)));
      const saved = save(next);
      render();
      if (!saved) return;
      if (next.completed) {
        // Kurz halten (Vorgabe Jakob): Ergebnis und ein Schritt; die nächste Einheit zeigt die Navigation.
        toast(`${code} geschafft: +${points} XP${nagoldAdded ? `, +${nagold.maxPoints} EP` : ""}. ${SAVE_HINT}`, 7000);
      } else {
        toast(following ? `${code} ist wieder offen. ${following.code} ist wieder gesperrt.` : `${code} ist wieder offen.`);
      }
    });

    $("#next-lesson-link").addEventListener("click", (event) => {
      refresh();
      if (!dev() && (!unlocked() || !progress().completed)) {
        event.preventDefault();
        render();
        toast(`Schließe zuerst ${code} ab.`);
      }
    });

    $("#lesson-theme-toggle").addEventListener("click", () => {
      refresh();
      if (!state) {
        // Einen vorhandenen, aber nicht lesbaren Lernstand nicht überschreiben;
        // die Startseite legt dafür zuerst eine Rettungskopie an.
        let stored = null;
        try { stored = localStorage.getItem(KEY); } catch { /* gesperrter Speicher */ }
        if (stored) { toast("Der Lernstand ist nicht lesbar. Öffne die Startseite und lade deine Speicherdatei."); return; }
        state = { version: 1, theme: document.documentElement.dataset.theme === "light" ? "light" : "dark", currentProfileId: null, profiles: [] };
      }
      state.theme = state.theme === "light" ? "dark" : "light";
      persist();
      render();
    });

    window.addEventListener("storage", (event) => { if (event.key === KEY || event.key === null) { refresh(); render(); } });
    window.addEventListener("pageshow", () => { refresh(); render(); });
    window.addEventListener("excel-lab-dev-change", () => { refresh(); render(); });
    buildBonus();
    refresh();
    render();
  }

  window.ExcelLabLesson = Object.freeze({ start });
})();
