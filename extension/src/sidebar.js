(() => {
  const api = globalThis.browser || globalThis.chrome;
  const Storage = globalThis.TwitchListsStorage;
  const DOM = globalThis.TwitchListsDOM;

  const ROOT_ID = "tl-sidebar-root";
  const GQL_REFRESH_MS = 60 * 1000;

  let currentState = null;
  let liveStatusMap = {}; // login -> { displayName, avatar, isLive, viewers, game, title }
  let isEditMode = false;
  let isCreateFormOpen = false;
  let selectedCreateColor = Storage.PRESET_COLORS[0];
  let activeAddStreamerListId = null;
  let activeRenameListId = null;
  let pendingDeleteListId = null;
  let draggedListId = null;
  let gqlInterval = null;
  let resizeObserver = null;
  let lastGqlFetch = 0;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === "className") node.className = val;
      else if (key === "text") node.textContent = val;
      else if (key === "style" && typeof val === "object") Object.assign(node.style, val);
      else if (key.startsWith("on") && typeof val === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (val !== null && val !== undefined) {
        node.setAttribute(key, String(val));
      }
    }
    for (const child of children) {
      if (typeof child === "string") node.appendChild(document.createTextNode(child));
      else if (child) node.appendChild(child);
    }
    return node;
  }

  function svgIcon(pathD, size = 16) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", pathD);
    svg.appendChild(path);
    return svg;
  }

  const ICONS = {
    plus: "M11 4H9v5H4v2h5v5h2v-5h5V9h-5V4z",
    settings:
      "M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0 5.2a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm7.4-2.5-1.5-.3a5.8 5.8 0 0 0-.6-1.4l.9-1.2a.6.6 0 0 0-.1-.8l-1.2-1.2a.6.6 0 0 0-.8-.1l-1.2.9a5.8 5.8 0 0 0-1.4-.6l-.3-1.5a.6.6 0 0 0-.6-.5H9.4a.6.6 0 0 0-.6.5l-.3 1.5a5.8 5.8 0 0 0-1.4.6l-1.2-.9a.6.6 0 0 0-.8.1L3.9 5.5a.6.6 0 0 0-.1.8l.9 1.2a5.8 5.8 0 0 0-.6 1.4l-1.5.3a.6.6 0 0 0-.5.6v1.7c0 .3.2.5.5.6l1.5.3c.1.5.3 1 .6 1.4l-.9 1.2a.6.6 0 0 0 .1.8l1.2 1.2c.2.2.6.2.8.1l1.2-.9c.4.3.9.5 1.4.6l.3 1.5c.1.3.3.5.6.5h1.7c.3 0 .5-.2.6-.5l.3-1.5c.5-.1 1-.3 1.4-.6l1.2.9c.2.2.6.1.8-.1l1.2-1.2a.6.6 0 0 0 .1-.8l-.9-1.2c.3-.4.5-.9.6-1.4l1.5-.3c.3-.1.5-.3.5-.6V9.8a.6.6 0 0 0-.5-.6z",
    chevronDown: "M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z",
    chevronRight: "M7.3 5.3a1 1 0 0 1 1.4 0l4 4a1 1 0 0 1 0 1.4l-4 4a1 1 0 0 1-1.4-1.4L10.6 10 7.3 6.7a1 1 0 0 1 0-1.4z",
    up: "M10 5l5 6H5l5-6z",
    down: "M10 15l-5-6h10l-5 6z",
    edit: "M14.7 3.3a1.5 1.5 0 0 1 2.1 2.1l-9.2 9.2-3.1.9.9-3.1 9.3-9.1z",
    trash: "M6 7h8l-.7 9.1a1 1 0 0 1-1 .9H7.7a1 1 0 0 1-1-.9L6 7zm2-3h4l1 1h3v1.5H4V5h3l1-1z",
    close: "M6.3 5.3L10 9l3.7-3.7 1 1L11 10l3.7 3.7-1 1L10 11l-3.7 3.7-1-1L9 10 5.3 6.3l1-1z",
    grip: "M7 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM7 8.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM7 13a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z",
    userPlus: "M8 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm0 1.5c-3 0-5.5 1.7-5.5 3.8V16h11v-.7c0-2.1-2.5-3.8-5.5-3.8zM16 7h-1.5v2H12.5v1.5h2v2H16v-2h2V9h-2V7z"
  };

  function getMergedStreamerInfo(streamer) {
    const login = streamer.login;
    const live = liveStatusMap[login];
    return {
      login,
      displayName: live?.displayName || streamer.displayName || login,
      avatar: live?.avatar || streamer.avatar || "",
      isLive: Boolean(live?.isLive),
      viewers: live?.viewers || 0,
      game: live?.game || "",
      title: live?.title || ""
    };
  }

  function mergeScrapedStatuses() {
    const scraped = DOM.scrapeFollowedSidebar();
    let changed = false;
    for (const [login, info] of Object.entries(scraped)) {
      const prev = liveStatusMap[login];
      if (
        !prev ||
        prev.isLive !== info.isLive ||
        prev.viewers !== info.viewers ||
        prev.game !== info.game ||
        (!prev.avatar && info.avatar)
      ) {
        liveStatusMap[login] = { ...prev, ...info };
        changed = true;
      }
    }
    return { scraped, changed };
  }

  async function refreshMissingFromGql(forceRefresh = false) {
    if (!currentState) return;
    const allLogins = [...Storage.getAllListedLogins(currentState)];
    if (!allLogins.length) return;

    const { scraped } = mergeScrapedStatuses();
    const loginsToQuery = forceRefresh
      ? allLogins.filter((l) => !scraped[l])
      : allLogins.filter((l) => !scraped[l] && !liveStatusMap[l]);

    if (!loginsToQuery.length) return;

    try {
      lastGqlFetch = Date.now();
      const response = await api.runtime.sendMessage({
        type: "FETCH_STREAMERS_STATUS",
        logins: loginsToQuery,
        forceRefresh
      });
      if (response?.ok && response.statuses) {
        Object.assign(liveStatusMap, response.statuses);
        render();
      }
    } catch (err) {
      console.warn("[Twitch Lists] Failed to fetch GQL statuses:", err);
    }
  }

  function ensureMounted() {
    const followedSection = DOM.findFollowedSection();
    if (!followedSection || !followedSection.parentElement) return null;

    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement("div");
      root.id = ROOT_ID;
      root.className = "tl-sidebar-root";
      followedSection.parentElement.insertBefore(root, followedSection);

      const sideNav = DOM.findSideNavRoot();
      if (sideNav && !resizeObserver) {
        resizeObserver = new ResizeObserver(() => {
          updateCollapsedClass();
        });
        resizeObserver.observe(sideNav);
      }
    } else if (root.nextElementSibling !== followedSection) {
      followedSection.parentElement.insertBefore(root, followedSection);
    }

    updateCollapsedClass();
    return root;
  }

  function updateCollapsedClass() {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    const collapsed = DOM.isSidebarCollapsed();
    root.classList.toggle("tl-sidebar--collapsed", collapsed);
  }

  function renderCreateListForm() {
    const nameInput = el("input", {
      type: "text",
      className: "tl-input",
      placeholder: "New list name...",
      maxlength: "48"
    });

    const swatchRow = el("div", { className: "tl-color-swatches" });
    Storage.PRESET_COLORS.forEach((color) => {
      const swatch = el("button", {
        type: "button",
        className: `tl-swatch${color === selectedCreateColor ? " tl-swatch--active" : ""}`,
        style: { backgroundColor: color },
        title: color,
        onClick: () => {
          selectedCreateColor = color;
          swatchRow.querySelectorAll(".tl-swatch").forEach((s) => s.classList.remove("tl-swatch--active"));
          swatch.classList.add("tl-swatch--active");
        }
      });
      swatchRow.appendChild(swatch);
    });

    const handleSubmit = async (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.focus();
        return;
      }
      await Storage.createList(name, selectedCreateColor);
      isCreateFormOpen = false;
      render();
    };

    const form = el("form", { className: "tl-inline-form", onSubmit: handleSubmit }, [
      nameInput,
      swatchRow,
      el("div", { className: "tl-inline-form-actions" }, [
        el("button", { type: "submit", className: "tl-btn tl-btn--primary", text: "Create" }),
        el("button", {
          type: "button",
          className: "tl-btn tl-btn--ghost",
          text: "Cancel",
          onClick: () => {
            isCreateFormOpen = false;
            render();
          }
        })
      ])
    ]);

    setTimeout(() => nameInput.focus(), 0);
    return form;
  }

  function renderSettingsBar() {
    const settings = currentState.settings;
    const toggleInput = el("input", {
      type: "checkbox",
      className: "tl-checkbox"
    });
    toggleInput.checked = Boolean(settings.hideDuplicatesInFollowed);
    toggleInput.addEventListener("change", () => {
      Storage.updateSettings({ hideDuplicatesInFollowed: toggleInput.checked });
    });

    const sortInput = el("input", {
      type: "checkbox",
      className: "tl-checkbox"
    });
    sortInput.checked = settings.sortLiveFirst !== false;
    sortInput.addEventListener("change", () => {
      Storage.updateSettings({ sortLiveFirst: sortInput.checked });
    });

    const offlineInput = el("input", {
      type: "checkbox",
      className: "tl-checkbox"
    });
    offlineInput.checked = settings.showOfflineStreamers !== false;
    offlineInput.addEventListener("change", () => {
      Storage.updateSettings({ showOfflineStreamers: offlineInput.checked });
    });

    return el("div", { className: "tl-settings-panel" }, [
      el("label", { className: "tl-setting-row" }, [
        toggleInput,
        el("span", { text: "Hide duplicates in Followed" })
      ]),
      el("label", { className: "tl-setting-row" }, [
        sortInput,
        el("span", { text: "Sort live streamers first" })
      ]),
      el("label", { className: "tl-setting-row" }, [
        offlineInput,
        el("span", { text: "Show offline streamers" })
      ])
    ]);
  }

  function renderAddStreamerForm(list) {
    const input = el("input", {
      type: "text",
      className: "tl-input",
      placeholder: "Username or twitch.tv/..."
    });

    const handleSubmit = async (e) => {
      e.preventDefault();
      const login = Storage.normalizeLogin(input.value);
      if (!login) {
        input.focus();
        return;
      }
      await Storage.addStreamer(list.id, { login, displayName: login });
      activeAddStreamerListId = null;
      refreshMissingFromGql(false);
    };

    const form = el("form", { className: "tl-inline-form tl-inline-form--compact", onSubmit: handleSubmit }, [
      input,
      el("div", { className: "tl-inline-form-actions" }, [
        el("button", { type: "submit", className: "tl-btn tl-btn--primary", text: "Add" }),
        el("button", {
          type: "button",
          className: "tl-btn tl-btn--ghost",
          text: "Cancel",
          onClick: () => {
            activeAddStreamerListId = null;
            render();
          }
        })
      ])
    ]);

    setTimeout(() => input.focus(), 0);
    return form;
  }

  function renderRenameForm(list) {
    const input = el("input", {
      type: "text",
      className: "tl-input",
      value: list.name,
      maxlength: "48"
    });

    let chosenColor = list.color;
    const swatchRow = el("div", { className: "tl-color-swatches" });
    Storage.PRESET_COLORS.forEach((color) => {
      const swatch = el("button", {
        type: "button",
        className: `tl-swatch${color === chosenColor ? " tl-swatch--active" : ""}`,
        style: { backgroundColor: color },
        onClick: () => {
          chosenColor = color;
          swatchRow.querySelectorAll(".tl-swatch").forEach((s) => s.classList.remove("tl-swatch--active"));
          swatch.classList.add("tl-swatch--active");
        }
      });
      swatchRow.appendChild(swatch);
    });

    const handleSubmit = async (e) => {
      e.preventDefault();
      const nextName = input.value.trim();
      if (!nextName) return;
      await Storage.renameList(list.id, nextName);
      if (chosenColor !== list.color) {
        await Storage.setListColor(list.id, chosenColor);
      }
      activeRenameListId = null;
      render();
    };

    const form = el("form", { className: "tl-inline-form tl-inline-form--compact", onSubmit: handleSubmit }, [
      input,
      swatchRow,
      el("div", { className: "tl-inline-form-actions" }, [
        el("button", { type: "submit", className: "tl-btn tl-btn--primary", text: "Save" }),
        el("button", {
          type: "button",
          className: "tl-btn tl-btn--ghost",
          text: "Cancel",
          onClick: () => {
            activeRenameListId = null;
            render();
          }
        })
      ])
    ]);

    setTimeout(() => {
      input.focus();
      input.select();
    }, 0);
    return form;
  }

  function renderStreamerRow(list, streamerInfo) {
    const initials = (streamerInfo.displayName || streamerInfo.login).slice(0, 2).toUpperCase();
    const avatarNode = streamerInfo.avatar
      ? el("img", {
          src: streamerInfo.avatar,
          alt: streamerInfo.displayName,
          className: `tl-avatar${streamerInfo.isLive ? "" : " tl-avatar--offline"}`
        })
      : el("div", {
          className: `tl-avatar tl-avatar--fallback${streamerInfo.isLive ? "" : " tl-avatar--offline"}`,
          text: initials
        });

    const statusNode = streamerInfo.isLive
      ? el("div", { className: "tl-streamer-status tl-streamer-status--live" }, [
          el("span", { className: "tl-live-dot" }),
          el("span", { className: "tl-viewer-count", text: DOM.formatViewers(streamerInfo.viewers) })
        ])
      : el("div", { className: "tl-streamer-status tl-streamer-status--offline", text: "Offline" });

    const removeBtn = el(
      "button",
      {
        type: "button",
        className: "tl-remove-streamer-btn",
        title: `Remove ${streamerInfo.displayName} from ${list.name}`,
        onClick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          Storage.removeStreamer(list.id, streamerInfo.login);
        }
      },
      [svgIcon(ICONS.close, 14)]
    );

    const tooltip = streamerInfo.isLive
      ? `${streamerInfo.displayName} • ${streamerInfo.game || "Live"} (${DOM.formatViewers(streamerInfo.viewers)})`
      : `${streamerInfo.displayName} (Offline)`;

    return el(
      "div",
      { className: `tl-streamer-item${streamerInfo.isLive ? " tl-streamer-item--live" : " tl-streamer-item--offline"}` },
      [
        el(
          "a",
          {
            href: `/${streamerInfo.login}`,
            className: "tl-streamer-link",
            title: tooltip
          },
          [
            el("div", { className: "tl-avatar-wrap" }, [
              avatarNode,
              streamerInfo.isLive ? el("span", { className: "tl-collapsed-live-ring" }) : null
            ]),
            el("div", { className: "tl-streamer-meta" }, [
              el("div", { className: "tl-streamer-name", text: streamerInfo.displayName }),
              streamerInfo.isLive && streamerInfo.game
                ? el("div", { className: "tl-streamer-game", text: streamerInfo.game })
                : null
            ]),
            statusNode
          ]
        ),
        removeBtn
      ]
    );
  }

  function renderListBlock(list, index, totalLists) {
    const mergedStreamers = list.streamers.map(getMergedStreamerInfo);
    const liveCount = mergedStreamers.filter((s) => s.isLive).length;

    let visibleStreamers = mergedStreamers;
    if (currentState.settings.showOfflineStreamers === false) {
      visibleStreamers = visibleStreamers.filter((s) => s.isLive);
    }

    if (currentState.settings.sortLiveFirst !== false) {
      visibleStreamers = [...visibleStreamers].sort((a, b) => {
        if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
        if (a.isLive && b.isLive) return b.viewers - a.viewers;
        return a.displayName.localeCompare(b.displayName);
      });
    }

    const headerActions = el("div", { className: `tl-list-actions${isEditMode ? " tl-list-actions--visible" : ""}` }, [
      el(
        "button",
        {
          type: "button",
          className: "tl-icon-btn",
          title: "Add streamer to list",
          onClick: (e) => {
            e.stopPropagation();
            activeAddStreamerListId = activeAddStreamerListId === list.id ? null : list.id;
            activeRenameListId = null;
            pendingDeleteListId = null;
            render();
          }
        },
        [svgIcon(ICONS.userPlus, 14)]
      ),
      isEditMode && index > 0
        ? el(
            "button",
            {
              type: "button",
              className: "tl-icon-btn",
              title: "Move list up",
              onClick: (e) => {
                e.stopPropagation();
                Storage.moveList(list.id, "up");
              }
            },
            [svgIcon(ICONS.up, 14)]
          )
        : null,
      isEditMode && index < totalLists - 1
        ? el(
            "button",
            {
              type: "button",
              className: "tl-icon-btn",
              title: "Move list down",
              onClick: (e) => {
                e.stopPropagation();
                Storage.moveList(list.id, "down");
              }
            },
            [svgIcon(ICONS.down, 14)]
          )
        : null,
      isEditMode
        ? el(
            "button",
            {
              type: "button",
              className: "tl-icon-btn",
              title: "Rename / change color",
              onClick: (e) => {
                e.stopPropagation();
                activeRenameListId = activeRenameListId === list.id ? null : list.id;
                activeAddStreamerListId = null;
                pendingDeleteListId = null;
                render();
              }
            },
            [svgIcon(ICONS.edit, 14)]
          )
        : null,
      isEditMode
        ? el(
            "button",
            {
              type: "button",
              className: "tl-icon-btn tl-icon-btn--danger",
              title: "Delete list",
              onClick: (e) => {
                e.stopPropagation();
                pendingDeleteListId = pendingDeleteListId === list.id ? null : list.id;
                render();
              }
            },
            [svgIcon(ICONS.trash, 14)]
          )
        : null
    ]);

    const listHeader = el(
      "div",
      {
        className: "tl-list-header",
        draggable: "true",
        title: `${list.name} (${liveCount} live / ${list.streamers.length} total) — drag to reorder`,
        onClick: () => Storage.toggleListCollapsed(list.id)
      },
      [
        el("span", { className: "tl-drag-handle", title: "Drag to reorder" }, [
          svgIcon(ICONS.grip, 12)
        ]),
        el("span", { className: "tl-list-color-dot", style: { backgroundColor: list.color } }),
        el("span", { className: "tl-list-chevron" }, [
          svgIcon(list.collapsed ? ICONS.chevronRight : ICONS.chevronDown, 14)
        ]),
        el("span", { className: "tl-list-name", text: list.name }),
        el("span", {
          className: `tl-list-badge${liveCount > 0 ? " tl-list-badge--live" : ""}`,
          text: liveCount > 0 ? `${liveCount}` : `${list.streamers.length}`
        }),
        headerActions
      ]
    );

    const children = [listHeader];

    if (pendingDeleteListId === list.id) {
      children.push(
        el("div", { className: "tl-delete-confirm" }, [
          el("span", { text: `Delete "${list.name}"?` }),
          el("div", { className: "tl-delete-confirm-btns" }, [
            el("button", {
              type: "button",
              className: "tl-btn tl-btn--danger",
              text: "Delete",
              onClick: async () => {
                pendingDeleteListId = null;
                await Storage.deleteList(list.id);
              }
            }),
            el("button", {
              type: "button",
              className: "tl-btn tl-btn--ghost",
              text: "Cancel",
              onClick: () => {
                pendingDeleteListId = null;
                render();
              }
            })
          ])
        ])
      );
    }

    if (activeRenameListId === list.id) {
      children.push(renderRenameForm(list));
    }

    if (activeAddStreamerListId === list.id) {
      children.push(renderAddStreamerForm(list));
    }

    if (!list.collapsed) {
      if (visibleStreamers.length === 0) {
        children.push(
          el("div", {
            className: "tl-empty-list",
            text:
              list.streamers.length === 0
                ? "No streamers yet"
                : "All streamers offline"
          })
        );
      } else {
        const listBody = el("div", { className: "tl-list-body" });
        for (const s of visibleStreamers) {
          listBody.appendChild(renderStreamerRow(list, s));
        }
        children.push(listBody);
      }
    }

    const groupEl = el("div", { className: "tl-list-group", "data-list-id": list.id }, children);

    listHeader.addEventListener("dragstart", (e) => {
      draggedListId = list.id;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", list.id);
      groupEl.classList.add("tl-list-group--dragging");
    });

    listHeader.addEventListener("dragend", () => {
      draggedListId = null;
      document
        .querySelectorAll(".tl-list-group--dragging, .tl-drop-before, .tl-drop-after")
        .forEach((n) => n.classList.remove("tl-list-group--dragging", "tl-drop-before", "tl-drop-after"));
    });

    groupEl.addEventListener("dragover", (e) => {
      if (!draggedListId || draggedListId === list.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = groupEl.getBoundingClientRect();
      const insertAfter = e.clientY >= rect.top + rect.height / 2;
      groupEl.classList.toggle("tl-drop-before", !insertAfter);
      groupEl.classList.toggle("tl-drop-after", insertAfter);
    });

    groupEl.addEventListener("dragleave", (e) => {
      if (!groupEl.contains(e.relatedTarget)) {
        groupEl.classList.remove("tl-drop-before", "tl-drop-after");
      }
    });

    groupEl.addEventListener("drop", async (e) => {
      e.preventDefault();
      const sourceId = draggedListId || e.dataTransfer.getData("text/plain");
      const rect = groupEl.getBoundingClientRect();
      const insertAfter = e.clientY >= rect.top + rect.height / 2;
      groupEl.classList.remove("tl-drop-before", "tl-drop-after");
      if (sourceId && sourceId !== list.id) {
        await Storage.reorderLists(sourceId, list.id, insertAfter);
      }
      draggedListId = null;
    });

    return groupEl;
  }

  function render() {
    if (!currentState) return;
    const root = ensureMounted();
    if (!root) return;

    mergeScrapedStatuses();
    DOM.applyDuplicateHiding(
      Storage.getAllListedLogins(currentState),
      Boolean(currentState.settings.hideDuplicatesInFollowed)
    );

    root.textContent = "";

    const topBar = el("div", { className: "tl-section-header" }, [
      el("h2", { className: "tl-section-title", text: "STREAMER LISTS" }),
      el("div", { className: "tl-section-controls" }, [
        el(
          "button",
          {
            type: "button",
            className: `tl-icon-btn${isCreateFormOpen ? " tl-icon-btn--active" : ""}`,
            title: "Create new list",
            onClick: () => {
              isCreateFormOpen = !isCreateFormOpen;
              render();
            }
          },
          [svgIcon(ICONS.plus, 16)]
        ),
        el(
          "button",
          {
            type: "button",
            className: `tl-icon-btn${isEditMode ? " tl-icon-btn--active" : ""}`,
            title: isEditMode ? "Done managing lists" : "Manage lists & settings",
            onClick: () => {
              isEditMode = !isEditMode;
              pendingDeleteListId = null;
              activeRenameListId = null;
              render();
            }
          },
          [svgIcon(ICONS.settings, 15)]
        )
      ])
    ]);

    root.appendChild(topBar);

    if (isCreateFormOpen) {
      root.appendChild(renderCreateListForm());
    }

    if (isEditMode) {
      root.appendChild(renderSettingsBar());
    }

    if (currentState.lists.length === 0) {
      root.appendChild(
        el("div", { className: "tl-empty-state" }, [
          el("span", { text: "No custom lists yet." }),
          el("button", {
            type: "button",
            className: "tl-link-btn",
            text: "+ Create your first list",
            onClick: () => {
              isCreateFormOpen = true;
              render();
            }
          })
        ])
      );
    } else {
      const listsContainer = el("div", { className: "tl-lists-container" });
      currentState.lists.forEach((list, idx) => {
        listsContainer.appendChild(renderListBlock(list, idx, currentState.lists.length));
      });
      root.appendChild(listsContainer);
    }

    root.appendChild(el("div", { className: "tl-section-divider" }));
  }

  async function init() {
    currentState = await Storage.getState();
    render();
    refreshMissingFromGql(false);

    Storage.subscribe((nextState) => {
      currentState = nextState;
      render();
      refreshMissingFromGql(false);
    });

    if (!gqlInterval) {
      gqlInterval = setInterval(() => {
        if (document.visibilityState === "visible" && Date.now() - lastGqlFetch >= GQL_REFRESH_MS - 1000) {
          refreshMissingFromGql(true);
        }
      }, GQL_REFRESH_MS);
    }
  }

  function onDomMutated() {
    if (!currentState) return;
    const root = document.getElementById(ROOT_ID);
    if (!root) {
      render();
      return;
    }
    // Don't interrupt the user while typing in an inline sidebar form or dragging a list
    if (draggedListId || isCreateFormOpen || activeAddStreamerListId || activeRenameListId || pendingDeleteListId) {
      return;
    }
    const { changed } = mergeScrapedStatuses();
    DOM.applyDuplicateHiding(
      Storage.getAllListedLogins(currentState),
      Boolean(currentState.settings.hideDuplicatesInFollowed)
    );
    if (changed) {
      render();
    }
  }

  globalThis.TwitchListsSidebar = {
    init,
    render,
    onDomMutated,
    refreshMissingFromGql
  };
})();
