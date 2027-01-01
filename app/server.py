"""Tiny lab backend: serves the UI, runs kubectl/helm commands, reports cluster state."""
import json
import os
import shlex
import subprocess
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

STATIC = os.path.join(os.path.dirname(__file__), "static")
ALLOWED = {"kubectl", "helm"}
WORK = "/work"
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json"}


def run(cmd):
    try:
        args = shlex.split(cmd)
    except ValueError as e:
        return f"parse error: {e}", 1
    if args and args[0] == "k":
        args[0] = "kubectl"
    if not args or args[0] not in ALLOWED:
        return "Only 'kubectl' (alias 'k') and 'helm' commands are allowed here.", 1
    try:
        for attempt in range(3):
            p = subprocess.run(args, capture_output=True, text=True, timeout=60)
            # the API server occasionally drops a connection right after a cluster reset; the request never ran, so retry
            if p.returncode == 0 or not any(t in p.stderr for t in ("connection reset by peer", ": EOF", "connection refused")):
                break
            time.sleep(1.5)
        code = 0 if args[:3] == ["kubectl", "auth", "can-i"] and p.returncode == 1 and p.stdout.strip() == "no" else p.returncode
        return p.stdout + p.stderr, code
    except subprocess.TimeoutExpired:
        return "Timed out after 60s (interactive/watch commands are not supported).", 124


def custom_labels(labels):
    return {k: v for k, v in labels.items() if not any(x in k for x in ("kubernetes.io", "k3s.io", "k3d"))}


def state():
    kinds = ("nodes,pods,deployments,replicasets,services,jobs,cronjobs,pvc,hpa,"
             "daemonsets,statefulsets,networkpolicies,poddisruptionbudgets,"
             "gateways.gateway.networking.k8s.io,httproutes.gateway.networking.k8s.io")
    out, code = run(f"kubectl get {kinds} -o json")
    try:
        items = json.loads(out)["items"]
    except ValueError:
        return {"error": out}
    res = {k: [] for k in ("nodes", "pods", "deployments", "replicasets", "services", "jobs",
                           "cronjobs", "pvcs", "hpas", "gateways", "routes", "daemonsets",
                           "statefulsets", "netpols", "pdbs")}
    for i in items:
        m, s, kind = i["metadata"], i.get("status", {}), i["kind"]
        sp = i.get("spec", {})
        labels = m.get("labels", {})
        if labels.get("app.kubernetes.io/name") == "k8s-lab" or m["name"] == "kubernetes":
            continue
        if kind == "Node":
            ready = any(c["type"] == "Ready" and c["status"] == "True" for c in s.get("conditions", []))
            res["nodes"].append({"name": m["name"], "ready": ready, "unschedulable": bool(sp.get("unschedulable")),
                                 "taints": [f'{t["key"]}={t.get("value", "")}:{t["effect"]}' for t in sp.get("taints", [])
                                            if "kubernetes.io" not in t["key"]],
                                 "labels": custom_labels(labels)})
        elif kind == "Pod":
            st = "Terminating" if m.get("deletionTimestamp") else s.get("phase", "Unknown")
            if st == "Succeeded":
                st = "Completed"
            css = s.get("containerStatuses", [])
            for cs in css:
                w = cs.get("state", {}).get("waiting")
                t = cs.get("state", {}).get("terminated")
                if w and st != "Terminating":
                    st = w.get("reason", st)
                elif t and t.get("reason") == "Error" and st != "Terminating":
                    st = "Error"
            inits = s.get("initContainerStatuses", [])
            if st == "Pending" and inits and not all(c.get("state", {}).get("terminated", {}).get("exitCode") == 0 for c in inits):
                st = "Init"
            ready = bool(css) and all(c.get("ready") for c in css)
            claims = [v["persistentVolumeClaim"]["claimName"] for v in sp.get("volumes", []) if "persistentVolumeClaim" in v]
            res["pods"].append({"name": m["name"], "node": sp.get("nodeName"), "status": st, "ready": ready,
                                "restarts": sum(c.get("restartCount", 0) for c in css), "claims": claims,
                                "labels": labels, "image": sp["containers"][0]["image"]})
        elif kind == "Deployment":
            res["deployments"].append({"name": m["name"], "want": sp.get("replicas", 0),
                                       "ready": s.get("readyReplicas", 0), "labels": labels})
        elif kind == "DaemonSet":
            res["daemonsets"].append({"name": m["name"], "want": s.get("desiredNumberScheduled", 0),
                                      "ready": s.get("numberReady", 0), "labels": labels})
        elif kind == "StatefulSet":
            res["statefulsets"].append({"name": m["name"], "want": sp.get("replicas", 0),
                                        "ready": s.get("readyReplicas", 0), "labels": labels})
        elif kind == "NetworkPolicy":
            res["netpols"].append({"name": m["name"], "selector": sp.get("podSelector", {}).get("matchLabels", {}),
                                   "from": [f for r in sp.get("ingress", []) for f in r.get("from", [])
                                            for f in [f.get("podSelector", {}).get("matchLabels", {})]],
                                   "types": sp.get("policyTypes", [])})
        elif kind == "PodDisruptionBudget":
            res["pdbs"].append({"name": m["name"], "min": sp.get("minAvailable"), "max": sp.get("maxUnavailable"),
                                "allowed": s.get("disruptionsAllowed", 0), "healthy": s.get("currentHealthy", 0),
                                "expected": s.get("expectedPods", 0)})
        elif kind == "ReplicaSet":
            if sp.get("replicas", 0) or s.get("replicas", 0):
                res["replicasets"].append({"name": m["name"], "want": sp.get("replicas", 0)})
        elif kind == "Service":
            res["services"].append({"name": m["name"], "selector": sp.get("selector", {}),
                                    "port": sp["ports"][0]["port"], "type": sp["type"]})
        elif kind == "Job":
            res["jobs"].append({"name": m["name"], "done": s.get("succeeded", 0), "want": sp.get("completions", 1),
                                "active": s.get("active", 0), "failed": s.get("failed", 0)})
        elif kind == "CronJob":
            res["cronjobs"].append({"name": m["name"], "schedule": sp.get("schedule"),
                                    "suspended": bool(sp.get("suspend"))})
        elif kind == "PersistentVolumeClaim":
            res["pvcs"].append({"name": m["name"], "phase": s.get("phase"),
                                "size": sp.get("resources", {}).get("requests", {}).get("storage", "")})
        elif kind == "HorizontalPodAutoscaler":
            metric = (s.get("currentMetrics") or [{}])[0].get("resource", {}).get("current", {}).get("averageUtilization")
            res["hpas"].append({"name": m["name"], "min": sp.get("minReplicas", 1), "max": sp.get("maxReplicas"),
                                "current": s.get("currentReplicas", 0), "desired": s.get("desiredReplicas", 0),
                                "cpu": metric})
        elif kind == "Gateway":
            conds = {c["type"]: c["status"] for c in s.get("conditions", [])}
            res["gateways"].append({"name": m["name"], "class": sp.get("gatewayClassName"),
                                    "programmed": conds.get("Programmed") == "True",
                                    "listeners": [f'{l["protocol"]}:{l["port"]}' for l in sp.get("listeners", [])]})
        elif kind == "HTTPRoute":
            accepted = any(c.get("type") == "Accepted" and c.get("status") == "True"
                           for p in s.get("parents", []) for c in p.get("conditions", []))
            backends = [{"name": b["name"], "weight": b.get("weight", 1)}
                        for r in sp.get("rules", []) for b in r.get("backendRefs", [])]
            res["routes"].append({"name": m["name"], "hosts": sp.get("hostnames", []), "accepted": accepted,
                                  "gateways": [p["name"] for p in sp.get("parentRefs", [])], "backends": backends})
    return res


KEEP_NS = {"default", "kube-system", "kube-public", "kube-node-lease", "traefik"}
RESET_KINDS = ("deployments,statefulsets,daemonsets,jobs,cronjobs,services,horizontalpodautoscalers,"
               "persistentvolumeclaims,pods,httproutes.gateway.networking.k8s.io,gateways.gateway.networking.k8s.io,"
               "networkpolicies,resourcequotas,limitranges,poddisruptionbudgets")


def reset_cluster():
    """Put the cluster back to its just-created state: remove everything the lessons create, keep the lab itself."""
    log = []

    def kc(*args):
        p = subprocess.run(["kubectl", *args], capture_output=True, text=True, timeout=150)
        return p.stdout.strip()

    def items(kind):
        try:
            return json.loads(kc("get", kind, "-o", "json") or "{}").get("items", [])
        except ValueError:
            return []

    # Helm releases in the default namespace (the lab's own release is kept)
    for rel in kc("get", "secrets", "-l", "owner=helm,status=deployed", "-o", "jsonpath={.items[*].metadata.labels.name}").split():
        if rel != "lab":
            r = subprocess.run(["helm", "uninstall", rel, "--wait", "--timeout=60s"], capture_output=True, text=True, timeout=150)
            log.append(f"helm release {rel} removed" if not r.returncode else f"could not remove helm release {rel}")
    kc("delete", RESET_KINDS, "-l", "app.kubernetes.io/name!=k8s-lab", "--ignore-not-found", "--now", "--wait=true", "--timeout=60s")
    log.append("workloads, services, jobs, volumes and routes removed")

    for kind, skip in (("configmaps", {"kube-root-ca.crt"}), ("secrets", set()), ("serviceaccounts", {"default", "k8s-lab"}),
                       ("roles", set()), ("rolebindings", set())):
        for i in items(kind):
            m = i["metadata"]
            if m["name"] in skip or m.get("labels", {}).get("app.kubernetes.io/name") == "k8s-lab":
                continue
            if i.get("type", "").startswith("helm.sh/") or m.get("labels", {}).get("owner") == "helm":
                continue
            kc("delete", kind[:-1], m["name"], "--ignore-not-found", "--now", "--wait=true", "--timeout=60s")
    for i in items("namespaces"):
        if i["metadata"]["name"] not in KEEP_NS:
            kc("delete", "namespace", i["metadata"]["name"], "--ignore-not-found", "--wait=true", "--timeout=90s")
    log.append("extra namespaces, config, secrets and RBAC removed")

    for n in items("nodes"):
        name, sp = n["metadata"]["name"], n.get("spec", {})
        if sp.get("unschedulable"):
            kc("uncordon", name)
        for t in sp.get("taints", []):
            if "kubernetes.io" not in t["key"]:
                kc("taint", "node", name, f'{t["key"]}-')
        for k in n["metadata"].get("labels", {}):
            if not any(x in k for x in ("kubernetes.io", "k3s.io", "k3d")):
                kc("label", "node", name, f"{k}-")
    log.append("nodes uncordoned, custom taints and labels removed")

    if os.path.isdir(WORK):
        for entry in os.listdir(WORK):
            path = os.path.join(WORK, entry)
            subprocess.run(["rm", "-rf", path])
        log.append("saved files in /work removed")
    return "Cluster reset.\n  " + "\n  ".join(log) + "\nEverything is gone."


def save_file(path, content):
    root = os.path.realpath(WORK)
    target = os.path.realpath(os.path.join(root, os.path.relpath(path, WORK)))
    if not path.startswith(WORK + "/") or not target.startswith(root + os.sep):
        return "Files can only be saved under /work", 400
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "w") as f:
        f.write(content)
    return "saved", 200


class H(BaseHTTPRequestHandler):
    def send(self, body, ctype="application/json", code=200):
        data = body if isinstance(body, bytes) else body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/api/state":
            return self.send(json.dumps(state()))
        rel = os.path.normpath(self.path.split("?")[0].lstrip("/"))
        path = os.path.realpath(os.path.join(STATIC, rel))
        if not path.startswith(os.path.realpath(STATIC) + os.sep) or not os.path.isfile(path):
            # Pages like /lessons/pods are handled by the Angular router: serve the app shell.
            if os.path.splitext(rel)[1] or rel.startswith("api"):
                return self.send("not found", "text/plain", 404)
            path = os.path.join(STATIC, "index.html")
        with open(path, "rb") as f:
            self.send(f.read(), TYPES.get(os.path.splitext(path)[1], "application/octet-stream"))

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        if self.path == "/api/file":
            msg, code = save_file(body.get("path", ""), body.get("content", ""))
            return self.send(json.dumps({"output": msg, "code": 0 if code == 200 else 1}), code=code)
        if self.path == "/api/reset":
            return self.send(json.dumps({"output": reset_cluster(), "code": 0}))
        if self.path != "/api/run":
            return self.send("not found", "text/plain", 404)
        out, code = run(body.get("cmd", ""))
        self.send(json.dumps({"output": out, "code": code}))

    def log_message(self, *a):
        pass


def write_kubeconfig():
    """kubectl ignores in-cluster config when flags like --as are used, so give it a real kubeconfig."""
    sa = "/var/run/secrets/kubernetes.io/serviceaccount"
    host, port = os.environ.get("KUBERNETES_SERVICE_HOST"), os.environ.get("KUBERNETES_SERVICE_PORT")
    if not (host and port and os.path.exists(sa + "/token")):
        return
    cfg = "/tmp/kubeconfig"
    with open(cfg, "w") as f:
        f.write(f"""apiVersion: v1
kind: Config
clusters:
- name: k3d
  cluster: {{server: "https://{host}:{port}", certificate-authority: {sa}/ca.crt}}
users:
- name: lab
  user: {{tokenFile: {sa}/token}}
contexts:
- name: lab
  context: {{cluster: k3d, user: lab}}
current-context: lab
""")
    os.environ["KUBECONFIG"] = cfg


if __name__ == "__main__":
    write_kubeconfig()
    print("k8s-lab listening on :8080", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8080), H).serve_forever()
