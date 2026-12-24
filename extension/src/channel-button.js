(() => {
  const Storage = globalThis.TwitchListsStorage;
  const DOM = globalThis.TwitchListsDOM;

  const WRAPPER_ID = "tl-channel-btn-wrap";
  const POPOVER_ID = "tl-channel-popover";

  let currentState = null;
  let currentChannel = null;
  let isDropdownOpen = false;
  let selectedNewColor = Storage.PRESET_COLORS[0];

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

  function listSvgIcon() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute(
      "d",
      "M3 4.5A1.5 1.5 0 0 1 4.5 3h11A1.5 1.5 0 0 1 17 4.5v12.2a.8.8 0 0 1-1.26.6L10 13.5l-5.74 3.8A.8.8 0 0 1 3 16.7V4.5zm3 2v1.5h8V6.5H6zm0 3v1.5h5.5V9.5H6z"
    );
    svg.appendChild(path);
    return svg;
  }

  function closeDropdown() {
    isDropdownOpen = false;
    const popover = document.getElementById(POPOVER_ID);
    if (popover) popover.remove();
  }

  function positionPopover(button, popover) {
    const rect = button.getBoundingClientRect();
    const popWidth = 260;
    let left = rect.right - popWidth;
    if (left < 12) left = rect.left;
    if (left + popWidth > window.innerWidth - 12) {
      left = window.innerWidth - popWidth - 12;
    }

    let top = rect.bottom + 6;
    const estimatedHeight = 320;
    if (top + estimatedHeight > window.innerHeight - 12 && rect.top > estimatedHeight) {
      top = Math.max(12, rect.top - estimatedHeight - 6);
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function renderPopover(button) {
    const existing = document.getElementById(POPOVER_ID);
    if (existing) existing.remove();
    if (!isDropdownOpen || !currentState || !currentChannel) return;

    const channel = DOM.getCurrentChannelInfo() || currentChannel;
    currentChannel = channel;

    const listRows = el("div", { className: "tl-popover-lists" });

    if (currentState.lists.length === 0) {
      listRows.appendChild(
        el("div", {
          className: "tl-popover-empty",
          text: "No lists yet. Create one below!"
        })
      );
    } else {
      for (const list of currentState.lists) {
        const isMember = list.streamers.some((s) => s.login === channel.login);
        const checkbox = el("input", { type: "checkbox", className: "tl-checkbox" });
        checkbox.checked = isMember;

        const row = el(
          "label",
          { className: `tl-popover-list-row${isMember ? " tl-popover-list-row--active" : ""}` },
          [
            checkbox,
            el("span", { className: "tl-list-color-dot", style: { backgroundColor: list.color } }),
            el("span", { className: "tl-popover-list-name", text: list.name }),
            el("span", { className: "tl-popover-list-count", text: String(list.streamers.length) })
          ]
        );

        checkbox.addEventListener("change", async () => {
          await Storage.toggleStreamerInList(list.id, {
            login: channel.login,
            displayName: channel.displayName,
            avatar: channel.avatar
          });
        });

        listRows.appendChild(row);
      }
    }

    // Inline create new list + immediately add streamer
    const newInput = el("input", {
      type: "text",
      className: "tl-input",
      placeholder: "Create new list & add...",
      maxlength: "48"
    });

    const swatchRow = el("div", { className: "tl-color-swatches" });
    Storage.PRESET_COLORS.forEach((color) => {
      const swatch = el("button", {
        type: "button",
        className: `tl-swatch${color === selectedNewColor ? " tl-swatch--active" : ""}`,
        style: { backgroundColor: color },
        onClick: () => {
          selectedNewColor = color;
          swatchRow.querySelectorAll(".tl-swatch").forEach((s) => s.classList.remove("tl-swatch--active"));
          swatch.classList.add("tl-swatch--active");
        }
      });
      swatchRow.appendChild(swatch);
    });

    const createForm = el(
      "form",
      {
        className: "tl-popover-create",
        onSubmit: async (e) => {
          e.preventDefault();
          const name = newInput.value.trim();
          if (!name) {
            newInput.focus();
            return;
          }
          const created = await Storage.createList(name, selectedNewColor);
          await Storage.addStreamer(created.id, {
            login: channel.login,
            displayName: channel.displayName,
            avatar: channel.avatar
          });
          newInput.value = "";
        }
      },
      [
        el("div", { className: "tl-popover-create-row" }, [
          newInput,
          el("button", { type: "submit", className: "tl-btn tl-btn--primary", text: "Add" })
        ]),
        swatchRow
      ]
    );

    const popover = el(
      "div",
      {
        id: POPOVER_ID,
        className: "tl-channel-popover",
        role: "dialog",
        "aria-label": `Add ${channel.displayName} to lists`
      },
      [
        el("div", { className: "tl-popover-header" }, [
          el("span", { className: "tl-popover-title", text: `Add ${channel.displayName} to list` })
        ]),
        listRows,
        createForm
      ]
    );

    document.body.appendChild(popover);
    positionPopover(button, popover);
  }

  function renderButton() {
    if (!currentState) return;
    const channel = DOM.getCurrentChannelInfo();
    currentChannel = channel;

    const existingWrap = document.getElementById(WRAPPER_ID);

    if (!channel) {
      if (existingWrap) existingWrap.remove();
      closeDropdown();
      return;
    }

    const actionBar = DOM.findChannelActionBar();
    if (!actionBar || !actionBar.container) return;

    const memberLists = Storage.getListsForStreamer(currentState, channel.login);
    const count = memberLists.length;

    let wrap = existingWrap;
    if (!wrap) {
      wrap = el("div", { id: WRAPPER_ID, className: "tl-channel-btn-wrap" });
      actionBar.container.appendChild(wrap);
    } else if (wrap.parentElement !== actionBar.container) {
      actionBar.container.appendChild(wrap);
    }

    wrap.textContent = "";

    const btnLabel = count > 0 ? `Lists (${count})` : "Add to List";
    const button = el(
      "button",
      {
        type: "button",
        className: `tl-channel-btn${count > 0 ? " tl-channel-btn--active" : ""}`,
        "aria-expanded": String(isDropdownOpen),
        title:
          count > 0
            ? `In lists: ${memberLists.map((l) => l.name).join(", ")}`
            : `Add ${channel.displayName} to a custom list`,
        onClick: (e) => {
          e.stopPropagation();
          isDropdownOpen = !isDropdownOpen;
          if (isDropdownOpen) {
            renderPopover(button);
          } else {
            closeDropdown();
          }
          button.setAttribute("aria-expanded", String(isDropdownOpen));
        }
      },
      [listSvgIcon(), el("span", { text: btnLabel })]
    );

    wrap.appendChild(button);

    if (isDropdownOpen) {
      renderPopover(button);
    }
  }

  function handleDocumentClick(e) {
    if (!isDropdownOpen) return;
    const popover = document.getElementById(POPOVER_ID);
    const wrap = document.getElementById(WRAPPER_ID);
    if (popover?.contains(e.target) || wrap?.contains(e.target)) return;
    closeDropdown();
  }

  function handleKeyDown(e) {
    if (e.key === "Escape" && isDropdownOpen) {
      closeDropdown();
    }
  }

  async function init() {
    currentState = await Storage.getState();
    renderButton();

    Storage.subscribe((nextState) => {
      currentState = nextState;
      renderButton();
    });

    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleKeyDown);
  }

  function onRouteOrDomChange() {
    if (!currentState) return;
    const nextChannel = DOM.getCurrentChannelInfo();
    if (nextChannel?.login !== currentChannel?.login) {
      closeDropdown();
    }
    renderButton();
  }

  globalThis.TwitchListsChannelButton = {
    init,
    renderButton,
    onRouteOrDomChange,
    closeDropdown
  };
})();
