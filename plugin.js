// ============================================================================
// SponsorSkipTube 0.0.1
//
// Datos de SponsorBlock:
//   © SponsorBlock y contribuyentes
//   Licencia: CC BY-NC-SA 4.0
//   https://creativecommons.org/licenses/by-nc-sa/4.0/
//   API: https://sponsor.ajay.app
//   Este complemento consulta la API de SponsorBlock únicamente para obtener
//   segmentos y saltarlos. No modifica ni redistribuye la base de datos.
// ============================================================================

const PLUGIN_VERSION = "0.0.1";
const SPONSOR_ENDPOINT = "https://sponsor.ajay.app/api/skipSegments";

const VALID_SB_CATEGORIES = new Set([
  "sponsor",
  "selfpromo",
  "interaction",
  "intro",
  "outro",
  "preview",
  "music_offtopic",
  "fill",
  "poi_highlight",
  "chapter",
  "sponsored_segment",
  "exclusive_access"
]);

const SEGMENT_TYPE_TABLE = Object.freeze({
  intro: "intro",
  outro: "credits",
  preview: "preview",
  sponsor: "recap",
  selfpromo: "recap",
  interaction: "recap",
  music_offtopic: "recap",
  fill: "recap",
  poi_highlight: "recap",
  chapter: "recap",
  sponsored_segment: "recap",
  exclusive_access: "recap"
});

// ----------------------------------------------------------------------------
// Configuración y región automática
// ----------------------------------------------------------------------------
class PluginSettings {
  static text(key, fallback) {
    try {
      const raw = kino.config.get(key);
      if (raw === undefined || raw === null) return fallback;
      return String(raw).trim();
    } catch (_) {
      return fallback;
    }
  }

  static flag(key, fallback) {
    try {
      const raw = kino.config.get(key);
      if (raw === undefined || raw === null) return fallback;
      if (typeof raw === "boolean") return raw;
      const normalized = String(raw).trim().toLowerCase();
      return normalized !== "" && normalized !== "0" && normalized !== "false" && normalized !== "no";
    } catch (_) {
      return fallback;
    }
  }

  static region() {
    try {
      const parts = String(kino.lang || "").split("-");
      if (parts.length >= 2 && /^[A-Za-z]{2}$/.test(parts[1])) {
        return parts[1].toUpperCase();
      }
    } catch (_) {}
    return "US";
  }

  static qualityTarget() {
    const raw = PluginSettings.text("calidad", "auto").toLowerCase();
    if (raw === "auto") return 0;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  static sponsorEnabled() {
    return PluginSettings.flag("sponsorblock", true);
  }

  static sponsorCategories() {
    const raw = PluginSettings.text(
      "sb_categorias",
      "sponsor,selfpromo,interaction,intro,outro,preview,music_offtopic"
    );
    const parsed = raw
      .split(",")
      .map(entry => entry.trim().toLowerCase())
      .filter(entry => entry && VALID_SB_CATEGORIES.has(entry));

    return parsed.length > 0
      ? parsed
      : ["sponsor", "selfpromo", "interaction", "intro", "outro", "preview", "music_offtopic"];
  }
}

// ----------------------------------------------------------------------------
// Capa HTTP
// ----------------------------------------------------------------------------
class HttpGateway {
  static normalizeHeaders(source) {
    const result = {};
    if (!source || typeof source !== "object") return result;
    for (const [key, value] of Object.entries(source)) {
      result[key.toLowerCase()] = value;
    }
    return result;
  }

  static async requestJson(url, config = {}) {
    const headers = HttpGateway.normalizeHeaders(config.headers);
    const request = {
      method: config.method || "GET",
      headers,
      timeoutMs: config.timeoutMs || 12000
    };

    if (config.payload !== undefined) {
      request.body = JSON.stringify(config.payload);
      if (!headers["content-type"]) headers["content-type"] = "application/json";
    } else if (typeof config.body === "string") {
      request.body = config.body;
    }

    const response = await kino.fetch(url, request);
    if (!response.ok) {
      const failure = new Error(`HTTP ${response.status}`);
      failure.status = response.status;
      throw failure;
    }
    return await response.json();
  }
}

// ----------------------------------------------------------------------------
// Perfiles Innertube
// ----------------------------------------------------------------------------
const INNERTUBE_KEYS = Object.freeze({
  ANDROID: "AIzaSyA8eiZmM1FaDVjRyDfZTLQEjFIgb6DAlf0",
  IOS: "AIzaSyB-63vPrdThhKuerbB2N_l7Kwwcxj6yUAc",
  WEB: "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8"
});

const CLIENT_BLUEPRINTS = {
  vision: () => ({
    key: null,
    clientNumber: "28",
    client: {
      clientName: "ANDROID_VR",
      clientVersion: "1.65.10",
      deviceMake: "Oculus",
      deviceModel: "Quest 3",
      androidSdkVersion: 32,
      osName: "Android",
      osVersion: "12L",
      hl: "es-419",
      gl: PluginSettings.region(),
      userAgent: "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
    }
  }),

  apple: () => ({
    key: INNERTUBE_KEYS.IOS,
    clientNumber: "5",
    client: {
      clientName: "IOS",
      clientVersion: "21.26.4",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.2.22D82",
      hl: "es-419",
      gl: PluginSettings.region(),
      userAgent: "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
    }
  }),

  mobile: () => ({
    key: INNERTUBE_KEYS.ANDROID,
    clientNumber: "3",
    client: {
      clientName: "ANDROID",
      clientVersion: "21.26.364",
      androidSdkVersion: 30,
      osName: "Android",
      osVersion: "11",
      hl: "es-419",
      gl: PluginSettings.region(),
      userAgent: "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip"
    }
  }),

  safari: () => ({
    key: INNERTUBE_KEYS.WEB,
    clientNumber: "1",
    client: {
      clientName: "WEB",
      clientVersion: "2.20260708.00.00",
      hl: "es-419",
      gl: PluginSettings.region(),
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.5 Safari/605.1.15,gzip(gfe)"
    }
  }),

  browser: () => ({
    key: INNERTUBE_KEYS.WEB,
    clientNumber: "1",
    client: {
      clientName: "WEB",
      clientVersion: "2.20250210.05.00",
      hl: "es-419",
      gl: PluginSettings.region(),
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36"
    }
  })
};

class InnertubeTransport {
  static async invoke(profileName, endpoint, body = {}) {
    const profile = CLIENT_BLUEPRINTS[profileName]();
    const query = profile.key
      ? `?prettyPrint=false&key=${profile.key}`
      : "?prettyPrint=false";

    const payload = {
      context: { client: profile.client },
      ...body
    };

    return await HttpGateway.requestJson(
      `https://www.youtube.com/youtubei/v1/${endpoint}${query}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": "es-419,es;q=0.8",
          "User-Agent": profile.client.userAgent,
          "X-YouTube-Client-Name": profile.clientNumber,
          "X-YouTube-Client-Version": profile.client.clientVersion
        },
        payload,
        timeoutMs: 15000
      }
    );
  }
}

// ----------------------------------------------------------------------------
// Utilidades de inspección de respuestas
// ----------------------------------------------------------------------------
class ResponseScanner {
  static collect(root, targetKeys, limit = 100) {
    const output = [];
    const queue = [{ node: root, depth: 0 }];
    const seen = new WeakSet();

    while (queue.length > 0 && output.length < limit) {
      const current = queue.shift();
      const node = current.node;

      if (!node || typeof node !== "object" || current.depth > 30) continue;
      if (seen.has(node)) continue;
      seen.add(node);

      if (Array.isArray(node)) {
        for (let index = 0; index < node.length; index++) {
          queue.push({ node: node[index], depth: current.depth + 1 });
        }
        continue;
      }

      for (const [key, value] of Object.entries(node)) {
        if (value === null || typeof value !== "object") continue;

        if (targetKeys.has(key)) {
          output.push({ key, value });
          if (output.length >= limit) break;
          continue;
        }

        queue.push({ node: value, depth: current.depth + 1 });
      }
    }

    return output;
  }

  static continuationToken(root) {
    const matches = ResponseScanner.collect(
      root,
      new Set(["continuationCommand", "nextContinuationData"]),
      30
    );

    for (const match of matches) {
      const token = match.value && match.value.token;
      if (typeof token === "string" && token.length > 0) return token;
    }
    return null;
  }

  static text(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    if (typeof value.simpleText === "string") return value.simpleText;
    if (Array.isArray(value.runs)) {
      return value.runs
        .map(part => (part && typeof part.text === "string" ? part.text : ""))
        .join("");
    }
    return "";
  }

  static durationMinutes(label) {
    if (!label) return 0;
    const clean = String(label).trim();

    if (/^\d+(?::\d+)+$/.test(clean)) {
      const pieces = clean.split(":").map(part => parseInt(part, 10) || 0);
      let seconds = 0;
      for (const piece of pieces) seconds = seconds * 60 + piece;
      return Math.max(1, Math.round(seconds / 60));
    }
    return 0;
  }

  static bestThumbnail(node) {
    let candidates = node;
    if (node && !Array.isArray(node) && Array.isArray(node.thumbnails)) {
      candidates = node.thumbnails;
    }
    if (!Array.isArray(candidates)) return "";

    let best = "";
    let bestWidth = -1;

    for (const candidate of candidates) {
      if (!candidate || typeof candidate.url !== "string") continue;
      if (!candidate.url.startsWith("https://")) continue;
      const width = typeof candidate.width === "number" ? candidate.width : 0;
      if (width > bestWidth) {
        bestWidth = width;
        best = candidate.url;
      }
    }
    return best;
  }
}

// ----------------------------------------------------------------------------
// Constructores de elementos Kino
// ----------------------------------------------------------------------------
class ItemFactory {
  static video(renderer) {
    if (!renderer || typeof renderer.videoId !== "string" || !renderer.videoId) {
      return null;
    }

    const id = renderer.videoId;
    const title = ResponseScanner.text(renderer.title) || "Video de YouTube";
    const item = {
      id: `yt.v.${id}`,
      ref: `v:${id}`,
      title,
      kind: "movie"
    };

    const poster = ResponseScanner.bestThumbnail(renderer.thumbnail);
    if (poster) item.poster = poster;

    const channel =
      ResponseScanner.text(renderer.ownerText) ||
      ResponseScanner.text(renderer.longBylineText);

    if (channel) item.originalTitle = channel.slice(0, 120);

    const views =
      ResponseScanner.text(renderer.viewCountText) ||
      ResponseScanner.text(renderer.shortViewCountText);

    const published = ResponseScanner.text(renderer.publishedTimeText);
    const snippet = ResponseScanner.text(renderer.descriptionSnippet);

    const parts = [];
    if (channel) parts.push(`Canal: ${channel}`);
    if (views) parts.push(views);
    if (published) parts.push(published);
    if (snippet) parts.push(snippet);

    if (parts.length > 0) item.overview = parts.join(" · ").slice(0, 300);

    const minutes = ResponseScanner.durationMinutes(
      ResponseScanner.text(renderer.lengthText)
    );
    if (minutes > 0) item.runtimeMinutes = minutes;

    return item;
  }

  static fromVideoId(videoId, title = "Video de YouTube") {
    return {
      id: `yt.v.${videoId}`,
      ref: `v:${videoId}`,
      title,
      kind: "movie",
      poster: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    };
  }
}

// ----------------------------------------------------------------------------
// Resolución de formatos
// ----------------------------------------------------------------------------
class StreamPlanner {
  static heightOf(format) {
    if (typeof format.height === "number") return format.height;
    if (typeof format.qualityLabel === "string") {
      const match = format.qualityLabel.match(/(\d+)p/);
      if (match) return parseInt(match[1], 10);
    }
    return 0;
  }

  static isVideo(format) {
    return String(format.mimeType || "").startsWith("video/");
  }

  static isAudio(format) {
    return String(format.mimeType || "").startsWith("audio/");
  }

  static normalize(rawFormats) {
    const entries = [];

    for (const raw of rawFormats) {
      if (!raw || typeof raw.url !== "string" || !raw.url.startsWith("https://")) {
        continue;
      }

      const video = StreamPlanner.isVideo(raw);
      const audio = StreamPlanner.isAudio(raw);
      if (!video && !audio) continue;

      entries.push({
        url: raw.url,
        mime: String(raw.mimeType || ""),
        height: StreamPlanner.heightOf(raw),
        bitrate: Number(raw.bitrate) || 0,
        video,
        audio,
        hasAudio: video && Boolean(raw.audioQuality)
      });
    }

    return entries;
  }

  static pickByTarget(sorted, targetHeight, predicate) {
    const filtered = sorted.filter(predicate);
    if (filtered.length === 0) return null;
    if (targetHeight === 0) return filtered[0];

    const underTarget = filtered.find(entry => entry.height <= targetHeight);
    return underTarget || filtered[filtered.length - 1];
  }

  static build(rawFormats) {
    const target = PluginSettings.qualityTarget();
    const entries = StreamPlanner.normalize(rawFormats);

    const combined = entries
      .filter(entry => entry.video && entry.hasAudio)
      .sort((a, b) => b.height - a.height);

    const videoOnly = entries
      .filter(entry => entry.video && !entry.hasAudio)
      .sort((a, b) => b.height - a.height);

    const audioOnly = entries
      .filter(entry => entry.audio)
      .sort((a, b) => b.bitrate - a.bitrate);

    if (combined.length > 0) {
      const chosen = StreamPlanner.pickByTarget(
        combined,
        target,
        entry => entry.height > 0 || target === 0
      );

      const primary = chosen || combined[0];
      const stream = {
        url: primary.url,
        label: primary.height > 0 ? `${primary.height}p` : "Video"
      };
      if (primary.mime.startsWith("video/")) stream.mime = "video/mp4";

      const extras = [];

      if (target > primary.height && videoOnly.length > 0) {
        const highVideo = StreamPlanner.pickByTarget(
          videoOnly,
          target,
          entry => entry.height > 0
        );
        if (highVideo && highVideo.height > primary.height) {
          extras.push({
            url: highVideo.url,
            label: `${highVideo.height}p`
          });
        }
      }

      const bestAudio = audioOnly[0];
      if (bestAudio) {
        extras.push({
          url: bestAudio.url,
          label: "Audio"
        });
      }

      if (extras.length > 0) stream.alternatives = extras;
      return stream;
    }

    if (videoOnly.length > 0) {
      const primary = StreamPlanner.pickByTarget(
        videoOnly,
        target,
        entry => entry.height > 0 || target === 0
      );

      const stream = {
        url: primary.url,
        label: primary.height > 0 ? `${primary.height}p` : "Video",
        mime: "video/mp4"
      };

      const alternatives = [];
      if (audioOnly.length > 0) {
        alternatives.push({
          url: audioOnly[0].url,
          label: "Audio"
        });
      }

      if (alternatives.length > 0) stream.alternatives = alternatives;
      return stream;
    }

    if (audioOnly.length > 0) {
      return {
        url: audioOnly[0].url,
        label: "Audio"
      };
    }

    return null;
  }
}

// ----------------------------------------------------------------------------
// SponsorBlock: segmentos
// ----------------------------------------------------------------------------
function extractVideoId(query) {
  if (!query) return null;

  if (typeof query.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(query.videoId)) {
    return query.videoId;
  }

  const ref = String(query.ref || query.videoRef || query.id || "");
  const direct = ref.match(/^v:([A-Za-z0-9_-]{11})$/);
  if (direct) return direct[1];

  const suffix = ref.match(/([A-Za-z0-9_-]{11})$/);
  if (suffix) return suffix[1];

  return null;
}

function extractVideoIdFromUrl(text) {
  if (!text) return null;
  const match = String(text).match(
    /(?:youtube\.com\/(?:watch\?[^ ]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export async function segments(query) {
  if (!PluginSettings.sponsorEnabled()) return [];

  const videoId = extractVideoId(query);
  if (!videoId) return [];

  const categories = PluginSettings.sponsorCategories();
  const endpoint =
    `${SPONSOR_ENDPOINT}?videoID=${encodeURIComponent(videoId)}` +
    `&categories=${encodeURIComponent(JSON.stringify(categories))}`;

  try {
    const response = await kino.fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      timeoutMs: 6000
    });

    if (!response.ok) return [];

    const data = await response.json();
    const list = Array.isArray(data) ? data : (data && data.segments ? data.segments : []);

    return list
      .filter(entry => entry && Array.isArray(entry.segment) && entry.segment.length === 2)
      .map(entry => {
        const category = String(entry.category || "").toLowerCase();
        return {
          type: SEGMENT_TYPE_TABLE[category] || "recap",
          startMs: Math.max(0, Math.round(entry.segment[0] * 1000)),
          endMs: Math.max(0, Math.round(entry.segment[1] * 1000))
        };
      })
      .filter(entry => entry.endMs > entry.startMs)
      .sort((a, b) => a.startMs - b.startMs);
  } catch (_) {
    return [];
  }
}

// ----------------------------------------------------------------------------
// Capacidad: resolve
// ----------------------------------------------------------------------------
export async function resolve(ref) {
  const match = String(ref || "").match(/^v:([A-Za-z0-9_-]{11})$/);
  if (!match) throw new Error(`Referencia inválida: ${ref}`);
  const videoId = match[1];

  const profileOrder = ["vision", "apple", "mobile", "safari"];
  let lastFailure = null;

  for (const profile of profileOrder) {
    try {
      const payload = await InnertubeTransport.invoke(profile, "player", {
        videoId,
        contentCheckOk: true,
        racyCheckOk: true
      });

      const streaming = payload && payload.streamingData;
      if (!streaming) {
        lastFailure = new Error("Sin datos de streaming");
        continue;
      }

      const rawFormats = [];
      if (Array.isArray(streaming.formats)) {
        rawFormats.push(...streaming.formats);
      }
      if (Array.isArray(streaming.adaptiveFormats)) {
        rawFormats.push(...streaming.adaptiveFormats);
      }

      const stream = StreamPlanner.build(rawFormats);
      if (!stream) {
        lastFailure = new Error("Sin formatos utilizables");
        continue;
      }

      return stream;
    } catch (error) {
      lastFailure = error;
    }
  }

  throw new Error(
    `No se pudo resolver el video: ${lastFailure ? lastFailure.message : "error desconocido"}`
  );
}

// ----------------------------------------------------------------------------
// Búsqueda
// ----------------------------------------------------------------------------
async function searchViaInnertube(term, cursor, limit) {
  const body = cursor ? { continuation: cursor } : { query: term };
  const payload = await InnertubeTransport.invoke("mobile", "search", body);

  const rendererKeys = new Set([
    "videoRenderer",
    "videoWithContextRenderer",
    "gridVideoRenderer",
    "compactVideoRenderer"
  ]);

  const matches = ResponseScanner.collect(payload, rendererKeys, 80);
  const items = [];
  const usedIds = new Set();

  for (const match of matches) {
    const item = ItemFactory.video(match.value);
    if (!item || usedIds.has(item.id)) continue;
    usedIds.add(item.id);
    items.push(item);
    if (items.length >= limit) break;
  }

  return {
    items,
    next: ResponseScanner.continuationToken(payload)
  };
}

async function searchViaInvidious(term, limit) {
  const instances = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://invidious.tiekoetter.com"
  ];

  for (const base of instances) {
    try {
      const payload = await HttpGateway.requestJson(
        `${base}/api/v1/search?q=${encodeURIComponent(term)}&type=video`,
        {
          method: "GET",
          headers: { Accept: "application/json" },
          timeoutMs: 6000
        }
      );

      const list = Array.isArray(payload) ? payload : [];
      const items = [];

      for (const entry of list) {
        if (!entry || typeof entry.videoId !== "string" || entry.videoId.length !== 11) {
          continue;
        }

        const item = {
          id: `yt.v.${entry.videoId}`,
          ref: `v:${entry.videoId}`,
          title: String(entry.title || "Video de YouTube"),
          kind: "movie"
        };

        if (Array.isArray(entry.videoThumbnails)) {
          const poster = ResponseScanner.bestThumbnail({
            thumbnails: entry.videoThumbnails
          });
          if (poster) item.poster = poster;
        }

        if (entry.author) item.originalTitle = String(entry.author).slice(0, 120);
        if (entry.lengthSeconds > 0) {
          item.runtimeMinutes = Math.max(1, Math.round(entry.lengthSeconds / 60));
        }

        items.push(item);
        if (items.length >= limit) break;
      }

      if (items.length > 0) return { items, next: null };
    } catch (_) {
      continue;
    }
  }

  return { items: [] };
}

export async function search(query) {
  const term = query && query.q ? String(query.q).trim() : "";
  const cursor =
    query && typeof query.cursor === "string" && query.cursor.length > 0
      ? query.cursor
      : null;

  if (!term) return { items: [] };

  if (!cursor) {
    const directId = extractVideoIdFromUrl(term);
    if (directId) {
      return { items: [ItemFactory.fromVideoId(directId)] };
    }
  }

  try {
    return await searchViaInnertube(term, cursor, 30);
  } catch (_) {
    if (cursor) return { items: [] };
    return await searchViaInvidious(term, 30);
  }
}

// ----------------------------------------------------------------------------
// Home
// ----------------------------------------------------------------------------
export async function home() {
  try {
    const payload = await InnertubeTransport.invoke("browser", "browse", {
      browseId: "FEtrending",
      params: "CgIIQhABOABCFRgBGg0IAxIHIAGQAQAoAzAB"
    });

    const matches = ResponseScanner.collect(
      payload,
      new Set(["videoRenderer", "gridVideoRenderer", "compactVideoRenderer"]),
      60
    );

    const items = [];
    const used = new Set();

    for (const match of matches) {
      const item = ItemFactory.video(match.value);
      if (!item || used.has(item.id)) continue;
      used.add(item.id);
      items.push(item);
      if (items.length >= 20) break;
    }

    if (items.length > 0) {
      return [
        {
          id: "yt.trending",
          title: "Tendencias",
          items
        }
      ];
    }
  } catch (_) {}

  return [];
}

// ----------------------------------------------------------------------------
// Browse
// ----------------------------------------------------------------------------
export async function browse(_id) {
  return {
    items: [
      { id: "yt.cat.trending", ref: "cat:trending", title: "Tendencias", kind: "series" },
      { id: "yt.cat.music", ref: "cat:music", title: "Música", kind: "series" },
      { id: "yt.cat.gaming", ref: "cat:gaming", title: "Juegos", kind: "series" },
      { id: "yt.cat.news", ref: "cat:news", title: "Noticias", kind: "series" }
    ]
  };
}

// ----------------------------------------------------------------------------
// Episodes
// ----------------------------------------------------------------------------
export async function episodes(ref) {
  const match = String(ref || "").match(/^pl:([A-Za-z0-9_-]+)$/);
  if (!match) return { episodes: [] };

  try {
    const payload = await InnertubeTransport.invoke("mobile", "browse", {
      browseId: `VL${match[1]}`
    });

    const matches = ResponseScanner.collect(
      payload,
      new Set(["playlistVideoRenderer", "videoRenderer"]),
      120
    );

    const items = [];
    const used = new Set();

    for (const entry of matches) {
      const item = ItemFactory.video(entry.value);
      if (!item || used.has(item.id)) continue;
      used.add(item.id);
      items.push(item);
    }

    return { episodes: items };
  } catch (_) {
    return { episodes: [] };
  }
}