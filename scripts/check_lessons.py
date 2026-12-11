"""Runs every lesson command through the lab API, saving editor files as a learner would.

Usage: check_lessons.py [FIRST [LAST]] [-v]
Needs the lab reachable (default http://localhost:8080, override with LAB_URL).
Commands marked "expectError" in lessons.json must fail; every other command must succeed.
"""
import json
import os
import sys
import time
import urllib.request

BASE = os.environ.get("LAB_URL", "http://localhost:8080")
args = [a for a in sys.argv[1:] if a != "-v"]
verbose = "-v" in sys.argv
first = int(args[0]) if args else 1
last = int(args[1]) if len(args) > 1 else 999
SETTLE = ("apply", "create ", "scale", "label", "taint", "restart", "cordon", "install", "upgrade", "autoscale")


def post(path, body):
    req = urllib.request.Request(BASE + path, json.dumps(body).encode())
    return json.load(urllib.request.urlopen(req, timeout=120))


lessons = json.load(urllib.request.urlopen(BASE + "/lessons.json"))["lessons"]
fails = []
for n, lesson in enumerate(lessons, 1):
    if not first <= n <= last:
        continue
    print(f"\n=== {lesson['title']}")
    for step in lesson["steps"]:
        if "file" in step:
            text = step["content"]
            text = "\n".join(text) if isinstance(text, list) else text
            post("/api/file", {"path": step["file"], "content": text + "\n"})
            continue
        cmd = step["cmd"]
        # time-based lessons need the cluster to catch up first
        if "get pods -l app=liveness-demo" in cmd:
            time.sleep(40)
        if cmd == "kubectl get hpa":
            time.sleep(75)
        res = post("/api/run", {"cmd": cmd})
        bad = bool(res["code"]) != bool(step.get("expectError"))
        # reading logs immediately after creating a pod races the container start; the UI hints at this
        if bad and cmd.startswith("kubectl logs") and "waiting to start" in res["output"]:
            time.sleep(8)
            res = post("/api/run", {"cmd": cmd})
            bad = bool(res["code"]) != bool(step.get("expectError"))
        if bad:
            fails.append(cmd)
        print(("  FAIL " if bad else "  ok   ") + cmd[:110])
        if bad or verbose:
            for line in res["output"].strip().splitlines()[: 12 if bad else 6]:
                print("       " + line[:150])
        if any(k in cmd for k in SETTLE):
            time.sleep(4)
        if "get hpa" in cmd or "describe hpa" in cmd:
            time.sleep(15)

print(f"\n{len(fails)} failed")
sys.exit(1 if fails else 0)
