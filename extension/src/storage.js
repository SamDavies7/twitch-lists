(() => {
  const api = globalThis.browser || globalThis.chrome;
  const STORAGE_KEY = "twitchListsState";

  const PRESET_COLORS = [
    "#9147ff", // Twitch Purple
    "#eb0400", // Live Red
    "#00c7ac", // Mint
    "#1f69ff", // Cobalt Blue
    "#ffb31a", // Amber
    "#ff6ec7", // Pink
    "#00f593", // Emerald
    "#848494"  // Slate
  ];

  const DEFAULT_STATE = {
    version: 1,
    lists: [],
    settings: {
      hideDuplicatesInFollowed: false,
      sortLiveFirst: true,
      showOfflineStreamers: true
    }
  };

  function generateId() {
    return `list_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function normalizeLogin(raw) {
    if (!raw || typeof raw !== "string") return "";
    let cleaned = raw.trim().toLowerCase();
    // Allow pasting full twitch.tv URLs
    const urlMatch = cleaned.match(/(?:https?:\/\/)?(?:www\.)?twitch\.tv\/([a-z0-9_]+)/i);
    if (urlMatch) {
      cleaned = urlMatch[1].toLowerCase();
    }
    cleaned = cleaned.replace(/^@/, "").replace(/[^a-z0-9_]/g, "");
    return cleaned;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function sanitizeState(raw) {
    const base = clone(DEFAULT_STATE);
    if (!raw || typeof raw !== "object") return base;

    if (raw.settings && typeof raw.settings === "object") {
      base.settings = {
        hideDuplicatesInFollowed: Boolean(raw.settings.hideDuplicatesInFollowed),
        sortLiveFirst: raw.settings.sortLiveFirst !== false,
        showOfflineStreamers: raw.settings.showOfflineStreamers !== false
      };
    }

    if (Array.isArray(raw.lists)) {
      const seenListIds = new Set();
      base.lists = raw.lists
        .filter((l) => l && typeof l === "object" && typeof l.name === "string" && l.name.trim())
        .map((l) => {
          let id = typeof l.id === "string" && l.id.trim() ? l.id.trim() : generateId();
          while (seenListIds.has(id)) id = generateId();
          seenListIds.add(id);

          const seenLogins = new Set();
          const streamers = Array.isArray(l.streamers)
            ? l.streamers
                .map((s) => {
                  const login = normalizeLogin(typeof s === "string" ? s : s?.login);
                  if (!login || seenLogins.has(login)) return null;
                  seenLogins.add(login);
                  return {
                    login,
                    displayName:
                      typeof s === "object" && s?.displayName && typeof s.displayName === "string"
                        ? s.displayName.trim()
                        : login,
                    avatar:
                      typeof s === "object" && typeof s?.avatar === "string" ? s.avatar.trim() : "",
                    addedAt:
                      typeof s === "object" && typeof s?.addedAt === "number"
                        ? s.addedAt
                        : Date.now()
                  };
                })
                .filter(Boolean)
            : [];

          return {
            id,
            name: l.name.trim().slice(0, 48),
            color:
              typeof l.color === "string" && /^#[0-9a-f]{3,8}$/i.test(l.color.trim())
                ? l.color.trim()
                : PRESET_COLORS[0],
            collapsed: Boolean(l.collapsed),
            streamers
          };
        });
    }

    return base;
  }

  async function getState() {
    const result = await api.storage.local.get(STORAGE_KEY);
    return sanitizeState(result?.[STORAGE_KEY]);
  }

  async function saveState(nextState) {
    const sanitized = sanitizeState(nextState);
    await api.storage.local.set({ [STORAGE_KEY]: sanitized });
    return sanitized;
  }

  function subscribe(callback) {
    const listener = (changes, areaName) => {
      if (areaName !== "local" || !changes[STORAGE_KEY]) return;
      callback(sanitizeState(changes[STORAGE_KEY].newValue));
    };
    api.storage.onChanged.addListener(listener);
    return () => api.storage.onChanged.removeListener(listener);
  }

  async function createList(name, color = PRESET_COLORS[0]) {
    const trimmed = String(name || "").trim().slice(0, 48);
    if (!trimmed) throw new Error("List name cannot be empty.");
    const state = await getState();
    const newList = {
      id: generateId(),
      name: trimmed,
      color: /^#[0-9a-f]{3,8}$/i.test(color) ? color : PRESET_COLORS[0],
      collapsed: false,
      streamers: []
    };
    state.lists.push(newList);
    await saveState(state);
    return newList;
  }

  async function renameList(listId, newName) {
    const trimmed = String(newName || "").trim().slice(0, 48);
    if (!trimmed) throw new Error("List name cannot be empty.");
    const state = await getState();
    const target = state.lists.find((l) => l.id === listId);
    if (!target) return null;
    target.name = trimmed;
    await saveState(state);
    return target;
  }

  async function setListColor(listId, color) {
    if (!/^#[0-9a-f]{3,8}$/i.test(color)) return null;
    const state = await getState();
    const target = state.lists.find((l) => l.id === listId);
    if (!target) return null;
    target.color = color;
    await saveState(state);
    return target;
  }

  async function deleteList(listId) {
    const state = await getState();
    const before = state.lists.length;
    state.lists = state.lists.filter((l) => l.id !== listId);
    if (state.lists.length !== before) {
      await saveState(state);
      return true;
    }
    return false;
  }

  async function moveList(listId, direction) {
    const state = await getState();
    const idx = state.lists.findIndex((l) => l.id === listId);
    if (idx === -1) return false;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= state.lists.length) return false;
    const [item] = state.lists.splice(idx, 1);
    state.lists.splice(targetIdx, 0, item);
    await saveState(state);
    return true;
  }

  async function reorderLists(draggedId, targetId, insertAfter = false) {
    if (!draggedId || !targetId || draggedId === targetId) return false;
    const state = await getState();
    const fromIdx = state.lists.findIndex((l) => l.id === draggedId);
    if (fromIdx === -1) return false;
    const [moved] = state.lists.splice(fromIdx, 1);
    let toIdx = state.lists.findIndex((l) => l.id === targetId);
    if (toIdx === -1) {
      state.lists.splice(fromIdx, 0, moved);
      return false;
    }
    if (insertAfter) toIdx += 1;
    state.lists.splice(toIdx, 0, moved);
    await saveState(state);
    return true;
  }

  async function toggleListCollapsed(listId) {
    const state = await getState();
    const target = state.lists.find((l) => l.id === listId);
    if (!target) return null;
    target.collapsed = !target.collapsed;
    await saveState(state);
    return target.collapsed;
  }

  async function addStreamer(listId, streamerInput) {
    const login = normalizeLogin(
      typeof streamerInput === "string" ? streamerInput : streamerInput?.login
    );
    if (!login) throw new Error("Invalid Twitch username.");

    const state = await getState();
    const target = state.lists.find((l) => l.id === listId);
    if (!target) throw new Error("List not found.");

    const existing = target.streamers.find((s) => s.login === login);
    if (existing) {
      if (typeof streamerInput === "object") {
        if (streamerInput.displayName) existing.displayName = streamerInput.displayName;
        if (streamerInput.avatar) existing.avatar = streamerInput.avatar;
        await saveState(state);
      }
      return existing;
    }

    const entry = {
      login,
      displayName:
        (typeof streamerInput === "object" && streamerInput?.displayName) || login,
      avatar: (typeof streamerInput === "object" && streamerInput?.avatar) || "",
      addedAt: Date.now()
    };
    target.streamers.push(entry);
    await saveState(state);
    return entry;
  }

  async function removeStreamer(listId, loginInput) {
    const login = normalizeLogin(loginInput);
    const state = await getState();
    const target = state.lists.find((l) => l.id === listId);
    if (!target) return false;
    const before = target.streamers.length;
    target.streamers = target.streamers.filter((s) => s.login !== login);
    if (target.streamers.length !== before) {
      await saveState(state);
      return true;
    }
    return false;
  }

  async function toggleStreamerInList(listId, streamerInput) {
    const login = normalizeLogin(
      typeof streamerInput === "string" ? streamerInput : streamerInput?.login
    );
    if (!login) throw new Error("Invalid Twitch username.");
    const state = await getState();
    const target = state.lists.find((l) => l.id === listId);
    if (!target) throw new Error("List not found.");

    const exists = target.streamers.some((s) => s.login === login);
    if (exists) {
      target.streamers = target.streamers.filter((s) => s.login !== login);
      await saveState(state);
      return false;
    } else {
      target.streamers.push({
        login,
        displayName:
          (typeof streamerInput === "object" && streamerInput?.displayName) || login,
        avatar: (typeof streamerInput === "object" && streamerInput?.avatar) || "",
        addedAt: Date.now()
      });
      await saveState(state);
      return true;
    }
  }

  async function updateSettings(partial) {
    const state = await getState();
    state.settings = { ...state.settings, ...partial };
    return saveState(state);
  }

  function getAllListedLogins(state) {
    const set = new Set();
    for (const list of state.lists || []) {
      for (const s of list.streamers || []) {
        set.add(s.login);
      }
    }
    return set;
  }

  function getListsForStreamer(state, loginInput) {
    const login = normalizeLogin(loginInput);
    return (state.lists || []).filter((l) =>
      (l.streamers || []).some((s) => s.login === login)
    );
  }

  async function exportJson() {
    const state = await getState();
    return JSON.stringify(state, null, 2);
  }

  async function importJson(jsonString) {
    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      throw new Error("Invalid JSON format.");
    }
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.lists)) {
      throw new Error("JSON must contain a 'lists' array.");
    }
    return saveState(parsed);
  }

  globalThis.TwitchListsStorage = {
    STORAGE_KEY,
    PRESET_COLORS,
    DEFAULT_STATE,
    normalizeLogin,
    sanitizeState,
    getState,
    saveState,
    subscribe,
    createList,
    renameList,
    setListColor,
    deleteList,
    moveList,
    reorderLists,
    toggleListCollapsed,
    addStreamer,
    removeStreamer,
    toggleStreamerInList,
    updateSettings,
    getAllListedLogins,
    getListsForStreamer,
    exportJson,
    importJson
  };
})();
