FROM registry.k8s.io/kubectl:v1.37.3 AS kubectl
FROM alpine/helm:4.3.3 AS helm

# Build the Angular UI
FROM node:lts-alpine AS ui
WORKDIR /ui
COPY ui/package.json ui/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ui ./
RUN npx ng build

FROM python:3.14-slim
COPY --from=kubectl /bin/kubectl /usr/local/bin/kubectl
COPY --from=helm /usr/bin/helm /usr/local/bin/helm
COPY app /app
COPY --from=ui /ui/dist/ui/browser /app/static
COPY charts/demo /charts/demo
WORKDIR /app
CMD ["python", "server.py"]
