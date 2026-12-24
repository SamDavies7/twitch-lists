(() => {
  const RESERVED_ROUTES = new Set([
    "",
    "directory",
    "downloads",
    "drops",
    "friends",
    "inventory",
    "jobs",
    "messages",
    "moderator",
    "p",
    "payments",
    "popout",
    "prime",
    "search",
    "settings",
    "store",
    "subscriptions",
    "turbo",
    "u",
    "videos",
    "wallet",
    "watching",
    "activity",
    "clips"
  ]);

  function parseViewerText(text) {
    if (!text) return 0;
    const cleaned = text.trim().toUpperCase().replace(/,/g, "");
    const match = cleaned.match(/^([\d.]+)\s*([KM])?$/);
    if (!match) return 0;
    const num = parseFloat(match[1]);
    if (Number.isNaN(num)) return 0;
    if (match[2] === "M") return Math.round(num * 1_000_000);
    if (match[2] === "K") return Math.round(num * 1_000);
    return Math.round(num);
  }

  function formatViewers(count) {
    const n = Number(count) || 0;
    if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 10_000) return `${(Math.round(n / 100) / 10).toFixed(1).replace(/\.0$/, "")}K`;
    if (n >= 1_000) return `${(Math.round(n / 100) / 10).toFixed(1)}K`;
    return String(n);
  }

  function findSideNavRoot() {
    return (
      document.querySelector('[data-test-selector="side-nav"]') ||
      document.querySelector(".side-nav") ||
      document.querySelector("nav.side-nav") ||
      document.querySelector('[aria-label="Left Navigation"]')
    );
  }

  function findFollowedSection() {
    const sideNav = findSideNavRoot() || document;

    // Primary Twitch selector for the Followed Channels section
    const byAria = sideNav.querySelector(
      '.side-nav-section[aria-label*="Followed" i], [aria-label="Followed Channels"]'
    );
    if (byAria) {
      return byAria.closest(".side-nav-section") || byAria;
    }

    // Fallback: locate heading text "Followed Channels" / "For You"
    const sections = sideNav.querySelectorAll(".side-nav-section");
    for (const section of sections) {
      const heading = section.querySelector("h2, h3, [data-a-target='side-nav-header-expanded']");
      if (heading && /followed channels/i.test(heading.textContent || "")) {
        return section;
      }
    }

    // Fallback: first .side-nav-section inside the sidebar
    if (sections.length > 0) {
      return sections[0];
    }

    return null;
  }

  function isSidebarCollapsed() {
    const sideNav = findSideNavRoot();
    if (!sideNav) return false;
    if (sideNav.classList.contains("side-nav--collapsed")) return true;
    const rect = sideNav.getBoundingClientRect();
    return rect.width > 0 && rect.width < 110;
  }

  function scrapeFollowedSidebar() {
    const map = {};
    const sideNav = findSideNavRoot();
    if (!sideNav) return map;

    const cards = sideNav.querySelectorAll('[data-a-target="side-nav-card-link"]');
    for (const link of cards) {
      // Skip our own custom sidebar cards
      if (link.closest("#tl-sidebar-root")) continue;

      const href = link.getAttribute("href") || "";
      const match = href.match(/^\/([a-zA-Z0-9_]+)(?:\/|$)/);
      if (!match) continue;
      const login = match[1].toLowerCase();

      const titleEl = link.querySelector('[data-a-target="side-nav-title"]');
      const gameEl = link.querySelector('[data-a-target="side-nav-game-title"]');
      const liveStatusEl = link.querySelector('[data-a-target="side-nav-live-status"]');
      const avatarEl = link.querySelector("img");

      const statusText = (liveStatusEl?.textContent || "").trim();
      const isOfflineText = /offline/i.test(statusText);
      const hasLiveDot = Boolean(
        link.querySelector(".tw-channel-status-indicator--live, [class*='sc-'][class*='live']") ||
          (liveStatusEl && statusText && !isOfflineText)
      );
      const isLive = hasLiveDot && !isOfflineText;
      const viewers = isLive ? parseViewerText(statusText) : 0;

      map[login] = {
        login,
        displayName: (titleEl?.textContent || login).trim(),
        avatar: avatarEl?.getAttribute("src") || "",
        isLive,
        viewers,
        game: isLive ? (gameEl?.textContent || "").trim() : "",
        title: ""
      };
    }

    return map;
  }

  function applyDuplicateHiding(listedLogins, shouldHide) {
    const sideNav = findSideNavRoot();
    if (!sideNav) return;

    const cards = sideNav.querySelectorAll('[data-a-target="side-nav-card-link"]');
    for (const link of cards) {
      if (link.closest("#tl-sidebar-root")) continue;
      const cardContainer = link.closest(".side-nav-card") || link.parentElement;
      if (!cardContainer) continue;

      const href = link.getAttribute("href") || "";
      const match = href.match(/^\/([a-zA-Z0-9_]+)(?:\/|$)/);
      const login = match ? match[1].toLowerCase() : "";

      if (shouldHide && login && listedLogins.has(login)) {
        cardContainer.classList.add("tl-hidden-duplicate");
      } else {
        cardContainer.classList.remove("tl-hidden-duplicate");
      }
    }
  }

  function getCurrentChannelInfo() {
    const pathname = window.location.pathname || "/";
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 0) return null;

    // Handle /<channel>, /<channel>/home, /<channel>/about, /<channel>/videos, /<channel>/clips, /<channel>/schedule
    const first = segments[0].toLowerCase();
    if (RESERVED_ROUTES.has(first)) return null;
    if (!/^[a-z0-9_]{2,30}$/.test(first)) return null;

    // Try reading display name & avatar from the channel info header
    const headerNameEl =
      document.querySelector(".channel-info-content h1") ||
      document.querySelector('[data-a-target="stream-title"]')?.closest(".channel-info-content")?.querySelector("h1") ||
      document.querySelector("h1.tw-title");

    const headerAvatarEl =
      document.querySelector('.channel-info-content img.tw-image-avatar') ||
      document.querySelector('.channel-root__info img.tw-image-avatar') ||
      document.querySelector(`[data-a-target="user-channel-header-item"] img`);

    const displayName = (headerNameEl?.textContent || first).trim();
    const avatar = headerAvatarEl?.getAttribute("src") || "";

    return {
      login: first,
      displayName: displayName || first,
      avatar
    };
  }

  function findChannelActionBar() {
    // Prefer inserting next to the Follow / Unfollow button in the channel header
    const followBtn =
      document.querySelector('[data-a-target="follow-button"]') ||
      document.querySelector('[data-a-target="unfollow-button"]');

    if (followBtn) {
      // Walk up a couple of wrapper divs to the horizontal action bar
      let node = followBtn.parentElement;
      for (let i = 0; i < 4 && node; i++) {
        const style = window.getComputedStyle(node);
        if (style.display === "flex" && style.flexDirection !== "column") {
          return { container: node, anchor: followBtn };
        }
        node = node.parentElement;
      }
      return { container: followBtn.parentElement, anchor: followBtn };
    }

    // Fallback: Subscribe button container
    const subBtn =
      document.querySelector('[data-a-target="subscribe-button"]') ||
      document.querySelector('[data-a-target="gift-button"]');
    if (subBtn && subBtn.parentElement) {
      return { container: subBtn.parentElement, anchor: subBtn };
    }

    return null;
  }

  globalThis.TwitchListsDOM = {
    parseViewerText,
    formatViewers,
    findSideNavRoot,
    findFollowedSection,
    isSidebarCollapsed,
    scrapeFollowedSidebar,
    applyDuplicateHiding,
    getCurrentChannelInfo,
    findChannelActionBar
  };
})();
