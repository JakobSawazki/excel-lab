(function () {
  "use strict";

  const core = window.ExcelLabSave;
  const content = window.EXCEL_LAB_CONTENT;
  if (!core || !content) return;

  const key = "excelLab.state.v1";
  const limits = core.NOTEBOOK_LIMITS;
  const presets = (choices, attribute, symbol = "") => Object.entries(choices).map(([id, label]) =>
    `<button class="notebook-preset" type="button" data-note-${attribute}="${id}" aria-label="${label}" title="${label}" aria-pressed="false"><span aria-hidden="true">${symbol}</span></button>`).join("");
  const colors = { ink: "Dunkelgrün", green: "Grün", blue: "Blau", purple: "Violett", red: "Rot", orange: "Orange" };
  const sizes = { fine: "Dünn", normal: "Mittel", bold: "Dick" };
  const titles = new Map([
    ["personal", "Persönliche Notizen"],
    ...content.stages.map(stage => [`l${stage.id}`, `${stage.code} · ${stage.title}`]),
    ...content.lessons.map(lesson => [lesson.id, `${lesson.code} · ${lesson.title}`])
  ]);
  const dialog = document.createElement("dialog");
  dialog.id = "notebook-dialog";
  dialog.className = "dialog notebook-dialog";
  dialog.setAttribute("aria-labelledby", "notebook-heading");
  dialog.innerHTML = `
      <header class="notebook-header">
        <h2 id="notebook-heading">Notizbuch</h2>
        <select class="notebook-pages" data-notebook-pages aria-label="Seite"></select>
        <button class="dialog-close" type="button" data-notebook-close aria-label="Notizbuch schließen" title="Notizbuch schließen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        <p role="status"></p>
        <button class="text-button" type="button" data-notebook-discard hidden>Ohne Speichern schließen</button>
      </header>
      <fieldset class="notebook-fields">
        <label for="notebook-text">Notizen</label>
        <div class="notebook-text-options">
          <div class="notebook-palette" role="group" aria-label="Schriftfarbe">
            <span>Schriftfarbe</span>
            <div>${presets(core.NOTEBOOK_TEXT_STYLES.textColor, "ink", "A")}</div>
          </div>
          <div class="notebook-palette" role="group" aria-label="Hintergrund">
            <span>Hintergrund</span>
            <div>${presets(core.NOTEBOOK_TEXT_STYLES.background, "paper")}</div>
          </div>
        </div>
        <textarea id="notebook-text" rows="5" maxlength="${limits.text}" placeholder="Schreibe deine Gedanken oder Fragen auf …"></textarea>
        <strong>Skizze</strong>
        <div class="notebook-tools" role="group" aria-label="Stiftfarben und Zeichenwerkzeuge">
          ${Object.entries(colors).map(([id, label]) =>
            `<button class="notebook-color" type="button" data-ink="${id}" aria-label="${label}" title="${label}" aria-pressed="false" style="--ink:${core.NOTEBOOK_COLORS[id]}"></button>`).join("")}
          <span class="notebook-pen-sizes" role="group" aria-label="Strichstärke">
            ${Object.entries(sizes).map(([id, label], index) =>
              `<button class="notebook-history-button" type="button" data-pen-size="${id}" aria-label="${label}" title="${label}" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="${3 + index * 2}"/></svg></button>`).join("")}
          </span>
          <button class="notebook-history-button" type="button" data-sketch-erase aria-label="Radierer" title="Radierer" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21H7Zm-2-10 9 9m-1 1h8"/></svg></button>
          <span class="notebook-history">
            <button class="notebook-history-button" type="button" data-notebook-undo aria-label="Strich rückgängig machen" title="Strich rückgängig machen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-2"/></svg></button>
            <button class="notebook-history-button" type="button" data-notebook-redo aria-label="Strich wiederherstellen" title="Strich wiederherstellen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h2"/></svg></button>
          </span>
        </div>
        <canvas width="${limits.width}" height="${limits.height}" aria-label="Zeichenfläche für Skizzen">Zeichenfläche für Skizzen</canvas>
      </fieldset>`;
  document.body.append(dialog);

  const find = selector => dialog.querySelector(selector);
  const pad = find("canvas");
  const pen = pad.getContext("2d");
  if (!pen) return;
  const notes = find("textarea");
  const inkButtons = [...dialog.querySelectorAll("button[data-note-ink]")];
  const paperButtons = [...dialog.querySelectorAll("button[data-note-paper]")];
  const fields = find("fieldset");
  const pages = find("[data-notebook-pages]");
  const undoButton = find("[data-notebook-undo]");
  const redoButton = find("[data-notebook-redo]");
  const eraserButton = find("[data-sketch-erase]");
  const discardButton = find("[data-notebook-discard]");
  const status = find("[role='status']");
  let notebookId, opener, ownerId, saved, strokes, undone, color, size, erasing, pointerId;

  function readState() {
    const state = JSON.parse(localStorage.getItem(key) || "null");
    if (state?.version !== 1 || !Array.isArray(state.profiles)) return {};
    return { state, profile: state.profiles.find(item => item?.id === state.currentProfileId) };
  }

  function snapshot() {
    const { noteInk, notePaper } = notes.dataset;
    return {
      text: notes.value, strokes,
      ...(noteInk !== "standard" ? { textColor: noteInk } : {}),
      ...(notePaper !== "standard" ? { background: notePaper } : {})
    };
  }

  function styleNotes(ink, paper) {
    notes.dataset.noteInk = ink;
    notes.dataset.notePaper = paper;
    inkButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.noteInk === ink)));
    paperButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.notePaper === paper)));
  }

  function dirty() {
    return dialog.open && Boolean(ownerId) && JSON.stringify(snapshot()) !== saved;
  }

  function updateControls() {
    pages.disabled = !ownerId || pointerId !== undefined;
    undoButton.disabled = !strokes.length || pointerId !== undefined;
    redoButton.disabled = !undone.length || pointerId !== undefined;
  }

  function paint() {
    pen.clearRect(0, 0, pad.width, pad.height);
    pen.lineCap = "round";
    pen.lineJoin = "round";
    for (const stroke of strokes) {
      const [[x, y], ...rest] = stroke.points;
      pen.globalCompositeOperation = stroke.color === "erase" ? "destination-out" : "source-over";
      pen.lineWidth = stroke.color === "erase" ? 26 : core.NOTEBOOK_SIZES[stroke.size || "normal"];
      pen.strokeStyle = pen.fillStyle = core.NOTEBOOK_COLORS[stroke.color] || "#000";
      pen.beginPath();
      if (!rest.length) {
        pen.arc(x, y, pen.lineWidth / 2, 0, Math.PI * 2);
        pen.fill();
        continue;
      }
      pen.moveTo(x, y);
      for (const [px, py] of rest) pen.lineTo(px, py);
      pen.stroke();
    }
    pen.globalCompositeOperation = "source-over";
  }

  function updatePen() {
    dialog.querySelectorAll("[data-ink]").forEach(button =>
      button.setAttribute("aria-pressed", String(!erasing && button.dataset.ink === color)));
    dialog.querySelectorAll("[data-pen-size]").forEach(button =>
      button.setAttribute("aria-pressed", String(!erasing && button.dataset.penSize === size)));
    eraserButton.setAttribute("aria-pressed", String(erasing));
    pad.classList.toggle("is-erasing", erasing);
  }

  function loadPage(id, profile) {
    notebookId = id;
    const entry = core.normalizeNotebook(profile?.notebooks?.[id]);
    saved = JSON.stringify(entry);
    strokes = entry.strokes;
    undone = [];
    notes.value = entry.text;
    styleNotes(entry.textColor || "standard", entry.background || "standard");
    updatePages(profile);
    paint();
    updateControls();
  }

  function updatePages(profile) {
    const options = [];
    for (const [id, title] of titles) {
      const stored = profile?.notebooks?.[id];
      const entry = stored && core.normalizeNotebook(stored);
      if (id === "personal" || id === notebookId || entry?.text.trim() || entry?.strokes.some(stroke => stroke.color !== "erase")) {
        options.push(new Option(title, id));
      }
    }
    pages.replaceChildren(...options);
    pages.value = notebookId;
  }

  function open(trigger) {
    opener = trigger;
    let profile;
    let unavailable = false;
    try { ({ profile } = readState()); } catch { unavailable = true; }
    ownerId = profile?.id;
    fields.disabled = !ownerId;
    status.textContent = unavailable ? "Der Lernstand konnte nicht gelesen werden."
      : ownerId ? "" : "Lege auf der Startseite ein Lernprofil an, um dein Notizbuch zu verwenden.";
    discardButton.hidden = true;
    pointerId = undefined;
    color = "ink";
    size = "normal";
    erasing = false;
    updatePen();
    loadPage(trigger.dataset.notebook, profile);
    dialog.showModal();
    fields.scrollTop = 0;
    (ownerId ? notes : find("[data-notebook-close]")).focus({ preventScroll: true });
  }

  function save(currentState) {
    if (!dirty()) return true;
    try {
      const { state, profile } = currentState || readState();
      if (!profile || profile.id !== ownerId) {
        status.textContent = "Das Lernprofil hat gewechselt. Wähle dein ursprüngliches Profil, bevor du speicherst.";
        return false;
      }
      if (JSON.stringify(core.normalizeNotebook(profile.notebooks?.[notebookId])) !== saved) {
        status.textContent = "Dieses Notizbuch wurde inzwischen geändert. Kopiere bei Bedarf deinen Text, bevor du es neu öffnest.";
        return false;
      }
      const entry = core.normalizeNotebook(snapshot());
      profile.notebooks = { ...profile.notebooks };
      if (entry.text || entry.strokes.length || entry.textColor || entry.background) profile.notebooks[notebookId] = entry;
      else delete profile.notebooks[notebookId];
      if (!Object.keys(profile.notebooks).length) delete profile.notebooks;
      profile.updatedAt = new Date().toISOString();
      localStorage.setItem(key, JSON.stringify(state));
      saved = JSON.stringify(entry);
      window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
      return true;
    } catch {
      status.textContent = "Speichern fehlgeschlagen. Deine Einträge sind noch hier. Versuche es erneut.";
      return false;
    }
  }

  pages.addEventListener("change", () => {
    const target = pages.value;
    if (pointerId !== undefined || !titles.has(target) || target === notebookId) {
      pages.value = notebookId;
      return;
    }
    let current;
    try { current = readState(); } catch { current = {}; }
    if (current.profile?.id !== ownerId || !ownerId) {
      status.textContent = "Das Lernprofil ist nicht verfügbar oder hat gewechselt. Deine Eingaben stehen weiter auf dieser Seite.";
      pages.value = notebookId;
      return;
    }
    if (!save(current)) {
      pages.value = notebookId;
      return;
    }
    loadPage(target, current.profile);
    fields.scrollTop = 0;
    discardButton.hidden = true;
    status.textContent = "";
  });
  inkButtons.forEach(button => button.addEventListener("click", () => styleNotes(button.dataset.noteInk, notes.dataset.notePaper)));
  paperButtons.forEach(button => button.addEventListener("click", () => styleNotes(notes.dataset.noteInk, button.dataset.notePaper)));

  function close() {
    if (pointerId !== undefined) {
      const activePointer = pointerId;
      pointerId = undefined;
      if (pad.hasPointerCapture(activePointer)) pad.releasePointerCapture(activePointer);
      updateControls();
    }
    if (save()) dialog.close();
    else discardButton.hidden = false;
  }

  function point(event) {
    const bounds = pad.getBoundingClientRect();
    const axis = (value, origin, range, size) =>
      Math.min(size, Math.max(0, Math.round((value - origin) * size / range)));
    return [axis(event.clientX, bounds.left, bounds.width, pad.width),
      axis(event.clientY, bounds.top, bounds.height, pad.height)];
  }

  function extend(event) {
    const stroke = strokes.at(-1);
    const [x, y] = point(event);
    const [previousX, previousY] = stroke.points.at(-1);
    if (Math.hypot(x - previousX, y - previousY) < 2) return;
    if (stroke.points.length >= limits.points) {
      const last = stroke.points.at(-1);
      stroke.points = stroke.points.filter((_, index) => index % 2 === 0);
      stroke.points.push(last);
    }
    stroke.points.push([x, y]);
    paint();
  }

  pad.addEventListener("pointerdown", event => {
    if (!ownerId || pointerId !== undefined || event.button !== 0) return;
    if (strokes.length >= limits.strokes) {
      status.textContent = "Die Skizze ist voll. Entferne einen Strich, um weiterzuzeichnen.";
      return;
    }
    event.preventDefault();
    pointerId = event.pointerId;
    pad.setPointerCapture(pointerId);
    strokes.push({ color: erasing ? "erase" : color, points: [point(event)],
      ...(!erasing && size !== "normal" ? { size } : {}) });
    undone.length = 0;
    paint();
    updateControls();
  });
  pad.addEventListener("pointermove", event => {
    if (event.pointerId === pointerId) extend(event);
  });
  pad.addEventListener("pointerup", event => {
    if (event.pointerId === pointerId) extend(event);
  });
  function finishStroke(event) {
    if (event.pointerId !== pointerId) return;
    pointerId = undefined;
    updateControls();
  }
  pad.addEventListener("pointerup", finishStroke);
  pad.addEventListener("pointercancel", finishStroke);
  pad.addEventListener("lostpointercapture", finishStroke);

  undoButton.addEventListener("click", () => {
    undone.push(strokes.pop());
    paint();
    updateControls();
  });
  redoButton.addEventListener("click", () => {
    strokes.push(undone.pop());
    paint();
    updateControls();
  });
  dialog.querySelectorAll("[data-ink]").forEach(button => button.addEventListener("click", () => {
    color = button.dataset.ink;
    erasing = false;
    updatePen();
  }));
  dialog.querySelectorAll("[data-pen-size]").forEach(button => button.addEventListener("click", () => {
    size = button.dataset.penSize;
    erasing = false;
    updatePen();
  }));
  eraserButton.addEventListener("click", () => {
    erasing = !erasing;
    updatePen();
  });
  discardButton.addEventListener("click", () => {
    if (window.confirm("Ungespeicherte Änderungen verwerfen?")) dialog.close();
  });
  find("[data-notebook-close]").addEventListener("click", close);
  dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
  dialog.addEventListener("close", () => {
    opener.focus({ preventScroll: true });
  });
  window.addEventListener("beforeunload", event => {
    if (!dirty()) return;
    event.preventDefault();
    event.returnValue = true;
  });

  document.addEventListener("click", event => {
    const trigger = event.target.closest("[data-notebook]");
    if (trigger && titles.has(trigger.dataset.notebook) && !dialog.open) open(trigger);
  });

  document.addEventListener("DOMContentLoaded", () => {
    const optionsButton = document.querySelector("#options-button");
    if (!optionsButton) return;
    const button = document.createElement("button");
    button.id = "personal-notebook-button";
    button.className = "icon-button personal-notebook-button";
    button.type = "button";
    button.dataset.notebook = "personal";
    button.setAttribute("aria-label", "Persönliches Notizbuch öffnen");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", dialog.id);
    button.title = "Persönliches Notizbuch öffnen";
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="6" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M4 7h3m-3 5h3m-3 5h3"/><circle cx="14.5" cy="10" r="1.6"/><path d="M11.5 16a3 3 0 0 1 6 0"/></svg>';
    optionsButton.after(button);
  }, { once: true });
})();
