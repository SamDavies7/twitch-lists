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

    const observer = new MutationObserver(() => {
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
