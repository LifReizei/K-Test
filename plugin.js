// ============================================================================
// SponsorSkipTube 0.1.0 — YouTube anónimo para Kino
//
// Datos de SponsorBlock:
//   © SponsorBlock y contribuyentes
//   Licencia: CC BY-NC-SA 4.0
//   https://creativecommons.org/licenses/by-nc-sa/4.0/
//   API: https://sponsor.ajay.app
// ============================================================================

var PLUGIN_VERSION = "0.1.0";
var SPONSOR_ENDPOINT = "https://sponsor.ajay.app/api/skipSegments";

var VALID_SB_CATEGORIES = [
  "sponsor", "selfpromo", "interaction", "intro", "outro",
  "preview", "music_offtopic", "fill", "poi_highlight",
  "chapter", "sponsored_segment", "exclusive_access"
];

var SEGMENT_TYPE_TABLE = {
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
};

// ---------- Configuración ----------
function configText(key, fallback) {
  try {
    var raw = kino.config.get(key);
    if (raw === undefined || raw === null) return fallback;
    return String(raw).trim();
  } catch (e) {
    return fallback;
  }
}

function configFlag(key, fallback) {
  try {
    var raw = kino.config.get(key);
    if (raw === undefined || raw === null) return fallback;
    if (typeof raw === "boolean") return raw;
    var normalized = String(raw).trim().toLowerCase();
    return normalized !== "" && normalized !== "0" && normalized !== "false" && normalized !== "no";
  } catch (e) {
    return fallback;
  }
}

function getRegion() {
  try {
    var parts = String(kino.lang || "").split("-");
    if (parts.length >= 2 && /^[A-Za-z]{2}$/.test(parts[1])) {
      return parts[1].toUpperCase();
    }
  } catch (e) {}
  return "US";
}

function getQualityTarget() {
  var raw = configText("calidad", "auto").toLowerCase();
  if (raw === "auto") return 0;
  var parsed = parseInt(raw, 10);
  return (!isNaN(parsed) && parsed > 0) ? parsed : 0;
}

function sponsorEnabled() {
  return configFlag("sponsorblock", true);
}

function getSponsorCategories() {
  var raw = configText("sb_categorias", "sponsor,selfpromo,interaction,intro,outro,preview,music_offtopic");
  var parts = raw.split(",");
  var result = [];
  for (var i = 0; i < parts.length; i++) {
    var entry = parts[i].trim().toLowerCase();
    if (entry && VALID_SB_CATEGORIES.indexOf(entry) >= 0) {
      result.push(entry);
    }
  }
  if (result.length === 0) {
    return ["sponsor", "selfpromo", "interaction", "intro", "outro", "preview", "music_offtopic"];
  }
  return result;
}

// ---------- Capa HTTP ----------
function normalizeHeaders(source) {
  var result = {};
  if (!source || typeof source !== "object") return result;
  for (var key in source) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      result[key.toLowerCase()] = source[key];
    }
  }
  return result;
}

async function requestJson(url, config) {
  var headers = normalizeHeaders(config && config.headers);
  var request = {
    method: (config && config.method) || "GET",
    headers: headers,
    timeoutMs: (config && config.timeoutMs) || 12000
  };

  if (config && config.payload !== undefined) {
    request.body = JSON.stringify(config.payload);
    if (!headers["content-type"]) headers["content-type"] = "application/json";
  } else if (config && typeof config.body === "string") {
    request.body = config.body;
  }

  var response = await kino.fetch(url, request);
  if (!response.ok) {
    var failure = new Error("HTTP " + response.status);
    failure.status = response.status;
    throw failure;
  }
  return await response.json();
}

// ---------- Perfiles Innertube ----------
var INNERTUBE_KEYS = {
  ANDROID: "AIzaSyA8eiZmM1FaDVjRyDfZTLQEjFIgb6DAlf0",
  IOS: "AIzaSyB-63vPrdThhKuerbB2N_l7Kwwcxj6yUAc",
  WEB: "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8"
};

// Cliente VISIONOS: no requiere PO Token, pero sí visitorData.
var VISIONOS_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 " +
  "(KHTML, like Gecko) Version/18.0 Safari/605.1.15";

function buildClientProfile(kind) {
  var region = getRegion();

  if (kind === "visionos") {
    return {
      key: null,
      clientNumber: "101",
      client: {
        clientName: "VISIONOS",
        clientVersion: "1.0.0",
        deviceMake: "Apple",
        deviceModel: "RealityDevice14,1",
        osName: "visionOS",
        osVersion: "1.0",
        hl: "es-419",
        gl: region,
        userAgent: VISIONOS_USER_AGENT
      }
    };
  }

  if (kind === "vision") {
    return {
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
        gl: region,
        userAgent: "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
      }
    };
  }

  if (kind === "mobile") {
    return {
      key: INNERTUBE_KEYS.ANDROID,
      clientNumber: "3",
      client: {
        clientName: "ANDROID",
        clientVersion: "21.26.364",
        androidSdkVersion: 30,
        osName: "Android",
        osVersion: "11",
        hl: "es-419",
        gl: region,
        userAgent: "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip"
      }
    };
  }

  if (kind === "safari") {
    return {
      key: INNERTUBE_KEYS.WEB,
      clientNumber: "1",
      client: {
        clientName: "WEB",
        clientVersion: "2.20260708.00.00",
        hl: "es-419",
        gl: region,
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.5 Safari/605.1.15,gzip(gfe)"
      }
    };
  }

  return {
    key: INNERTUBE_KEYS.WEB,
    clientNumber: "1",
    client: {
      clientName: "WEB",
      clientVersion: "2.20250210.05.00",
      hl: "es-419",
      gl: region,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36"
    }
  };
}

async function invokeInnertube(profileName, endpoint, body) {
  var profile = buildClientProfile(profileName);
  var query = profile.key
    ? "?prettyPrint=false&key=" + profile.key
    : "?prettyPrint=false";

  var payload = { context: { client: profile.client } };
  if (body) {
    for (var k in body) {
      if (Object.prototype.hasOwnProperty.call(body, k)) {
        payload[k] = body[k];
      }
    }
  }

  return await requestJson(
    "https://www.youtube.com/youtubei/v1/" + endpoint + query,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept-Language": "es-419,es;q=0.8",
        "User-Agent": profile.client.userAgent,
        "X-YouTube-Client-Name": profile.clientNumber,
        "X-YouTube-Client-Version": profile.client.clientVersion
      },
      payload: payload,
      timeoutMs: 15000
    }
  );
}

// ---------- visitorData (necesario para VISIONOS) ----------
var VISITOR_DATA_KEY = "visitorData";
var VISITOR_DATA_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

async function getVisitorData(forceRefresh) {
  var cached = kino.storage.get(VISITOR_DATA_KEY);
  if (cached && !forceRefresh) {
    if (cached.ts && Date.now() - cached.ts < VISITOR_DATA_TTL_MS) {
      return cached.value;
    }
  }

  var profile = buildClientProfile("visionos");
  var payload = { context: { client: profile.client } };

  try {
    var response = await requestJson(
      "https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": profile.client.userAgent,
          "X-YouTube-Client-Name": profile.clientNumber,
          "X-YouTube-Client-Version": profile.client.clientVersion
        },
        payload: payload,
        timeoutMs: 10000
      }
    );

    var visitorData =
      response &&
      response.responseContext &&
      response.responseContext.visitorData;

    if (typeof visitorData === "string" && visitorData.length > 0) {
      kino.storage.set(VISITOR_DATA_KEY, { value: visitorData, ts: Date.now() });
      return visitorData;
    }
  } catch (e) {
    // Si falla, se intentará de nuevo en la próxima llamada.
  }

  return null;
}

// ---------- Utilidades de respuesta ----------
function collectNodes(root, targetKeys, limit) {
  var output = [];
  var queue = [{ node: root, depth: 0 }];
  var maxLimit = limit || 100;

  while (queue.length > 0 && output.length < maxLimit) {
    var current = queue.shift();
    var node = current.node;

    if (!node || typeof node !== "object" || current.depth > 30) continue;

    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) {
        queue.push({ node: node[i], depth: current.depth + 1 });
      }
      continue;
    }

    for (var key in node) {
      if (!Object.prototype.hasOwnProperty.call(node, key)) continue;
      var value = node[key];
      if (value === null || typeof value !== "object") continue;

      if (targetKeys.indexOf(key) >= 0) {
        output.push({ key: key, value: value });
        if (output.length >= maxLimit) break;
        continue;
      }

      queue.push({ node: value, depth: current.depth + 1 });
    }
  }

  return output;
}

function findContinuationToken(root) {
  var matches = collectNodes(root, ["continuationCommand", "nextContinuationData"], 30);
  for (var i = 0; i < matches.length; i++) {
    var token = matches[i].value && matches[i].value.token;
    if (typeof token === "string" && token.length > 0) return token;
  }
  return null;
}

function extractText(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value.simpleText === "string") return value.simpleText;
  if (Array.isArray(value.runs)) {
    var out = "";
    for (var i = 0; i < value.runs.length; i++) {
      var part = value.runs[i];
      if (part && typeof part.text === "string") out += part.text;
    }
    return out;
  }
  return "";
}

function parseDurationMinutes(label) {
  if (!label) return 0;
  var clean = String(label).trim();

  if (/^\d+(?::\d+)+$/.test(clean)) {
    var pieces = clean.split(":");
    var seconds = 0;
    for (var i = 0; i < pieces.length; i++) {
      seconds = seconds * 60 + (parseInt(pieces[i], 10) || 0);
    }
    return Math.max(1, Math.round(seconds / 60));
  }
  return 0;
}

function getBestThumbnail(node) {
  var candidates = node;
  if (node && !Array.isArray(node) && Array.isArray(node.thumbnails)) {
    candidates = node.thumbnails;
  }
  if (!Array.isArray(candidates)) return "";

  var best = "";
  var bestWidth = -1;

  for (var i = 0; i < candidates.length; i++) {
    var candidate = candidates[i];
    if (!candidate || typeof candidate.url !== "string") continue;
    if (candidate.url.indexOf("https://") !== 0) continue;
    var width = typeof candidate.width === "number" ? candidate.width : 0;
    if (width > bestWidth) {
      bestWidth = width;
      best = candidate.url;
    }
  }
  return best;
}

// ---------- Constructores de elementos ----------
function createVideoItem(renderer) {
  if (!renderer || typeof renderer.videoId !== "string" || !renderer.videoId) {
    return null;
  }

  var id = renderer.videoId;
  var title = extractText(renderer.title) || "Video de YouTube";
  var item = {
    id: "yt.v." + id,
    ref: "v:" + id,
    title: title,
    kind: "movie"
  };

  var poster = getBestThumbnail(renderer.thumbnail);
  if (poster) item.poster = poster;

  var channel = extractText(renderer.ownerText) || extractText(renderer.longBylineText);
  if (channel) item.originalTitle = channel.slice(0, 120);

  var views = extractText(renderer.viewCountText) || extractText(renderer.shortViewCountText);
  var published = extractText(renderer.publishedTimeText);
  var snippet = extractText(renderer.descriptionSnippet);

  var parts = [];
  if (channel) parts.push("Canal: " + channel);
  if (views) parts.push(views);
  if (published) parts.push(published);
  if (snippet) parts.push(snippet);

  if (parts.length > 0) item.overview = parts.join(" · ").slice(0, 300);

  var minutes = parseDurationMinutes(extractText(renderer.lengthText));
  if (minutes > 0) item.runtimeMinutes = minutes;

  return item;
}

function createItemFromVideoId(videoId, title) {
  return {
    id: "yt.v." + videoId,
    ref: "v:" + videoId,
    title: title || "Video de YouTube",
    kind: "movie",
    poster: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg"
  };
}

// ---------- Resolución de formatos ----------
function getFormatHeight(format) {
  if (typeof format.height === "number") return format.height;
  if (typeof format.qualityLabel === "string") {
    var match = format.qualityLabel.match(/(\d+)p/);
    if (match) return parseInt(match[1], 10);
  }
  return 0;
}

function isVideoFormat(format) {
  return String(format.mimeType || "").indexOf("video/") === 0;
}

function isAudioFormat(format) {
  return String(format.mimeType || "").indexOf("audio/") === 0;
}

function normalizeFormats(rawFormats) {
  var entries = [];
  for (var i = 0; i < rawFormats.length; i++) {
    var raw = rawFormats[i];
    if (!raw || typeof raw.url !== "string" || raw.url.indexOf("https://") !== 0) {
      continue;
    }

    var video = isVideoFormat(raw);
    var audio = isAudioFormat(raw);
    if (!video && !audio) continue;

    entries.push({
      url: raw.url,
      mime: String(raw.mimeType || ""),
      height: getFormatHeight(raw),
      bitrate: Number(raw.bitrate) || 0,
      video: video,
      audio: audio,
      hasAudio: video && Boolean(raw.audioQuality)
    });
  }
  return entries;
}

function pickByTarget(sorted, targetHeight) {
  if (sorted.length === 0) return null;
  if (targetHeight === 0) return sorted[0];

  for (var i = 0; i < sorted.length; i++) {
    if (sorted[i].height <= targetHeight) return sorted[i];
  }
  return sorted[sorted.length - 1];
}

/**
 * Construye el objeto Stream que espera Kino.
 * Prioriza formatos combinados (video+audio). Si solo hay adaptativos,
 * devuelve el video principal y el audio como pista separada.
 */
function buildStreamFromFormats(rawFormats) {
  var target = getQualityTarget();
  var entries = normalizeFormats(rawFormats);

  var combined = [];
  var videoOnly = [];
  var audioOnly = [];

  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i];
    if (entry.video && entry.hasAudio) combined.push(entry);
    else if (entry.video) videoOnly.push(entry);
    else if (entry.audio) audioOnly.push(entry);
  }

  combined.sort(function (a, b) { return b.height - a.height; });
  videoOnly.sort(function (a, b) { return b.height - a.height; });
  audioOnly.sort(function (a, b) { return b.bitrate - a.bitrate; });

  // Caso ideal: formato combinado disponible.
  if (combined.length > 0) {
    var primary = pickByTarget(combined, target) || combined[0];
    var stream = {
      url: primary.url,
      label: primary.height > 0 ? primary.height + "p" : "Video",
      mime: "video/mp4",
      headers: {
        "User-Agent": VISIONOS_USER_AGENT,
        "Referer": "https://www.youtube.com/"
      }
    };

    // Si el formato combinado elegido no es el de mayor calidad disponible,
    // ofrecemos el video adaptativo de mayor calidad como alternativa.
    if (target > primary.height && videoOnly.length > 0) {
      var highVideo = pickByTarget(videoOnly, target);
      if (highVideo && highVideo.height > primary.height) {
        stream.alternatives = [{
          url: highVideo.url,
          label: highVideo.height + "p",
          mime: "video/mp4",
          headers: {
            "User-Agent": VISIONOS_USER_AGENT,
            "Referer": "https://www.youtube.com/"
          }
        }];
      }
    }

    return stream;
  }

  // Sin formato combinado: devolver video y audio por separado.
  if (videoOnly.length > 0) {
    var primaryVideo = pickByTarget(videoOnly, target) || videoOnly[0];
    var streamVideo = {
      url: primaryVideo.url,
      label: primaryVideo.height > 0 ? primaryVideo.height + "p" : "Video",
      mime: "video/mp4",
      headers: {
        "User-Agent": VISIONOS_USER_AGENT,
        "Referer": "https://www.youtube.com/"
      }
    };

    if (audioOnly.length > 0) {
      var bestAudio = audioOnly[0];
      // Kino puede recibir la pista de audio separada en el campo "audio".
      streamVideo.audio = {
        url: bestAudio.url,
        label: "Audio",
        mime: "audio/mp4",
        headers: {
          "User-Agent": VISIONOS_USER_AGENT,
          "Referer": "https://www.youtube.com/"
        }
      };
    }
    return streamVideo;
  }

  if (audioOnly.length > 0) {
    return {
      url: audioOnly[0].url,
      label: "Audio",
      mime: "audio/mp4",
      headers: {
        "User-Agent": VISIONOS_USER_AGENT,
        "Referer": "https://www.youtube.com/"
      }
    };
  }

  return null;
}

// ---------- SponsorBlock: segmentos ----------
function extractVideoId(query) {
  if (!query) return null;
  if (typeof query.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(query.videoId)) {
    return query.videoId;
  }

  var ref = String(query.ref || query.videoRef || query.id || "");
  var direct = ref.match(/^v:([A-Za-z0-9_-]{11})$/);
  if (direct) return direct[1];

  var suffix = ref.match(/([A-Za-z0-9_-]{11})$/);
  if (suffix) return suffix[1];

  return null;
}

function extractVideoIdFromUrl(text) {
  if (!text) return null;
  var match = String(text).match(
    /(?:youtube\.com\/(?:watch\?[^ ]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export async function segments(query) {
  if (!sponsorEnabled()) return [];

  var videoId = extractVideoId(query);
  if (!videoId) return [];

  var categories = getSponsorCategories();
  var endpoint =
    SPONSOR_ENDPOINT +
    "?videoID=" + encodeURIComponent(videoId) +
    "&categories=" + encodeURIComponent(JSON.stringify(categories));

  try {
    var response = await kino.fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      timeoutMs: 6000
    });

    if (!response.ok) return [];

    var data = await response.json();
    var list = Array.isArray(data) ? data : (data && data.segments ? data.segments : []);

    var result = [];
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (!entry || !Array.isArray(entry.segment) || entry.segment.length !== 2) continue;

      var category = String(entry.category || "").toLowerCase();
      var startMs = Math.max(0, Math.round(entry.segment[0] * 1000));
      var endMs = Math.max(0, Math.round(entry.segment[1] * 1000));

      if (endMs > startMs) {
        result.push({
          type: SEGMENT_TYPE_TABLE[category] || "recap",
          startMs: startMs,
          endMs: endMs
        });
      }
    }

    result.sort(function (a, b) { return a.startMs - b.startMs; });
    return result;
  } catch (e) {
    return [];
  }
}

// ---------- Fallback: resolver vía Invidious ----------
async function resolveViaInvidious(videoId) {
  var instances = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://invidious.tiekoetter.com"
  ];

  for (var i = 0; i < instances.length; i++) {
    try {
      var data = await requestJson(
        instances[i] + "/api/v1/videos/" + videoId + "?local=true",
        { method: "GET", headers: { Accept: "application/json" }, timeoutMs: 8000 }
      );

      if (data && Array.isArray(data.formatStreams)) {
        var best = null;
        for (var f = 0; f < data.formatStreams.length; f++) {
          var fmt = data.formatStreams[f];
          if (fmt.type && fmt.type.indexOf("video/") === 0 && fmt.audioQuality) {
            if (!best || (fmt.resolution && best.resolution && fmt.resolution.length > best.resolution.length)) {
              best = fmt;
            }
          }
        }
        if (best) {
          return {
            url: best.url,
            label: best.resolution || "Video",
            mime: "video/mp4",
            headers: {
              "User-Agent": VISIONOS_USER_AGENT,
              "Referer": "https://www.youtube.com/"
            }
          };
        }
      }
    } catch (e) { continue; }
  }
  throw new Error("No se pudo resolver vía Invidious");
}

// ---------- Capacidad: resolve (VISIONOS + visitorData) ----------
export async function resolve(ref) {
  var match = String(ref || "").match(/^v:([A-Za-z0-9_-]{11})$/);
  if (!match) throw new Error("Referencia inválida: " + ref);
  var videoId = match[1];

  // 1) Obtener visitorData (se cachea en kino.storage)
  var visitorData = await getVisitorData(false);
  if (!visitorData) {
    // Si no se pudo obtener, intentar Invidious como plan B.
    return await resolveViaInvidious(videoId);
  }

  // 2) Petición al player con el cliente VISIONOS y visitorData.
  var profile = buildClientProfile("visionos");
  var payload = {
    context: {
      client: {
        // Incluimos visitorData dentro del contexto del cliente.
        ...profile.client,
        visitorData: visitorData
      }
    },
    videoId: videoId,
    contentCheckOk: true,
    racyCheckOk: true
  };

  try {
    var response = await requestJson(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": profile.client.userAgent,
          "X-YouTube-Client-Name": profile.clientNumber,
          "X-YouTube-Client-Version": profile.client.clientVersion
        },
        payload: payload,
        timeoutMs: 15000
      }
    );

    var streaming = response && response.streamingData;
    if (!streaming) {
      throw new Error("Sin datos de streaming");
    }

    var rawFormats = [];
    if (Array.isArray(streaming.formats)) {
      for (var f = 0; f < streaming.formats.length; f++) rawFormats.push(streaming.formats[f]);
    }
    if (Array.isArray(streaming.adaptiveFormats)) {
      for (var a = 0; a < streaming.adaptiveFormats.length; a++) rawFormats.push(streaming.adaptiveFormats[a]);
    }

    var stream = buildStreamFromFormats(rawFormats);
    if (!stream) {
      throw new Error("Sin formatos utilizables");
    }

    return stream;
  } catch (error) {
    // 3) Si VISIONOS falla, intentar Invidious.
    return await resolveViaInvidious(videoId);
  }
}

// ---------- Búsqueda ----------
async function searchViaInnertube(term, cursor, limit) {
  var body = cursor ? { continuation: cursor } : { query: term };
  var payload = await invokeInnertube("mobile", "search", body);

  var rendererKeys = [
    "videoRenderer",
    "videoWithContextRenderer",
    "gridVideoRenderer",
    "compactVideoRenderer"
  ];

  var matches = collectNodes(payload, rendererKeys, 80);
  var items = [];
  var usedIds = {};

  for (var i = 0; i < matches.length; i++) {
    var item = createVideoItem(matches[i].value);
    if (!item || usedIds[item.id]) continue;
    usedIds[item.id] = true;
    items.push(item);
    if (items.length >= limit) break;
  }

  return {
    items: items,
    next: findContinuationToken(payload)
  };
}

async function searchViaInvidious(term, limit) {
  var instances = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://invidious.tiekoetter.com"
  ];

  for (var i = 0; i < instances.length; i++) {
    var base = instances[i];
    try {
      var payload = await requestJson(
        base + "/api/v1/search?q=" + encodeURIComponent(term) + "&type=video",
        {
          method: "GET",
          headers: { Accept: "application/json" },
          timeoutMs: 6000
        }
      );

      var list = Array.isArray(payload) ? payload : [];
      var items = [];

      for (var k = 0; k < list.length; k++) {
        var entry = list[k];
        if (!entry || typeof entry.videoId !== "string" || entry.videoId.length !== 11) continue;

        var item = {
          id: "yt.v." + entry.videoId,
          ref: "v:" + entry.videoId,
          title: String(entry.title || "Video de YouTube"),
          kind: "movie"
        };

        if (Array.isArray(entry.videoThumbnails)) {
          var poster = getBestThumbnail({ thumbnails: entry.videoThumbnails });
          if (poster) item.poster = poster;
        }

        if (entry.author) item.originalTitle = String(entry.author).slice(0, 120);
        if (entry.lengthSeconds > 0) {
          item.runtimeMinutes = Math.max(1, Math.round(entry.lengthSeconds / 60));
        }

        items.push(item);
        if (items.length >= limit) break;
      }

      if (items.length > 0) return { items: items, next: null };
    } catch (e) {
      continue;
    }
  }

  return { items: [] };
}

export async function search(query) {
  var term = query && query.q ? String(query.q).trim() : "";
  var cursor = query && typeof query.cursor === "string" && query.cursor.length > 0 ? query.cursor : null;

  if (!term) return { items: [] };

  if (!cursor) {
    var directId = extractVideoIdFromUrl(term);
    if (directId) {
      return { items: [createItemFromVideoId(directId)] };
    }
  }

  try {
    return await searchViaInnertube(term, cursor, 30);
  } catch (e) {
    if (cursor) return { items: [] };
    return await searchViaInvidious(term, 30);
  }
}

// ---------- Home ----------
export async function home() {
  try {
    var payload = await invokeInnertube("browser", "browse", {
      browseId: "FEtrending",
      params: "CgIIQhABOABCFRgBGg0IAxIHIAGQAQAoAzAB"
    });

    var matches = collectNodes(
      payload,
      ["videoRenderer", "gridVideoRenderer", "compactVideoRenderer"],
      60
    );

    var items = [];
    var used = {};

    for (var i = 0; i < matches.length; i++) {
      var item = createVideoItem(matches[i].value);
      if (!item || used[item.id]) continue;
      used[item.id] = true;
      items.push(item);
      if (items.length >= 20) break;
    }

    if (items.length > 0) {
      return [{
        id: "yt.trending",
        title: "Tendencias",
        items: items
      }];
    }
  } catch (e) {}

  return [];
}

// ---------- Browse ----------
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

// ---------- Episodes ----------
export async function episodes(ref) {
  var match = String(ref || "").match(/^pl:([A-Za-z0-9_-]+)$/);
  if (!match) return { episodes: [] };

  try {
    var payload = await invokeInnertube("mobile", "browse", {
      browseId: "VL" + match[1]
    });

    var matches = collectNodes(
      payload,
      ["playlistVideoRenderer", "videoRenderer"],
      120
    );

    var items = [];
    var used = {};

    for (var i = 0; i < matches.length; i++) {
      var item = createVideoItem(matches[i].value);
      if (!item || used[item.id]) continue;
      used[item.id] = true;
      items.push(item);
    }

    return { episodes: items };
  } catch (e) {
    return { episodes: [] };
  }
}