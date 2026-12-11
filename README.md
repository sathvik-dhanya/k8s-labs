# k8s-labs

Hands-on Kubernetes/Helm basics in your browser. Type `kubectl`/`helm` commands in the UI terminal against a real local k3d cluster and watch pods, ReplicaSets and Services react live.

Requires: docker, k3d, kubectl, helm (v4). `make up` checks for them first and tells you what to install if anything is missing. Internet access is needed for the first `make up` (images, Gateway API CRDs, Traefik chart).

```
make up        # create k3d cluster, build image, deploy the lab with Helm
make forward   # then open http://localhost:8080
make down      # delete the cluster
```

Already have an older cluster from a previous version? Run `make down && make up` to recreate it.

## What `make up` sets up

- k3d cluster on k3s v1.37 (1 server, 2 agents). Versions are pinned at the top of the `Makefile`.
- k3s's bundled Traefik and Gateway API CRDs are disabled. Instead `make up` installs the standard-channel Gateway API CRDs (v1.7.0) and Traefik (Helm chart, Gateway provider only). Lesson 21 creates the Gateway and HTTPRoute.
- Port `8081` on your machine maps to the cluster load balancer, so after lesson 21 `http://web.localhost:8081` reaches your HTTPRoute.
- The lab pod is pinned to the control-plane node, so the node drain lesson never evicts it.

## Content

Lessons are in `app/static/lessons.json`. A step is either a command (`cmd`) or an editable file (`file` + `content`) that is saved under `/work` inside the lab pod. The practice Helm chart is `charts/demo`.

## Checking the lessons

`make check-lessons` runs every lesson command against the running lab and reports failures (about 10 minutes). Run part of it with `make check-lessons ARGS="12 16 -v"`.

`make check-ui` is a quick browser smoke test (Playwright, installed into `.venv-ui` on first run). It runs in Firefox by default; use `make check-ui BROWSER=chrome` for Chrome (needs Chrome installed). It checks lessons, search, tooltips, Play, What changed, Reset, editors, terminal and cards, and that there are no JS errors.

Run `make help` (or just `make`) to list the main commands.

The lab pod has cluster-admin on the throwaway cluster — don't point it at a real one.
