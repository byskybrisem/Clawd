#!/usr/bin/env python3
"""Clawd hook'larını ~/.claude/settings.json'a ekler (mevcut ayarları korur).

Kullanım:
  python3 hooks/install.py --url https://clawd-relay.<hesap>.workers.dev
  (hook anahtarı sorulur ve ekrana yazılmadan ~/.config/clawd/relay.json'a 0600 izinle kaydedilir)
  python3 hooks/install.py --uninstall
"""
import argparse, getpass, json, os, shutil, stat

EVENTS = ["UserPromptSubmit", "PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest",
          "Notification", "Stop", "StopFailure", "SessionEnd", "SubagentStart"]
TOOL_EVENTS = {"PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest"}
MARK = "clawd_hook.py"

ap = argparse.ArgumentParser()
ap.add_argument("--url")
ap.add_argument("--settings", default=os.path.expanduser("~/.claude/settings.json"))
ap.add_argument("--uninstall", action="store_true")
a = ap.parse_args()

src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "clawd_hook.py")
dst_dir = os.path.expanduser("~/.config/clawd")
dst = os.path.join(dst_dir, "clawd_hook.py")

try:
    with open(a.settings) as f:
        settings = json.load(f)
except FileNotFoundError:
    settings = {}
hooks = settings.setdefault("hooks", {})

# eski Clawd girdilerini temizle
for ev in list(hooks):
    groups = []
    for g in hooks[ev]:
        g["hooks"] = [h for h in g.get("hooks", []) if MARK not in h.get("command", "")]
        if g["hooks"]:
            groups.append(g)
    if groups:
        hooks[ev] = groups
    else:
        del hooks[ev]

if not a.uninstall:
    if not a.url:
        ap.error("--url gerekli")
    os.makedirs(dst_dir, exist_ok=True)
    shutil.copy(src, dst)
    os.chmod(dst, 0o755)
    key = os.environ.get("CLAWD_HOOK_KEY") or getpass.getpass("Clawd HOOK_KEY: ").strip()
    cfg = os.path.join(dst_dir, "relay.json")
    fd = os.open(cfg, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, stat.S_IRUSR | stat.S_IWUSR)
    with os.fdopen(fd, "w") as f:
        json.dump({"url": a.url.rstrip("/"), "hookKey": key}, f)
    for ev in EVENTS:
        entry = {"type": "command", "command": "python3 " + dst, "async": True, "timeout": 10}
        group = {"hooks": [entry]}
        if ev in TOOL_EVENTS:
            group["matcher"] = "*"
        hooks.setdefault(ev, []).append(group)

if not hooks:
    settings.pop("hooks", None)
os.makedirs(os.path.dirname(a.settings), exist_ok=True)
with open(a.settings, "w") as f:
    json.dump(settings, f, indent=2)
print("Clawd hook'ları " + ("kaldırıldı" if a.uninstall else "kuruldu") + ": " + a.settings)
