(() => {
  const Sidebar = globalThis.TwitchListsSidebar;
  const ChannelButton = globalThis.TwitchListsChannelButton;

  let lastUrl = location.href;
  let debounceTimer = null;

  function scheduleUpdate() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      Sidebar.onDomMutated();
      ChannelButton.onRouteOrDomChange();
    }, 250);
  }

  function checkUrlChange() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      ChannelButton.closeDropdown();
      scheduleUpdate();
    }
  }

  async function bootstrap() {
    await Sidebar.init();
    await ChannelButton.init();

    const observer = new MutationObserver((mutations) => {
      const isOnlyOurOwnDom = mutations.every((m) => {
        const target = m.target instanceof Element ? m.target : m.target?.parentElement;
        return Boolean(
          target?.closest("#tl-sidebar-root, #tl-channel-btn-wrap, #tl-channel-popover") ||
            (m.addedNodes.length > 0 &&
              [...m.addedNodes].every(
                (n) =>
                  n instanceof Element &&
                  (n.id === "tl-channel-popover" ||
                    n.id === "tl-sidebar-root" ||
                    n.id === "tl-channel-btn-wrap")
              )) ||
            (m.removedNodes.length > 0 &&
              [...m.removedNodes].every(
                (n) =>
                  n instanceof Element &&
                  (n.id === "tl-channel-popover" ||
                    n.id === "tl-sidebar-root" ||
                    n.id === "tl-channel-btn-wrap")
              ))
        );
      });
      if (isOnlyOurOwnDom) return;
      checkUrlChange();
      scheduleUpdate();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    window.addEventListener("popstate", () => {
      checkUrlChange();
    });

    // Lightweight fallback poll for SPA transitions that don't mutate body immediately
    setInterval(checkUrlChange, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
