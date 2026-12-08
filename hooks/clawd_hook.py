#!/usr/bin/env python3
"""Claude Code hook -> Clawd relay.

Claude Code her hook olayında bu betiği çalıştırır ve olay JSON'unu stdin'den verir.
Relay'e yalnızca olay adı ve (varsa) bildirim türü / hata türü gider; istem metni,
dosya yolu, komut ya da araç girdisi GÖNDERİLMEZ.

Yapılandırma (ilki bulunur):
  ortam değişkenleri  CLAWD_RELAY_URL, CLAWD_HOOK_KEY
  dosya               ~/.config/clawd/relay.json  {"url": "...", "hookKey": "..."}
Hata olursa sessizce çıkar: Claude Code'u asla bekletmez ya da durdurmaz.
"""
import json, os, sys, urllib.request

ALLOWED = {
    "SessionStart", "SessionEnd", "UserPromptSubmit", "PreToolUse", "PostToolUse",
    "PostToolUseFailure", "PermissionRequest", "Notification", "Stop", "StopFailure",
    "SubagentStart", "SubagentStop",
}


def config():
    url, key = os.environ.get("CLAWD_RELAY_URL"), os.environ.get("CLAWD_HOOK_KEY")
    if url and key:
        return url, key
    try:
        with open(os.path.expanduser("~/.config/clawd/relay.json")) as f:
            c = json.load(f)
        return c.get("url"), c.get("hookKey")
    except Exception:
        return None, None


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        return
    event = data.get("hook_event_name")
    if event not in ALLOWED:
        return
    url, key = config()
    if not url or not key:
        return
    body = {"event": event}
    if isinstance(data.get("notification_type"), str):
        body["notification_type"] = data["notification_type"]
    if event == "StopFailure" and isinstance(data.get("error"), str):
        body["error"] = data["error"]
    req = urllib.request.Request(
        url.rstrip("/") + "/hook",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key,
                 "User-Agent": "clawd-hook/1.0"},  # Cloudflare varsayılan Python imzasını engeller (1010)
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=4).read()
    except Exception:
        pass


if __name__ == "__main__":
    main()
