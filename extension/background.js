const api = globalThis.browser || globalThis.chrome;

const GQL_ENDPOINT = "https://gql.twitch.tv/gql";
const TWITCH_WEB_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
const CACHE_TTL_MS = 60 * 1000;
const BATCH_SIZE = 25;

// In-memory cache: login -> { data, fetchedAt }
const statusCache = new Map();

function sanitizeLogin(login) {
  return String(login || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
}

async function fetchBatchFromGql(logins) {
  if (!logins.length) return {};

  const queryParts = logins.map(
    (login, idx) =>
      `u${idx}: user(login: "${login}") {
        login
        displayName
        profileImageURL(width: 70)
        stream {
          viewersCount
          title
          game {
            displayName
          }
        }
      }`
  );

  const query = `query { ${queryParts.join("\n")} }`;

  const response = await fetch(GQL_ENDPOINT, {
    method: "POST",
    headers: {
      "Client-ID": TWITCH_WEB_CLIENT_ID,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ query })
  });

  if (!response.ok) {
    throw new Error(`GQL HTTP ${response.status}`);
  }

  const json = await response.json();
  const results = {};
  const data = json?.data || {};
  const now = Date.now();

  logins.forEach((login, idx) => {
    const user = data[`u${idx}`];
    if (!user) {
      results[login] = {
        login,
        displayName: login,
        avatar: "",
        isLive: false,
        viewers: 0,
        game: "",
        title: "",
        exists: false
      };
    } else {
      const stream = user.stream;
      results[login] = {
        login: user.login.toLowerCase(),
        displayName: user.displayName || login,
        avatar: user.profileImageURL || "",
        isLive: Boolean(stream),
        viewers: stream?.viewersCount || 0,
        game: stream?.game?.displayName || "",
        title: stream?.title || "",
        exists: true
      };
    }
    statusCache.set(login, { data: results[login], fetchedAt: now });
  });

  return results;
}

async function fetchStreamersStatus(rawLogins, forceRefresh = false) {
  const uniqueLogins = [...new Set((rawLogins || []).map(sanitizeLogin).filter(Boolean))];
  const now = Date.now();
  const output = {};
  const toFetch = [];

  for (const login of uniqueLogins) {
    const cached = statusCache.get(login);
    if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
      output[login] = cached.data;
    } else {
      toFetch.push(login);
    }
  }

  for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
    const batch = toFetch.slice(i, i + BATCH_SIZE);
    try {
      const batchResult = await fetchBatchFromGql(batch);
      Object.assign(output, batchResult);
    } catch (err) {
      console.warn("[Twitch Lists] GQL batch fetch failed:", err);
      for (const login of batch) {
        const stale = statusCache.get(login);
        if (stale) {
          output[login] = stale.data;
        }
      }
    }
  }

  return output;
}

api.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") return undefined;

  if (message.type === "FETCH_STREAMERS_STATUS") {
    return fetchStreamersStatus(message.logins, Boolean(message.forceRefresh)).then((statuses) => ({
      ok: true,
      statuses
    }));
  }

  return undefined;
});
