CLUSTER := k8s-lab
K3S_IMAGE := rancher/k3s:v1.37.3-k3s1
GATEWAY_API := v1.7.0
TRAEFIK_CHART := 43.2.0

BROWSER ?= firefox
SIZE ?= large

.PHONY: help up forward down check-tools check-lessons check-ui

.DEFAULT_GOAL := help

## Show this help
help:
	@echo "k8s lab: learn Kubernetes and Helm in your browser"
	@echo ""
	@echo "Usage: make <command>"
	@echo ""
	@awk '/^## /{d=substr($$0,4);next} /^[a-z-]+:/{ if(d){split($$0,a,":"); printf "  make %-10s %s\n", a[1], d; d=""} }' $(MAKEFILE_LIST)
	@echo ""
	@echo "Typical session: make up, then make forward, open http://localhost:8080, and when done make down."

# Runs every lesson command against the running lab (needs `make up` first). Takes ~15 min. Usage: make check-lessons [ARGS="12 16 -v"]
check-lessons:
	@kubectl --context k3d-$(CLUSTER) port-forward svc/k8s-lab 18080:8080 >/dev/null 2>&1 & pf=$$!; \
	trap "kill $$pf" EXIT; sleep 3; \
	LAB_URL=http://localhost:18080 python3 scripts/check_lessons.py $(ARGS)

# Browser smoke test of the UI with Playwright (needs `make up` first). Usage: make check-ui [BROWSER=firefox|chrome] [SIZE=large|small]
check-ui:
	@test -x .venv-ui/bin/python || (python3 -m venv .venv-ui && .venv-ui/bin/pip install -q playwright)
	@if [ "$(BROWSER)" != "chrome" ]; then .venv-ui/bin/python -m playwright install $(BROWSER) >/dev/null; fi
	@kubectl --context k3d-$(CLUSTER) port-forward svc/k8s-lab 18080:8080 >/dev/null 2>&1 & pf=$$!; \
	trap "kill $$pf" EXIT; sleep 3; \
	LAB_URL=http://localhost:18080 BROWSER=$(BROWSER) SIZE=$(SIZE) .venv-ui/bin/python scripts/check_ui.py

# Verifies required CLIs are installed and Docker is running (runs automatically before `make up`)
check-tools:
	@missing=0; \
	for t in docker k3d kubectl helm; do \
	  if ! command -v $$t >/dev/null 2>&1; then \
	    missing=1; \
	    case $$t in \
	      docker)  hint="Install Docker Desktop (https://docs.docker.com/get-docker/) or Rancher Desktop (https://rancherdesktop.io)";; \
	      k3d)     hint="brew install k3d   (other OS: https://k3d.io/#installation)";; \
	      kubectl) hint="brew install kubectl   (other OS: https://kubernetes.io/docs/tasks/tools/)";; \
	      helm)    hint="brew install helm   (other OS: https://helm.sh/docs/intro/install/)";; \
	    esac; \
	    echo "✗ '$$t' is not installed. $$hint"; \
	  fi; \
	done; \
	if [ $$missing -eq 1 ]; then echo ""; echo "Install the missing tools above, then run 'make up' again."; exit 1; fi; \
	if ! docker info >/dev/null 2>&1; then echo "✗ Docker is installed but not running. Start Docker (or Rancher Desktop) and run 'make up' again."; exit 1; fi

## Create k3d cluster, build the lab image, deploy it with Helm
up: check-tools
	@k3d cluster list $(CLUSTER) >/dev/null 2>&1 || k3d cluster create $(CLUSTER) --image $(K3S_IMAGE) --agents 2 \
	  --k3s-arg "--disable=traefik@server:0" --k3s-arg "--disable=gateway-api-crd@server:0" -p "8081:80@loadbalancer" --wait
	@kubectl --context k3d-$(CLUSTER) apply --server-side -f https://github.com/kubernetes-sigs/gateway-api/releases/download/$(GATEWAY_API)/standard-install.yaml >/dev/null
	@helm repo add traefik https://traefik.github.io/charts --force-update >/dev/null
	@helm upgrade --install traefik traefik/traefik --version $(TRAEFIK_CHART) --kube-context k3d-$(CLUSTER) \
	  -n traefik --create-namespace --set providers.kubernetesGateway.enabled=true --set gateway.enabled=false \
	  --set providers.kubernetesIngress.enabled=false --wait >/dev/null
	@docker build -q -t k8s-lab:dev .
	@k3d image import k8s-lab:dev -c $(CLUSTER)
	@helm upgrade --install lab charts/lab --kube-context k3d-$(CLUSTER) --wait
	@kubectl --context k3d-$(CLUSTER) rollout restart deployment/k8s-lab >/dev/null
	@kubectl --context k3d-$(CLUSTER) rollout status deployment/k8s-lab
	@echo "Ready. Run: make forward  then open http://localhost:8080"

## Open the UI at http://localhost:8080 (Ctrl-C to stop)
forward:
	@kubectl --context k3d-$(CLUSTER) port-forward svc/k8s-lab 8080:8080

## Delete the cluster
down:
	@k3d cluster delete $(CLUSTER)
