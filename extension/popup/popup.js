(() => {
  const Storage = globalThis.TwitchListsStorage;

  let selectedColor = Storage.PRESET_COLORS[0];
  let currentState = null;
  let draggedListId = null;

  const createForm = document.getElementById("create-list-form");
  const newListNameInput = document.getElementById("new-list-name");
  const createSwatches = document.getElementById("create-swatches");
  const listsContainer = document.getElementById("lists-container");
  const listsCount = document.getElementById("lists-count");
  const optHideDuplicates = document.getElementById("opt-hide-duplicates");
  const optSortLive = document.getElementById("opt-sort-live");
  const optShowOffline = document.getElementById("opt-show-offline");
  const btnExport = document.getElementById("btn-export");
  const inputImport = document.getElementById("input-import");
  const statusMsg = document.getElementById("status-msg");

  function setStatus(msg, isError = false) {
    statusMsg.textContent = msg;
    statusMsg.classList.toggle("status-msg--error", isError);
    if (msg) {
      setTimeout(() => {
        if (statusMsg.textContent === msg) statusMsg.textContent = "";
      }, 3500);
    }
  }

  function renderSwatches() {
    createSwatches.textContent = "";
    Storage.PRESET_COLORS.forEach((color) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `swatch${color === selectedColor ? " swatch--active" : ""}`;
      btn.style.backgroundColor = color;
      btn.title = color;
      btn.addEventListener("click", () => {
        selectedColor = color;
        renderSwatches();
      });
      createSwatches.appendChild(btn);
    });
  }

  function renderLists(state) {
    listsCount.textContent = String(state.lists.length);
    listsContainer.textContent = "";

    if (state.lists.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-lists";
      empty.textContent = "Create your first list above, or click 'Add to List' on any Twitch channel.";
      listsContainer.appendChild(empty);
      return;
    }

    state.lists.forEach((list, idx) => {
      const card = document.createElement("div");
      card.className = "list-card";
      card.draggable = true;
      card.dataset.listId = list.id;

      card.addEventListener("dragstart", (e) => {
        draggedListId = list.id;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", list.id);
        card.classList.add("list-card--dragging");
      });

      card.addEventListener("dragend", () => {
        draggedListId = null;
        listsContainer
          .querySelectorAll(".list-card--dragging, .list-card--drop-before, .list-card--drop-after")
          .forEach((n) =>
            n.classList.remove("list-card--dragging", "list-card--drop-before", "list-card--drop-after")
          );
      });

      card.addEventListener("dragover", (e) => {
        if (!draggedListId || draggedListId === list.id) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const rect = card.getBoundingClientRect();
        const insertAfter = e.clientY >= rect.top + rect.height / 2;
        card.classList.toggle("list-card--drop-before", !insertAfter);
        card.classList.toggle("list-card--drop-after", insertAfter);
      });

      card.addEventListener("dragleave", (e) => {
        if (!card.contains(e.relatedTarget)) {
          card.classList.remove("list-card--drop-before", "list-card--drop-after");
        }
      });

      card.addEventListener("drop", async (e) => {
        e.preventDefault();
        const sourceId = draggedListId || e.dataTransfer.getData("text/plain");
        const rect = card.getBoundingClientRect();
        const insertAfter = e.clientY >= rect.top + rect.height / 2;
        card.classList.remove("list-card--drop-before", "list-card--drop-after");
        if (sourceId && sourceId !== list.id) {
          await Storage.reorderLists(sourceId, list.id, insertAfter);
        }
        draggedListId = null;
      });

      // Header row
      const top = document.createElement("div");
      top.className = "list-card-top";

      const grip = document.createElement("span");
      grip.className = "drag-grip";
      grip.textContent = "⋮⋮";
      grip.title = "Drag to reorder";

      const dot = document.createElement("span");
      dot.className = "color-dot";
      dot.style.backgroundColor = list.color;

      const title = document.createElement("span");
      title.className = "list-title";
      title.textContent = `${list.name} (${list.streamers.length})`;

      const ctrls = document.createElement("div");
      ctrls.className = "list-ctrl-btns";

      if (idx > 0) {
        const upBtn = document.createElement("button");
        upBtn.type = "button";
        upBtn.className = "mini-btn";
        upBtn.textContent = "↑";
        upBtn.title = "Move up";
        upBtn.addEventListener("click", () => Storage.moveList(list.id, "up"));
        ctrls.appendChild(upBtn);
      }

      if (idx < state.lists.length - 1) {
        const downBtn = document.createElement("button");
        downBtn.type = "button";
        downBtn.className = "mini-btn";
        downBtn.textContent = "↓";
        downBtn.title = "Move down";
        downBtn.addEventListener("click", () => Storage.moveList(list.id, "down"));
        ctrls.appendChild(downBtn);
      }

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "mini-btn";
      renameBtn.textContent = "Rename";
      renameBtn.addEventListener("click", async () => {
        const nextName = prompt("Rename list:", list.name);
        if (nextName && nextName.trim()) {
          await Storage.renameList(list.id, nextName.trim());
        }
      });
      ctrls.appendChild(renameBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "mini-btn mini-btn--danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        if (confirm(`Delete list "${list.name}"?`)) {
          await Storage.deleteList(list.id);
        }
      });
      ctrls.appendChild(delBtn);

      top.append(grip, dot, title, ctrls);
      card.appendChild(top);

      // Streamer chips
      if (list.streamers.length > 0) {
        const tags = document.createElement("div");
        tags.className = "streamer-tags";
        for (const s of list.streamers) {
          const tag = document.createElement("span");
          tag.className = "streamer-tag";

          const link = document.createElement("a");
          link.href = `https://www.twitch.tv/${s.login}`;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = s.displayName || s.login;

          const rem = document.createElement("button");
          rem.type = "button";
          rem.className = "tag-remove";
          rem.textContent = "×";
          rem.title = `Remove ${s.displayName || s.login}`;
          rem.addEventListener("click", () => Storage.removeStreamer(list.id, s.login));

          tag.append(link, rem);
          tags.appendChild(tag);
        }
        card.appendChild(tags);
      }

      // Add streamer input
      const addForm = document.createElement("form");
      addForm.className = "add-streamer-form";

      const addInput = document.createElement("input");
      addInput.type = "text";
      addInput.className = "input";
      addInput.placeholder = "Add streamer username...";

      const addBtn = document.createElement("button");
      addBtn.type = "submit";
      addBtn.className = "btn btn--secondary";
      addBtn.textContent = "Add";

      addForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const login = Storage.normalizeLogin(addInput.value);
        if (!login) return;
        await Storage.addStreamer(list.id, { login, displayName: login });
        addInput.value = "";
      });

      addForm.append(addInput, addBtn);
      card.appendChild(addForm);

      listsContainer.appendChild(card);
    });
  }

  function renderSettings(state) {
    optHideDuplicates.checked = Boolean(state.settings.hideDuplicatesInFollowed);
    optSortLive.checked = state.settings.sortLiveFirst !== false;
    optShowOffline.checked = state.settings.showOfflineStreamers !== false;
  }

  function renderAll(state) {
    currentState = state;
    renderLists(state);
    renderSettings(state);
  }

  createForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = newListNameInput.value.trim();
    if (!name) return;
    await Storage.createList(name, selectedColor);
    newListNameInput.value = "";
    setStatus(`Created "${name}"`);
  });

  optHideDuplicates.addEventListener("change", () => {
    Storage.updateSettings({ hideDuplicatesInFollowed: optHideDuplicates.checked });
  });

  optSortLive.addEventListener("change", () => {
    Storage.updateSettings({ sortLiveFirst: optSortLive.checked });
  });

  optShowOffline.addEventListener("change", () => {
    Storage.updateSettings({ showOfflineStreamers: optShowOffline.checked });
  });

  btnExport.addEventListener("click", async () => {
    const json = await Storage.exportJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `twitch-lists-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Exported backup JSON.");
  });

  inputImport.addEventListener("change", async () => {
    const file = inputImport.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await Storage.importJson(text);
      setStatus("Imported lists successfully!");
    } catch (err) {
      setStatus(err.message || "Import failed.", true);
    } finally {
      inputImport.value = "";
    }
  });

  async function init() {
    renderSwatches();
    const state = await Storage.getState();
    renderAll(state);
    Storage.subscribe(renderAll);
  }

  init();
})();
