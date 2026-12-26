// ============================================================================
// SponsorSkipTube 0.5.2 — YouTube anónimo para Kino
//
// Nuevo: resolución automática de audio separado mediante audioTracks.
// El ajuste "audio_source" permite forzar la fuente del audio o dejar que
// el plugin la busque automáticamente.
//
// Datos de SponsorBlock:
//   © SponsorBlock y contribuyentes
//   Licencia: CC BY-NC-SA 4.0
//   https://creativecommons.org/licenses/by-nc-sa/4.0/
//   API: https://sponsor.ajay.app
// ============================================================================

var PLUGIN_VERSION = "0.5.0";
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

var INVIDIOUS_INSTANCES = [
  "https://invidious.nerdvpn.de",
  "https://invidious.tiekoetter.com",
  "https://yewtu.be",
  "https://invidious.privacyredirect.com",
  "https://iv.melmac.space",
  "https://invidious.f5.si",
  "https://invidious.materialio.us"
];

var PIPED_INSTANCES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.leptons.xyz",
  "https://api.piped.yt",
  "https://pipedapi.reallyaweso.me"
];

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

// ---------- Almacenamiento seguro ----------
var memoryStorage = {};

function storageGet(key) {
  try {
    if (kino && kino.storage && typeof kino.storage.get === "function") {
      return kino.storage.get(key);
    }
  } catch (e) {}
  return memoryStorage[key];
}

function storageSet(key, value) {
  try {
    if (kino && kino.storage && typeof kino.storage.set === "function") {
      kino.storage.set(key, value);
      return;
    }
  } catch (e) {}
  memoryStorage[key] = value;
}

// ---------- Capa HTTP ----------
function requestJson(url, config) {
  var headers = {};
  if (config && config.headers && typeof config.headers === "object") {
    for (var key in config.headers) {
      if (Object.prototype.hasOwnProperty.call(config.headers, key)) {
        headers[key] = config.headers[key];
      }
    }
  }

  var request = {
    method: (config && config.method) || "GET",
    headers: headers,
    timeoutMs: (config && config.timeoutMs) || 12000
  };

  if (config && config.payload !== undefined) {
    request.body = JSON.stringify(config.payload);
    if (!headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }
  } else if (config && typeof config.body === "string") {
    request.body = config.body;
  }

  return kino.fetch(url, request).then(function (response) {
    if (!response.ok) {
      var failure = new Error("HTTP " + response.status + " en " + url);
      failure.status = response.status;
      throw failure;
    }
    return response.json();
  });
}

// ---------- Perfiles Innertube ----------
var INNERTUBE_KEYS = {
  ANDROID: "AIzaSyA8eiZmM1FaDVjRyDfZTLQEjFIgb6DAlf0",
  IOS: "AIzaSyB-63vPrdThhKuerbB2N_l7Kwwcxj6yUAc",
  WEB: "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8"
};

var VISIONOS_USER_AGENT =
  "com.google.ios.youtube/25.6.0 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

function buildClientProfile(kind) {
  var region = getRegion();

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

  if (kind === "apple") {
    return {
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
        gl: region,
        userAgent: "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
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

  if (kind === "visionos") {
    return {
      key: null,
      clientNumber: "101",
      client: {
        clientName: "VISIONOS",
        clientVersion: "1.02",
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

function invokeInnertube(profileName, endpoint, body) {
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

  return requestJson(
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

// ---------- visitorData por cliente ----------
var VISITOR_DATA_TTL_MS = 24 * 60 * 60 * 1000;

function visitorStorageKey(profileName) {
  return "visitorData." + profileName;
}

async function getVisitorDataForProfile(profileName, forceRefresh) {
  var key = visitorStorageKey(profileName);
  var cached = storageGet(key);
  if (cached && !forceRefresh) {
    if (cached.ts && Date.now() - cached.ts < VISITOR_DATA_TTL_MS && cached.value) {
      return cached.value;
    }
  }

  var profile = buildClientProfile(profileName);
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
      storageSet(key, { value: visitorData, ts: Date.now() });
      return visitorData;
    }
  } catch (e) {}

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

    var audioQuality = raw.audioQuality ? String(raw.audioQuality).toUpperCase() : "";
    var hasAudio = video && audioQuality !== "" && audioQuality.indexOf("NONE") === -1;

    entries.push({
      url: raw.url,
      mime: String(raw.mimeType || ""),
      height: getFormatHeight(raw),
      bitrate: Number(raw.bitrate) || 0,
      video: video,
      audio: audio,
      hasAudio: hasAudio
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

function buildStreamFromFormats(rawFormats, userAgent) {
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

  var baseHeaders = {
    "User-Agent": userAgent || VISIONOS_USER_AGENT,
    "Referer": "https://www.youtube.com/"
  };

  if (combined.length > 0) {
    var primary = pickByTarget(combined, target) || combined[0];
    var stream = {
      url: primary.url,
      label: primary.height > 0 ? primary.height + "p" : "Video",
      mime: "video/mp4",
      headers: baseHeaders
    };

    if (target > primary.height && videoOnly.length > 0) {
      var highVideo = pickByTarget(videoOnly, target);
      if (highVideo && highVideo.height > primary.height) {
        stream.alternatives = [{
          url: highVideo.url,
          label: highVideo.height + "p",
          mime: "video/mp4",
          headers: baseHeaders
        }];
      }
    }

    return stream;
  }

  if (videoOnly.length > 0) {
    var primaryVideo = pickByTarget(videoOnly, target) || videoOnly[0];
    var streamVideo = {
      url: primaryVideo.url,
      label: primaryVideo.height > 0 ? primaryVideo.height + "p" : "Video",
      mime: "video/mp4",
      headers: baseHeaders
    };

    if (audioOnly.length > 0) {
      var bestAudio = audioOnly[0];
      streamVideo.audioTracks = [{
        lang: "es",
        label: "Audio",
        url: bestAudio.url
      }];
    }
    return streamVideo;
  }

  if (audioOnly.length > 0) {
    return {
      url: audioOnly[0].url,
      label: "Audio",
      mime: "audio/mp4",
      headers: baseHeaders
    };
  }

  return null;
}

// ---------- Resolución de audio (nuevas funciones) ----------
function getAudioSource() {
  var raw = configText("audio_source", "auto").toLowerCase();
  if (raw === "auto" || raw === "visionos" || raw === "invidious" || raw === "piped") {
    return raw;
  }
  return "auto";
}

/**
 * Obtiene la mejor URL de audio desde Innertube (por ejemplo, con el perfil VISIONOS).
 */
async function resolveAudioFromInnertube(videoId, profileName) {
  var profile = buildClientProfile(profileName);
  var visitorData = await getVisitorDataForProfile(profileName, false);

  var clientContext = Object.assign({}, profile.client);
  if (visitorData) {
    clientContext.visitorData = visitorData;
  }

  var payload = {
    context: { client: clientContext },
    videoId: videoId,
    contentCheckOk: true,
    racyCheckOk: true
  };

  var headers = {
    "Content-Type": "application/json",
    "User-Agent": profile.client.userAgent,
    "X-YouTube-Client-Name": profile.clientNumber,
    "X-YouTube-Client-Version": profile.client.clientVersion
  };
  if (visitorData) headers["X-Goog-Visitor-Id"] = visitorData;

  try {
    var response = await requestJson(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      { method: "POST", headers: headers, payload: payload, timeoutMs: 15000 }
    );

    var streaming = response && response.streamingData;
    if (!streaming) return null;

    var rawFormats = [];
    if (Array.isArray(streaming.formats)) {
      for (var f = 0; f < streaming.formats.length; f++) rawFormats.push(streaming.formats[f]);
    }
    if (Array.isArray(streaming.adaptiveFormats)) {
      for (var a = 0; a < streaming.adaptiveFormats.length; a++) rawFormats.push(streaming.adaptiveFormats[a]);
    }

    var entries = normalizeFormats(rawFormats);
    var audioOnly = entries.filter(function (e) { return e.audio; });
    audioOnly.sort(function (a, b) { return b.bitrate - a.bitrate; });

    if (audioOnly.length > 0) {
      return audioOnly[0].url;
    }
  } catch (e) {}

  return null;
}

/**
 * Obtiene la mejor URL de audio desde Invidious.
 */
async function resolveAudioFromInvidious(videoId) {
  for (var i = 0; i < INVIDIOUS_INSTANCES.length; i++) {
    try {
      var data = await requestJson(
        INVIDIOUS_INSTANCES[i] + "/api/v1/videos/" + videoId,
        { method: "GET", headers: { "Accept": "application/json", "User-Agent": VISIONOS_USER_AGENT }, timeoutMs: 8000 }
      );

      if (!data || !Array.isArray(data.adaptiveFormats)) continue;

      var best = null;
      var bestBitrate = 0;

      for (var f = 0; f < data.adaptiveFormats.length; f++) {
        var fmt = data.adaptiveFormats[f];
        if (!fmt || typeof fmt.url !== "string") continue;
        if (fmt.type && fmt.type.indexOf("audio/") !== 0) continue;

        var br = Number(fmt.bitrate) || 0;
        if (br > bestBitrate) {
          bestBitrate = br;
          best = fmt;
        }
      }

      if (best) return best.url;
    } catch (e) {
      continue;
    }
  }
  return null;
}

/**
 * Obtiene la mejor URL de audio desde Piped.
 */
async function resolveAudioFromPiped(videoId) {
  for (var i = 0; i < PIPED_INSTANCES.length; i++) {
    try {
      var data = await requestJson(
        PIPED_INSTANCES[i] + "/streams/" + videoId,
        { method: "GET", headers: { "Accept": "application/json", "User-Agent": VISIONOS_USER_AGENT }, timeoutMs: 8000 }
      );

      if (!data || !Array.isArray(data.audioStreams)) continue;

      var best = null;
      var bestBitrate = 0;

      for (var a = 0; a < data.audioStreams.length; a++) {
        var s = data.audioStreams[a];
        if (!s || !s.url) continue;

        var br = Number(s.bitrate) || 0;
        if (br > bestBitrate) {
          bestBitrate = br;
          best = s;
        }
      }

      if (best) return best.url;
    } catch (e) {
      continue;
    }
  }
  return null;
}

/**
 * Resuelve el audio según la fuente preferida.
 * Si preferredSource es "auto", intenta primero la misma fuente que el vídeo
 * (videoSource) y luego las demás en orden.
 */
async function resolveAudio(videoId, preferredSource, videoSource) {
  var order;
  if (preferredSource === "auto") {
    // Misma fuente del vídeo primero, luego el resto.
    var same = videoSource || "visionos";
    order = [same];
    var others = ["visionos", "invidious", "piped"];
    for (var i = 0; i < others.length; i++) {
      if (others[i] !== same) order.push(others[i]);
    }
  } else {
    order = [preferredSource];
  }

  for (var j = 0; j < order.length; j++) {
    var src = order[j];
    var url = null;

    if (src === "visionos") {
      url = await resolveAudioFromInnertube(videoId, "visionos");
    } else if (src === "invidious") {
      url = await resolveAudioFromInvidious(videoId);
    } else if (src === "piped") {
      url = await resolveAudioFromPiped(videoId);
    }

    if (url) return url;
  }

  return null;
}

// ---------- Resolución Innertube (con visitorData por cliente) ----------
async function resolveViaInnertubeProfiles(videoId, profileOrder) {
  for (var i = 0; i < profileOrder.length; i++) {
    var profileName = profileOrder[i];
    var profile = buildClientProfile(profileName);

    var visitorData = await getVisitorDataForProfile(profileName, false);

    if (profileName === "visionos" && !visitorData) {
      continue;
    }

    var clientContext = Object.assign({}, profile.client);
    if (visitorData) {
      clientContext.visitorData = visitorData;
    }

    var payload = {
      context: { client: clientContext },
      videoId: videoId,
      contentCheckOk: true,
      racyCheckOk: true
    };

    var headers = {
      "Content-Type": "application/json",
      "User-Agent": profile.client.userAgent,
      "X-YouTube-Client-Name": profile.clientNumber,
      "X-YouTube-Client-Version": profile.client.clientVersion
    };

    if (visitorData) {
      headers["X-Goog-Visitor-Id"] = visitorData;
    }

    try {
      var response = await requestJson(
        "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
        {
          method: "POST",
          headers: headers,
          payload: payload,
          timeoutMs: 15000
        }
      );

      var playability = response && response.playabilityStatus;
      var playabilityStatus = playability && playability.status;

      if (playabilityStatus === "UNPLAYABLE") {
        continue;
      }

      var streaming = response && response.streamingData;
      if (!streaming) {
        if (playabilityStatus === "LOGIN_REQUIRED" && !visitorData) {
          var fresh = await getVisitorDataForProfile(profileName, true);
          if (fresh) {
            visitorData = fresh;
            i--;
            continue;
          }
        }
        continue;
      }

      var rawFormats = [];
      if (Array.isArray(streaming.formats)) {
        for (var f = 0; f < streaming.formats.length; f++) rawFormats.push(streaming.formats[f]);
      }
      if (Array.isArray(streaming.adaptiveFormats)) {
        for (var a = 0; a < streaming.adaptiveFormats.length; a++) rawFormats.push(streaming.adaptiveFormats[a]);
      }

      var stream = buildStreamFromFormats(rawFormats, profile.client.userAgent);
      if (stream) {
        // Guardamos la fuente del vídeo para la resolución de audio automática.
        stream._videoSource = profileName === "visionos" ? "visionos" : "visionos";
        return stream;
      }
    } catch (e) {
      continue;
    }
  }

  return null;
}

// ---------- Resolución Invidious ----------
async function resolveViaInvidious(videoId) {
  for (var i = 0; i < INVIDIOUS_INSTANCES.length; i++) {
    var base = INVIDIOUS_INSTANCES[i];
    try {
      var data = await requestJson(
        base + "/api/v1/videos/" + videoId + "?local=true",
        {
          method: "GET",
          headers: {
            "Accept": "application/json",
            "User-Agent": VISIONOS_USER_AGENT
          },
          timeoutMs: 8000
        }
      );

      if (!data || !Array.isArray(data.formatStreams)) continue;

      var target = getQualityTarget();
      var best = null;
      var bestHeight = -1;

      for (var f = 0; f < data.formatStreams.length; f++) {
        var fmt = data.formatStreams[f];
        if (!fmt || typeof fmt.url !== "string") continue;
        if (fmt.type && fmt.type.indexOf("video/") !== 0) continue;

        var h = 0;
        if (typeof fmt.resolution === "string") {
          var m = fmt.resolution.match(/(\d+)p/);
          if (m) h = parseInt(m[1], 10);
        } else if (typeof fmt.qualityLabel === "string") {
          var m2 = fmt.qualityLabel.match(/(\d+)p/);
          if (m2) h = parseInt(m2[1], 10);
        }

        if (target > 0 && h > target && bestHeight >= 0 && h > bestHeight) {
          continue;
        }

        if (h > bestHeight) {
          bestHeight = h;
          best = fmt;
        }
      }

      if (best) {
        var invStream = {
          url: best.url,
          label: bestHeight > 0 ? bestHeight + "p" : "Video",
          mime: "video/mp4",
          headers: {
            "User-Agent": VISIONOS_USER_AGENT,
            "Referer": "https://www.youtube.com/"
          }
        };
        invStream._videoSource = "invidious";
        return invStream;
      }
    } catch (e) {
      continue;
    }
  }

  return null;
}

// ---------- Resolución Piped ----------
async function resolveViaPiped(videoId) {
  for (var i = 0; i < PIPED_INSTANCES.length; i++) {
    var base = PIPED_INSTANCES[i];
    try {
      var data = await requestJson(
        base + "/streams/" + videoId,
        {
          method: "GET",
          headers: {
            "Accept": "application/json",
            "User-Agent": VISIONOS_USER_AGENT
          },
          timeoutMs: 8000
        }
      );

      if (!data || !Array.isArray(data.videoStreams)) continue;

      var target = getQualityTarget();
      var best = null;
      var bestHeight = -1;

      for (var v = 0; v < data.videoStreams.length; v++) {
        var s = data.videoStreams[v];
        if (!s || !s.url) continue;
        if (s.videoOnly) continue;
        if (s.mimeType && s.mimeType.indexOf("video/") !== 0) continue;

        var h = Number(s.height) || 0;
        if (target > 0 && h > target && bestHeight >= 0) {
          continue;
        }

        if (h > bestHeight) {
          bestHeight = h;
          best = s;
        }
      }

      if (best) {
        var pipedStream = {
          url: best.url,
          label: bestHeight > 0 ? bestHeight + "p" : "Video",
          mime: "video/mp4",
          headers: {
            "User-Agent": VISIONOS_USER_AGENT,
            "Referer": "https://www.youtube.com/"
          }
        };
        pipedStream._videoSource = "piped";
        return pipedStream;
      }
    } catch (e) {
      continue;
    }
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

// ---------- Capacidad: resolve ----------
export async function resolve(ref) {
  var match = String(ref || "").match(/^v:([A-Za-z0-9_-]{11})$/);
  if (!match) throw new Error("Referencia inválida: " + ref);
  var videoId = match[1];

  var mode = configText("resolver_mode", "auto").toLowerCase();
  var clientPref = configText("innertube_client", "auto").toLowerCase();
  var audioSource = getAudioSource();

  var profiles = ["visionos", "vision", "apple", "mobile"];
  if (clientPref === "android") profiles = ["mobile"];
  else if (clientPref === "ios") profiles = ["apple"];
  else if (clientPref === "android_vr" || clientPref === "vision") profiles = ["vision"];
  else if (clientPref === "visionos") profiles = ["visionos"];

  var stream = null;

  if (mode === "innertube") {
    stream = await resolveViaInnertubeProfiles(videoId, profiles);
    if (!stream) throw new Error("Innertube falló con el cliente seleccionado (" + clientPref + ").");
  } else if (mode === "invidious") {
    stream = await resolveViaInvidious(videoId);
    if (!stream) throw new Error("Invidious falló en todas las instancias.");
  } else if (mode === "piped") {
    stream = await resolveViaPiped(videoId);
    if (!stream) throw new Error("Piped falló en todas las instancias.");
  } else {
    // AUTO
    stream = await resolveViaInnertubeProfiles(videoId, profiles);
    if (!stream) stream = await resolveViaInvidious(videoId);
    if (!stream) stream = await resolveViaPiped(videoId);
    if (!stream) throw new Error("No se pudo resolver el video con ningún método (Auto).");
  }

  // Si el stream no tiene audio (no hay audioTracks o está vacío), buscamos el audio.
  if (!stream.audioTracks || stream.audioTracks.length === 0) {
    var videoSource = stream._videoSource || "visionos";
    var audioUrl = await resolveAudio(videoId, audioSource, videoSource);

    if (audioUrl) {
      stream.audioTracks = [{
        lang: "es",
        label: "Audio",
        url: audioUrl
      }];
    }
  }

  // Limpiamos la propiedad interna antes de devolver el stream.
  delete stream._videoSource;

  return stream;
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
  for (var i = 0; i < INVIDIOUS_INSTANCES.length; i++) {
    var base = INVIDIOUS_INSTANCES[i];
    try {
      var payload = await requestJson(
        base + "/api/v1/search?q=" + encodeURIComponent(term) + "&type=video",
        {
          method: "GET",
          headers: {
            "Accept": "application/json",
            "User-Agent": VISIONOS_USER_AGENT
          },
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
  var refStr = String(ref || "");

  if (refStr.indexOf("cat:") === 0) {
    var cat = refStr.slice(4);
    try {
      var catPayload = await invokeInnertube("mobile", "browse", {
        browseId: "FEtrending"
      });
      var catMatches = collectNodes(
        catPayload,
        ["videoRenderer", "gridVideoRenderer", "compactVideoRenderer"],
        60
      );
      var catItems = [];
      var catUsed = {};
      for (var c = 0; c < catMatches.length; c++) {
        var catItem = createVideoItem(catMatches[c].value);
        if (!catItem || catUsed[catItem.id]) continue;
        catUsed[catItem.id] = true;
        catItems.push(catItem);
      }
      return { episodes: catItems };
    } catch (e) {
      return { episodes: [] };
    }
  }

  var match = refStr.match(/^pl:([A-Za-z0-9_-]+)$/);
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