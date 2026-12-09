# syntax=docker/dockerfile:1.7
FROM node:22.14.0-alpine AS build

WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/apos-web/package.json apps/apos-web/package.json
RUN npm ci

COPY apps/apos-web apps/apos-web
RUN npm run build -w apps/apos-web

FROM nginxinc/nginx-unprivileged:1.27.4-alpine AS runtime

COPY deploy/docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY deploy/docker/nginx/conf.d/00-apos.conf /etc/nginx/conf.d/00-apos.conf
COPY deploy/docker/nginx/conf.d/default.conf /etc/nginx/conf.d/default.conf
COPY deploy/docker/nginx/snippets/apos-security-headers.conf /etc/nginx/snippets/apos-security-headers.conf
COPY deploy/docker/nginx/snippets/apos-locations.conf /etc/nginx/snippets/apos-locations.conf
COPY --from=build /workspace/apps/apos-web/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
