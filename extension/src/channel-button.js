(() => {
  const Storage = globalThis.TwitchListsStorage;
  const DOM = globalThis.TwitchListsDOM;

  const WRAPPER_ID = "tl-channel-btn-wrap";
  const POPOVER_ID = "tl-channel-popover";

  let currentState = null;
  let currentChannel = null;
  let isDropdownOpen = false;
  let isNewListFormOpen = false;
  let selectedNewColor = Storage.PRESET_COLORS[0];
  let lastRenderedSignature = "";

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

  function svgPath(d, size = 16, className = "") {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    if (className) svg.setAttribute("class", className);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
  }

  const ICON_LIST =
    "M3 4.5A1.5 1.5 0 0 1 4.5 3h11A1.5 1.5 0 0 1 17 4.5v12.2a.8.8 0 0 1-1.26.6L10 13.5l-5.74 3.8A.8.8 0 0 1 3 16.7V4.5zm3 2v1.5h8V6.5H6zm0 3v1.5h5.5V9.5H6z";
  const ICON_CARET = "M5.5 7.5L10 12.5L14.5 7.5H5.5Z";
  const ICON_CHECK =
    "M8.2 14.3L4 10.1l1.4-1.4 2.8 2.8 6.4-6.4L16 6.5l-7.8 7.8z";
  const ICON_PLUS = "M11 4H9v5H4v2h5v5h2v-5h5V9h-5V4z";

  function closeDropdown() {
    isDropdownOpen = false;
    isNewListFormOpen = false;
    const popover = document.getElementById(POPOVER_ID);
    if (popover) popover.remove();
    const btn = document.querySelector(`#${WRAPPER_ID} .tl-channel-btn`);
    if (btn) {
      btn.classList.remove("tl-channel-btn--open");
      btn.setAttribute("aria-expanded", "false");
    }
  }

  function positionPopover(button, popover) {
    const rect = button.getBoundingClientRect();
    const popWidth = Math.max(240, Math.round(rect.width));
    popover.style.width = `${popWidth}px`;

    let left = rect.right - popWidth;
    if (left < 12) left = rect.left;
    if (left + popWidth > window.innerWidth - 12) {
      left = window.innerWidth - popWidth - 12;
    }

    const actualHeight = popover.getBoundingClientRect().height || 260;
    let top = rect.bottom + 6;
    if (top + actualHeight > window.innerHeight - 12 && rect.top > actualHeight + 12) {
      top = Math.max(12, rect.top - actualHeight - 6);
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function renderPopover(button, animate = false) {
    const existing = document.getElementById(POPOVER_ID);
    if (existing) existing.remove();
    if (!isDropdownOpen || !currentState || !currentChannel) return;

    const channel = DOM.getCurrentChannelInfo() || currentChannel;
    currentChannel = channel;

    const listRows = el("div", { className: "tl-select-options", role: "listbox" });

    if (currentState.lists.length === 0) {
      listRows.appendChild(
        el("div", {
          className: "tl-select-empty",
          text: "No lists yet — create one below"
        })
      );
    } else {
      for (const list of currentState.lists) {
        const isMember = list.streamers.some((s) => s.login === channel.login);
        const optionBtn = el(
          "button",
          {
            type: "button",
            role: "option",
            "aria-selected": String(isMember),
            className: `tl-select-option${isMember ? " tl-select-option--selected" : ""}`,
            onClick: async (e) => {
              e.stopPropagation();
              await Storage.toggleStreamerInList(list.id, {
                login: channel.login,
                displayName: channel.displayName,
                avatar: channel.avatar
              });
            }
          },
          [
            el("span", { className: "tl-select-color-dot", style: { backgroundColor: list.color } }),
            el("span", { className: "tl-select-option-label", text: list.name }),
            el("span", { className: "tl-select-option-right" }, [
              el("span", { className: "tl-select-option-count", text: String(list.streamers.length) }),
              el("span", { className: `tl-select-check${isMember ? " tl-select-check--on" : ""}` }, [
                isMember ? svgPath(ICON_CHECK, 14) : null
              ])
            ])
          ]
        );
        listRows.appendChild(optionBtn);
      }
    }

    // Bottom footer: "+ New List" trigger or inline form
    let footerNode;
    if (!isNewListFormOpen) {
      footerNode = el("div", { className: "tl-select-footer" }, [
        el(
          "button",
          {
            type: "button",
            className: "tl-select-new-trigger",
            onClick: (e) => {
              e.stopPropagation();
              isNewListFormOpen = true;
              renderPopover(button);
            }
          },
          [svgPath(ICON_PLUS, 15), el("span", { text: "Create new list" })]
        )
      ]);
    } else {
      const newInput = el("input", {
        type: "text",
        className: "tl-input",
        placeholder: "List name...",
        maxlength: "48"
      });

      const swatchRow = el("div", { className: "tl-color-swatches" });
      Storage.PRESET_COLORS.forEach((color) => {
        const swatch = el("button", {
          type: "button",
          className: `tl-swatch${color === selectedNewColor ? " tl-swatch--active" : ""}`,
          style: { backgroundColor: color },
          onClick: (e) => {
            e.stopPropagation();
            selectedNewColor = color;
            swatchRow.querySelectorAll(".tl-swatch").forEach((s) => s.classList.remove("tl-swatch--active"));
            swatch.classList.add("tl-swatch--active");
          }
        });
        swatchRow.appendChild(swatch);
      });

      footerNode = el(
        "form",
        {
          className: "tl-select-create-form",
          onClick: (e) => e.stopPropagation(),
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
            isNewListFormOpen = false;
          }
        },
        [
          newInput,
          swatchRow,
          el("div", { className: "tl-inline-form-actions" }, [
            el("button", { type: "submit", className: "tl-btn tl-btn--primary", text: "Create & Add" }),
            el("button", {
              type: "button",
              className: "tl-btn tl-btn--ghost",
              text: "Cancel",
              onClick: () => {
                isNewListFormOpen = false;
                renderPopover(button);
              }
            })
          ])
        ]
      );

      setTimeout(() => newInput.focus(), 0);
    }

    const popover = el(
      "div",
      {
        id: POPOVER_ID,
        className: `tl-channel-popover${animate ? " tl-channel-popover--animate" : ""}`,
        role: "dialog",
        "aria-label": `Add ${channel.displayName} to lists`
      },
      [
        el("div", { className: "tl-select-header" }, [
          el("span", { className: "tl-select-header-label", text: `Lists for ${channel.displayName}` })
        ]),
        listRows,
        footerNode
      ]
    );

    document.body.appendChild(popover);
    positionPopover(button, popover);
  }

  function renderButton(force = false) {
    if (!currentState) return;
    const channel = DOM.getCurrentChannelInfo();
    currentChannel = channel;

    const existingWrap = document.getElementById(WRAPPER_ID);

    if (!channel) {
      lastRenderedSignature = "";
      if (existingWrap) existingWrap.remove();
      closeDropdown();
      return;
    }

    const actionBar = DOM.findChannelActionBar();
    if (!actionBar || !actionBar.container) return;

    const memberLists = Storage.getListsForStreamer(currentState, channel.login);
    const count = memberLists.length;
    const signature = `${channel.login}|${count}|${memberLists.map((l) => l.id).join(",")}`;

    if (
      !force &&
      existingWrap &&
      existingWrap.parentElement === actionBar.container &&
      signature === lastRenderedSignature
    ) {
      return;
    }

    lastRenderedSignature = signature;

    let wrap = existingWrap;
    if (!wrap) {
      wrap = el("div", { id: WRAPPER_ID, className: "tl-channel-btn-wrap" });
      actionBar.container.appendChild(wrap);
    } else if (wrap.parentElement !== actionBar.container) {
      actionBar.container.appendChild(wrap);
    }

    wrap.textContent = "";

    const btnLabel = count > 0 ? `In ${count} ${count === 1 ? "List" : "Lists"}` : "Add to List";
    const button = el(
      "button",
      {
        type: "button",
        className: `tl-channel-btn${count > 0 ? " tl-channel-btn--in-list" : ""}${isDropdownOpen ? " tl-channel-btn--open" : ""}`,
        "aria-haspopup": "listbox",
        "aria-expanded": String(isDropdownOpen),
        title:
          count > 0
            ? `In lists: ${memberLists.map((l) => l.name).join(", ")}`
            : `Add ${channel.displayName} to a custom list`,
        onClick: (e) => {
          e.stopPropagation();
          isDropdownOpen = !isDropdownOpen;
          button.classList.toggle("tl-channel-btn--open", isDropdownOpen);
          button.setAttribute("aria-expanded", String(isDropdownOpen));
          if (isDropdownOpen) {
            renderPopover(button, true);
          } else {
            closeDropdown();
          }
        }
      },
      [
        svgPath(ICON_LIST, 16, "tl-channel-btn-icon"),
        el("span", { className: "tl-channel-btn-label", text: btnLabel }),
        svgPath(ICON_CARET, 14, "tl-channel-btn-caret")
      ]
    );

    wrap.appendChild(button);

    if (isDropdownOpen) {
      renderPopover(button, false);
    }
  }

  function handleDocumentClick(e) {
    if (!isDropdownOpen) return;
    // Ignore clicks whose target was detached by an internal popover re-render
    if (!document.contains(e.target)) return;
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
    renderButton(true);

    Storage.subscribe((nextState) => {
      currentState = nextState;
      renderButton(true);
    });

    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleKeyDown);
  }

  function onRouteOrDomChange() {
    if (!currentState) return;
    const nextChannel = DOM.getCurrentChannelInfo();
    if (nextChannel?.login !== currentChannel?.login) {
      closeDropdown();
      renderButton(true);
      return;
    }
    renderButton(false);
  }

  globalThis.TwitchListsChannelButton = {
    init,
    renderButton,
    onRouteOrDomChange,
    closeDropdown
  };
})();
