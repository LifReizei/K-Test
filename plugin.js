// ============================================================
// SponsorSkipTube 0.0.1
// Fork funcional de TubeKino (© 2026 Susejing)
//
// Licencia del código: GNU General Public License v3.0
//   Este programa es software libre: puede redistribuirlo y/o
//   modificarlo bajo los términos de la GPL-3.0 tal como la
//   publica la Free Software Foundation, ya sea la versión 3
//   o (a su elección) cualquier versión posterior.
//   Se distribuye SIN GARANTÍA ALGUNA.
//   Ver: https://www.gnu.org/licenses/gpl-3.0.html
//
// Datos de SponsorBlock:
//   © SponsorBlock y contribuyentes
//   Licenciados bajo CC BY-NC-SA 4.0
//   https://creativecommons.org/licenses/by-nc-sa/4.0/
//   API: https://sponsor.ajay.app
//   Este plugin consulta la API de SponsorBlock para obtener
//   segmentos y saltarlos. No modifica ni redistribuye la base
//   de datos.
// ============================================================

const VERSION = "0.0.1";

// ---------- configuración ----------
function configStr(key, def) {
  try {
    const v = kino.config.get(key);
    if (v === undefined || v === null) return def;
    return String(v).trim();
  } catch (e) { return def; }
}

function configBool(key, def) {
  const v = configStr(key, def ? "si" : "no").toLowerCase();
  return v !== "no" && v !== "false" && v !== "0" && v !== "";
}

function paisActual() {
  const p = configStr("pais", "CO").toUpperCase();
  return /^[A-Z]{2}$/.test(p) ? p : "CO";
}

function calidadMaxima() {
  return configStr("calidad", "1080p").toLowerCase();
}

// ---------- SponsorBlock ----------
const SB_API = "https://sponsor.ajay.app/api/skipSegments";

const SB_CATEGORIAS_VALIDAS = [
  "sponsor", "selfpromo", "interaction", "intro", "outro",
  "preview", "music_offtopic", "fill", "poi_highlight",
  "chapter", "sponsored_segment", "exclusive_access"
];

function sbCategorias() {
  const raw = configStr(
    "sb_categorias",
    "sponsor,selfpromo,interaction,intro,outro,preview,music_offtopic"
  );
  const arr = raw.split(",")
    .map(s => s.trim().toLowerCase())
    .filter(s => s && SB_CATEGORIAS_VALIDAS.indexOf(s) >= 0);
  if (arr.length === 0) {
    return ["sponsor", "selfpromo", "interaction", "intro", "outro", "preview", "music_offtopic"];
  }
  return arr;
}

function extraerVideoId(context) {
  if (!context) return null;
  if (typeof context.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(context.videoId)) {
    return context.videoId;
  }
  const ref = context.ref || context.videoRef || context.id || "";
  const m = String(ref).match(/^v:([A-Za-z0-9_-]{11})$/);
  if (m) return m[1];
  const m2 = String(ref).match(/([A-Za-z0-9_-]{11})$/);
  if (m2) return m2[1];
  return null;
}

/**
 * Kino llama a esta función al cargar cada video.
 * Devuelve un array de segmentos a saltar.
 */
export async function segments(context) {
  if (!configBool("sponsorblock", true)) return [];

  const videoId = extraerVideoId(context);
  if (!videoId) return [];

  const categorias = sbCategorias();

  try {
    const url = SB_API +
      "?videoID=" + encodeURIComponent(videoId) +
      "&categories=" + encodeURIComponent(JSON.stringify(categorias));

    const res = await kino.fetch(url, {
      method: "GET",
      headers: { "Accept": "application/json" },
      timeoutMs: 6000
    });

    if (!res.ok) {
      // 404 = video sin segmentos conocidos, no es error.
      return [];
    }

    const data = await res.json();
    const raw = Array.isArray(data) ? data : (data && data.segments ? data.segments : []);

    return raw
      .filter(s => s && Array.isArray(s.segment) && s.segment.length === 2)
      .map(s => ({
        startMs: Math.max(0, Math.round(s.segment[0] * 1000)),
        endMs: Math.max(0, Math.round(s.segment[1] * 1000))
      }))
      .filter(s => s.endMs > s.startMs)
      .sort((a, b) => a.startMs - b.startMs);

  } catch (e) {
    // Si SponsorBlock no responde, el video se reproduce normal.
    return [];
  }
}

// ---------- Innertube (API interna de YouTube) ----------
const KEY_ANDROID = "AIzaSyA8eiZmM1FaDVjRyDfZTLQEjFIgb6DAlf0";
const KEY_IOS = "AIzaSyB-63vPrdThhKuerbB2N_l7Kwwcxj6yUAc";
const KEY_WEB = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

function ctxAndroid() {
  return {
    key: KEY_ANDROID,
    num: "3",
    client: {
      clientName: "ANDROID",
      clientVersion: "21.26.364",
      androidSdkVersion: 30,
      osName: "Android",
      osVersion: "11",
      hl: "es-419",
      gl: paisActual(),
      userAgent: "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip"
    }
  };
}

function ctxIos() {
  return {
    key: KEY_IOS,
    num: "5",
    client: {
      clientName: "IOS",
      clientVersion: "21.26.4",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.2.22D82",
      hl: "es-419",
      gl: paisActual(),
      userAgent: "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
    }
  };
}

function ctxWeb() {
  return {
    key: KEY_WEB,
    num: "1",
    client: {
      clientName: "WEB",
      clientVersion: "2.20250210.05.00",
      hl: "es-419",
      gl: paisActual(),
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36"
    }
  };
}

function ctxVr() {
  return {
    key: KEY_ANDROID,
    num: "28",
    client: {
      clientName: "ANDROID_VR",
      clientVersion: "1.65.10",
      deviceMake: "Oculus",
      deviceModel: "Quest 3",
      androidSdkVersion: 32,
      osName: "Android",
      osVersion: "12L",
      hl: "es-419",
      gl: paisActual(),
      userAgent: "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
    }
  };
}

function ctxWebSafari() {
  return {
    key: KEY_WEB,
    num: "1",
    client: {
      clientName: "WEB",
      clientVersion: "2.20260708.00.00",
      hl: "es-419",
      gl: paisActual(),
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.5 Safari/605.1.15,gzip(gfe)"
    }
  };
}

// ---------- fetch / innertube ----------
async function fetchJson(url, options) {
  const r = await kino.fetch(url, options);
  if (!r.ok) {
    const e = new Error("http " + r.status);
    e.status = r.status;
    throw e;
  }
  return await r.json();
}

async function innertube(endpoint, ctx, cuerpo) {
  const url = "https://www.youtube.com/youtubei/v1/" + endpoint +
    "?prettyPrint=false" + (ctx.key ? "&key=" + ctx.key : "");
  const payload = { context: { client: ctx.client } };
  if (cuerpo) {
    for (const k in cuerpo) payload[k] = cuerpo[k];
  }
  return await fetchJson(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": "es-419,es;q=0.8",
      "User-Agent": ctx.client.userAgent,
      "X-YouTube-Client-Name": String(ctx.num || "3"),
      "X-YouTube-Client-Version": ctx.client.clientVersion
    },
    body: { json: payload },
    timeoutMs: 15000
  });
}

// ---------- helpers de texto y datos ----------
function runsToText(o) {
  if (!o) return "";
  if (typeof o === "string") return o;
  if (typeof o.simpleText === "string") return o.simpleText;
  if (Array.isArray(o.runs)) {
    let t = "";
    for (let i = 0; i < o.runs.length; i++) {
      if (o.runs[i] && typeof o.runs[i].text === "string") t += o.runs[i].text;
    }
    return t;
  }
  return "";
}

function parseDurMin(txt) {
  if (!txt) return 0;
  txt = String(txt).trim();
  if (/^\d+(:\d+)+$/.test(txt)) {
    const p = txt.split(":");
    const seg = parseInt(p[p.length - 1], 10) || 0;
    const min = p.length >= 2 ? (parseInt(p[p.length - 2], 10) || 0) : 0;
    const hor = p.length >= 3 ? (parseInt(p[p.length - 3], 10) || 0) : 0;
    return Math.max(1, Math.round((hor * 3600 + min * 60 + seg) / 60));
  }
  return 0;
}

function bestThumb(obj) {
  let lista = obj;
  if (obj && !Array.isArray(obj) && Array.isArray(obj.thumbnails)) lista = obj.thumbnails;
  if (!Array.isArray(lista) || lista.length === 0) return "";
  let mejor = "", ancho = -1;
  for (let i = 0; i < lista.length; i++) {
    const t = lista[i];
    if (!t || typeof t.url !== "string" || t.url.indexOf("https://") !== 0) continue;
    const w = typeof t.width === "number" ? t.width : 0;
    if (w > ancho) { ancho = w; mejor = t.url; }
  }
  return mejor;
}

function recolectar(nodo, nombres, salida, profundidad) {
  if (!nodo || typeof nodo !== "object" || profundidad > 30) return salida;
  if (Array.isArray(nodo)) {
    for (let i = 0; i < nodo.length; i++) {
      if (salida.total >= 90) break;
      recolectar(nodo[i], nombres, salida, profundidad + 1);
    }
    return salida;
  }
  for (const clave in nodo) {
    if (!Object.prototype.hasOwnProperty.call(nodo, clave)) continue;
    const v = nodo[clave];
    if (v === null || typeof v !== "object") continue;
    if (nombres.indexOf(clave) >= 0) {
      salida.items.push({ tipo: clave, datos: v });
      salida.total++;
      continue;
    }
    if (salida.total < 90) recolectar(v, nombres, salida, profundidad + 1);
  }
  return salida;
}

function juntar(root, nombres) {
  return recolectar(root, nombres, { items: [], total: 0 }, 0).items;
}

function tokenDeContinuacion(root) {
  const hits = juntar(root, ["continuationCommand", "nextContinuationData"]);
  for (let i = 0; i < hits.length; i++) {
    const d = hits[i].datos;
    if (d && typeof d.token === "string" && d.token) return d.token;
  }
  return null;
}

// ---------- item builders ----------
function itemDeVideo(v) {
  if (!v || typeof v.videoId !== "string" || !v.videoId) return null;
  const item = {
    id: "yt.v." + v.videoId,
    ref: "v:" + v.videoId,
    title: runsToText(v.title) || "Video de YouTube",
    kind: "movie"
  };
  const poster = bestThumb(v.thumbnail);
  if (poster) item.poster = poster;
  const canal = runsToText(v.ownerText) || runsToText(v.longBylineText) || "";
  if (canal) item.originalTitle = canal.slice(0, 120);
  const vistas = runsToText(v.viewCountText) || runsToText(v.shortViewCountText) || "";
  const hace = runsToText(v.publishedTimeText) || "";
  const descrip = runsToText(v.descriptionSnippet) || "";
  const partes = [];
  if (canal) partes.push("Canal: " + canal);
  if (vistas) partes.push(vistas);
  if (hace) partes.push(hace);
  if (descrip) partes.push(descrip);
  if (partes.length) item.overview = partes.join(" · ").slice(0, 300);
  const dur = parseDurMin(runsToText(v.lengthText));
  if (dur > 0) item.runtimeMinutes = dur;
  return item;
}

// ---------- resolución de enlaces ----------
function idDeEnlace(q) {
  if (!q) return null;
  q = String(q).trim();
  const m = q.match(/(?:youtube\.com\/(?:watch\?[^ ]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return null;
}

function alturaDeFormato(f) {
  if (typeof f.height === "number") return f.height;
  if (typeof f.qualityLabel === "string") {
    const m = f.qualityLabel.match(/(\d+)p/);
    if (m) return parseInt(m[1], 10);
  }
  return 0;
}

function elegirStreams(formats) {
  const cap = calidadMaxima();
  const capAlt = cap === "mejor" ? 100000 : parseInt(cap.replace(/\D/g, ""), 10) || 1080;

  // Preferir video+audio combinado primero (más simple de reproducir).
  const combinados = [];
  const adaptativos = [];

  for (let i = 0; i < formats.length; i++) {
    const f = formats[i];
    if (!f || !f.url || !/^https:\/\//.test(f.url)) continue;
    const mime = String(f.mimeType || "");
    const esVideo = mime.indexOf("video/") === 0;
    const esAudio = mime.indexOf("audio/") === 0;
    if (!esVideo && !esAudio) continue;

    const alt = alturaDeFormato(f);
    const entry = {
      url: f.url,
      quality: alt > 0 ? alt + "p" : (esAudio ? "audio" : "auto"),
      mimeType: mime,
      esVideo,
      esAudio,
      altura: alt,
      bitrate: f.bitrate || 0,
      contentLength: parseInt(f.contentLength || "0", 10) || 0
    };

    if (esVideo && f.audioQuality) {
      combinados.push(entry);
    } else {
      adaptativos.push(entry);
    }
  }

  const streams = [];

  if (combinados.length > 0) {
    combinados.sort((a, b) => b.altura - a.altura);
    const elegido = combinados.find(s => s.altura <= capAlt) || combinados[combinados.length - 1];
    streams.push({
      url: elegido.url,
      quality: elegido.quality,
      label: elegido.quality + " (combinado)"
    });
  }

  // Adaptativos: mejor video + mejor audio como pistas separadas si Kino las soporta.
  const videos = adaptativos.filter(s => s.esVideo).sort((a, b) => b.altura - a.altura);
  const audios = adaptativos.filter(s => s.esAudio).sort((a, b) => b.bitrate - a.bitrate);

  if (videos.length > 0) {
    const vElegido = videos.find(s => s.altura <= capAlt) || videos[videos.length - 1];
    if (vElegido && (!streams.length || vElegido.altura > (combinados[0] ? combinados[0].altura : 0))) {
      streams.unshift({
        url: vElegido.url,
        quality: vElegido.quality,
        label: vElegido.quality + " (video)"
      });
    }
  }

  if (audios.length > 0) {
    streams.push({
      url: audios[0].url,
      quality: "audio",
      label: "Audio " + (audios[0].bitrate ? Math.round(audios[0].bitrate / 1000) + "kbps" : "")
    });
  }

  return streams;
}

export async function resolve(ref) {
  const m = String(ref || "").match(/^v:([A-Za-z0-9_-]{11})$/);
  if (!m) throw new Error("Referencia inválida: " + ref);
  const videoId = m[1];

  const clientes = [ctxVr(), ctxIos(), ctxAndroid(), ctxWebSafari()];
  let ultimoError = null;

  for (let i = 0; i < clientes.length; i++) {
    const ctx = clientes[i];
    try {
      const j = await innertube("player", ctx, {
        videoId: videoId,
        contentCheckOk: true,
        racyCheckOk: true
      });
      const sd = j && j.streamingData;
      if (!sd) { ultimoError = new Error("sin streamingData"); continue; }

      const formats = [];
      if (Array.isArray(sd.formats)) {
        for (let k = 0; k < sd.formats.length; k++) formats.push(sd.formats[k]);
      }
      if (Array.isArray(sd.adaptiveFormats)) {
        for (let k = 0; k < sd.adaptiveFormats.length; k++) formats.push(sd.adaptiveFormats[k]);
      }

      const streams = elegirStreams(formats);
      if (streams.length === 0) { ultimoError = new Error("sin streams utilizables"); continue; }

      const vd = j.videoDetails || {};
      const video = {
        title: vd.title || "Video de YouTube",
        streams: streams
      };
      if (typeof vd.lengthSeconds === "string" && parseInt(vd.lengthSeconds, 10) > 0) {
        video.durationSeconds = parseInt(vd.lengthSeconds, 10);
      }
      if (vd.thumbnail && Array.isArray(vd.thumbnail.thumbnails)) {
        const p = bestThumb(vd.thumbnail);
        if (p) video.poster = p;
      }

      return { video: video };
    } catch (e) {
      ultimoError = e;
      continue;
    }
  }

  throw new Error("No se pudo resolver el video: " + (ultimoError ? ultimoError.message : "desconocido"));
}

// ---------- búsqueda ----------
async function buscarEnYouTube(query, cursor, limite) {
  const ctx = ctxAndroid();
  const cuerpo = cursor ? { continuation: cursor } : { query: query };
  const j = await innertube("search", ctx, cuerpo);
  const hits = juntar(j, ["videoRenderer", "videoWithContextRenderer", "gridVideoRenderer", "compactVideoRenderer"]);
  const items = [];
  const vistos = {};
  for (let i = 0; i < hits.length; i++) {
    const item = itemDeVideo(hits[i].datos);
    if (!item || vistos[item.id]) continue;
    vistos[item.id] = 1;
    items.push(item);
    if (items.length >= limite) break;
  }
  return { items: items, next: tokenDeContinuacion(j) };
}

async function buscarEnRespaldos(query, limite) {
  // Respaldo simple vía Invidious público.
  const instancias = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://invidious.tiekoetter.com"
  ];
  for (let i = 0; i < instancias.length; i++) {
    try {
      const j = await fetchJson(
        instancias[i] + "/api/v1/search?q=" + encodeURIComponent(query) + "&type=video",
        { method: "GET", headers: { "Accept": "application/json" }, timeoutMs: 6000 }
      );
      const arr = Array.isArray(j) ? j : [];
      const items = [];
      for (let k = 0; k < arr.length && items.length < limite; k++) {
        const v = arr[k];
        if (!v || typeof v.videoId !== "string" || v.videoId.length !== 11) continue;
        const item = {
          id: "yt.v." + v.videoId,
          ref: "v:" + v.videoId,
          title: String(v.title || "Video"),
          kind: "movie"
        };
        if (v.videoThumbnails && Array.isArray(v.videoThumbnails)) {
          const p = bestThumb({ thumbnails: v.videoThumbnails });
          if (p) item.poster = p;
        }
        if (v.author) item.originalTitle = String(v.author).slice(0, 120);
        if (v.lengthSeconds > 0) item.runtimeMinutes = Math.max(1, Math.round(v.lengthSeconds / 60));
        items.push(item);
      }
      if (items.length > 0) return { items: items, next: null };
    } catch (e) { continue; }
  }
  throw new Error("Sin respaldos disponibles");
}

export async function search(query) {
  const q = query && query.q ? String(query.q).trim() : "";
  const cursor = query && typeof query.cursor === "string" && query.cursor ? query.cursor : null;

  if (!q) return { items: [] };

  // Si pegaron un enlace de YouTube, abrirlo directo.
  if (!cursor) {
    const vid = idDeEnlace(q);
    if (vid) {
      const item = {
        id: "yt.v." + vid,
        ref: "v:" + vid,
        title: "Video de YouTube",
        kind: "movie",
        poster: "https://i.ytimg.com/vi/" + vid + "/hqdefault.jpg"
      };
      return { items: [item] };
    }
  }

  try {
    return await buscarEnYouTube(q, cursor, 30);
  } catch (e) {
    if (cursor) return { items: [] };
    try {
      return await buscarEnRespaldos(q, 30);
    } catch (e2) {
      return { items: [] };
    }
  }
}

// ---------- home: tendencias ----------
export async function home() {
  try {
    const j = await innertube("browse", ctxWeb(), {
      browseId: "FEtrending",
      params: "CgIIQhABOABCFRgBGg0IAxIHIAGQAQAoAzAB"
    });
    const hits = juntar(j, ["videoRenderer", "gridVideoRenderer", "compactVideoRenderer"]);
    const items = [];
    const vistos = {};
    for (let i = 0; i < hits.length; i++) {
      const item = itemDeVideo(hits[i].datos);
      if (!item || vistos[item.id]) continue;
      vistos[item.id] = 1;
      items.push(item);
      if (items.length >= 20) break;
    }
    if (items.length > 0) return { items: items };
  } catch (e) { /* sigue */ }
  return { items: [] };
}

// ---------- browse: categorías ----------
export async function browse(id) {
  return {
    items: [
      { id: "yt.cat.trending", ref: "cat:trending", title: "Tendencias", kind: "series" },
      { id: "yt.cat.music", ref: "cat:music", title: "Música", kind: "series" },
      { id: "yt.cat.gaming", ref: "cat:gaming", title: "Juegos", kind: "series" },
      { id: "yt.cat.news", ref: "cat:news", title: "Noticias", kind: "series" }
    ]
  };
}

// ---------- episodes: videos de una playlist o búsqueda ----------
export async function episodes(ref) {
  const m = String(ref || "").match(/^pl:([A-Za-z0-9_-]+)$/);
  if (!m) return { items: [] };
  try {
    const j = await innertube("browse", ctxAndroid(), {
      browseId: "VL" + m[1]
    });
    const hits = juntar(j, ["playlistVideoRenderer", "videoRenderer"]);
    const items = [];
    const vistos = {};
    for (let i = 0; i < hits.length; i++) {
      const item = itemDeVideo(hits[i].datos);
      if (!item || vistos[item.id]) continue;
      vistos[item.id] = 1;
      items.push(item);
    }
    return { items: items };
  } catch (e) {
    return { items: [] };
  }
}