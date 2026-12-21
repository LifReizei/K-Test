{
  "id": "sponsorskiptube",
  "name": "SponsorSkipTube — YouTube sin publicidad",
  "version": "0.0.1",
  "apiVersion": 11,
  "entry": "plugin.js",
  "icon": "icon.png",
  "description": "YouTube con SponsorBlock integrado. Salta automáticamente patrocinios, intros, outros y autopromociones usando datos de SponsorBlock (CC BY-NC-SA 4.0).",
  "hosts": [
    "www.youtube.com",
    "youtube.com",
    "youtu.be",
    "*.ytimg.com",
    "*.googlevideo.com",
    "sponsor.ajay.app",
    "inv.nadeko.net",
    "invidious.nerdvpn.de",
    "invidious.tiekoetter.com",
    "pipedapi.kavin.rocks",
    "pipedapi.adminforge.de",
    "pipedapi.leptons.xyz",
    "piped-api.privacy.com.de",
    "api.piped.yt"
  ],
  "capabilities": [
    "search",
    "home",
    "browse",
    "episodes",
    "resolve",
    "segments"
  ],
  "browser": true,
  "debug": true,
  "settings": [
    {
      "key": "calidad",
      "label": "Calidad máxima",
      "type": "select",
      "default": "auto",
      "options": [
        { "value": "auto", "label": "Auto" },
        { "value": "4320", "label": "4320p60 8K" },
        { "value": "2160", "label": "2160p60 4K" },
        { "value": "1440", "label": "1440p60 HD" },
        { "value": "1080", "label": "1080p60 HD" },
        { "value": "720", "label": "720p60" },
        { "value": "480", "label": "480p" },
        { "value": "360", "label": "360p" }
      ]
    },
    {
      "key": "sponsorblock",
      "label": "SponsorBlock",
      "type": "boolean",
      "default": true,
      "description": "Saltar publicidad automáticamente"
    },
    {
      "key": "sb_categorias",
      "label": "Categorías de SponsorBlock a saltar",
      "type": "text",
      "default": "sponsor,selfpromo,interaction,intro,outro,preview,music_offtopic",
      "description": "Lista separada por comas. Categorías válidas: sponsor, selfpromo, interaction, intro, outro, preview, music_offtopic, fill, poi_highlight, chapter, sponsored_segment, exclusive_access"
    }
  ]
}