FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build
# the version of the files of public/, that have no hash in their name: see src/index.html
RUN V=$(find public -type f | sort | xargs cat | sha256sum | cut -c1-10) \
    && sed -i "s/?v=dev/?v=$V/g; s/data-build=\"dev\"/data-build=\"$V\"/" dist/nerdz-client/browser/index.html \
    && ! grep -q '=dev"' dist/nerdz-client/browser/index.html

FROM caddy:2
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/nerdz-client/browser /srv
# passed by the pipeline
ARG GIT_COMMIT=unknown
LABEL org.opencontainers.image.source="https://github.com/DrJest/nerdz-client" \
      org.opencontainers.image.revision="${GIT_COMMIT}" \
      org.opencontainers.image.licenses="AGPL-3.0"

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD ["wget", "-q", "--spider", "http://127.0.0.1/config.json"]
