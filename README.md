# k8s labs

Hands-on Kubernetes/Helm basics in your browser. Type `kubectl`/`helm` commands in the UI terminal against a real local k3d cluster and watch the cluster react live.

Requires: docker, k3d, kubectl, helm (v4). `make up` checks for them first and tells you what to install if anything is missing. Internet access is needed for the first `make up` (images, Gateway API CRDs, Traefik chart).

```
make up        # create k3d cluster, build image, deploy the lab with Helm
make forward   # then open http://localhost:8080
make down      # delete the cluster
```

Already have an older cluster from a previous version? Run `make down && make up` to recreate it.

## What `make up` sets up

- k3d cluster on k3s v1.37 (1 server, 2 agents). Versions are pinned at the top of the `Makefile`.
- k3s's bundled Traefik and Gateway API CRDs are disabled. Instead `make up` installs the standard-channel Gateway API CRDs (v1.7.0) and Traefik (Helm chart, Gateway provider only). The Gateway API lesson creates the Gateway and HTTPRoute.
- Port `8081` on your machine maps to the cluster load balancer, so during that lesson `http://web.localhost:8081` reaches your HTTPRoute (cleanup removes it when you leave the lesson).
- The lab pod is pinned to the control-plane node, so the node drain lesson never evicts it.

## Content

31 lessons in four parts (Kubernetes Basics, Running Workloads, Operating & Securing, Packaging with Helm) plus a free-form Playground. Lessons live in `ui/public/lessons.json`; the array order is the display order. Each lesson has a short `blurb` for its card, a list of steps (a command, or an editable file saved under `/work` in the lab pod) and optional `setup` commands. Opening a lesson prepares its prerequisites and "Finish & clean up" resets the cluster. The practice Helm chart is `charts/demo`.

The UI is an Angular app in `ui/` (built inside Docker by `make up`, no local Node needed). Press `?` in the UI for keyboard shortcuts.

## Checking the lessons

`make check-lessons` runs every lesson command against the running lab and reports failures (about 15 minutes). Run part of it with `make check-lessons ARGS="12 16 -v"`.

`make check-ui` is a quick browser smoke test (Playwright, installed into `.venv-ui` on first run). Options: `BROWSER=firefox|chrome` (default firefox) and `SIZE=large|small` (default large). Screenshots are saved as `/tmp/ui-*.png`.

Both checks reset the cluster between lessons, so close any open lesson first and run them one at a time.

Run `make help` (or just `make`) to list the main commands.

The lab pod has cluster-admin on the throwaway cluster — don't point it at a real one.
