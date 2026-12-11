FROM registry.k8s.io/kubectl:v1.37.3 AS kubectl
FROM alpine/helm:4.3.3 AS helm

FROM python:3.12-slim
COPY --from=kubectl /bin/kubectl /usr/local/bin/kubectl
COPY --from=helm /usr/bin/helm /usr/local/bin/helm
COPY app /app
COPY charts/demo /charts/demo
WORKDIR /app
CMD ["python", "server.py"]
