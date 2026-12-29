FROM node:24.24.0-bookworm-slim AS build
WORKDIR /opt/nocloop
COPY . .
RUN npm ci --ignore-scripts && npm run build:local

FROM node:24.24.0-bookworm-slim
WORKDIR /opt/nocloop
ENV NOCLOOP_HOME=/data NOCLOOP_TOKEN_FILE=/run/keys/uptimerobot.key NOCLOOP_CONTAINER=1
COPY --from=build /opt/nocloop/node_modules node_modules
COPY --from=build /opt/nocloop/packages packages
COPY --from=build /opt/nocloop/locales locales
COPY --from=build /opt/nocloop/apps/companion apps/companion
COPY --from=build /opt/nocloop/apps/web/vault.ts apps/web/
COPY --from=build /opt/nocloop/scripts/server.ts scripts/
COPY --from=build /opt/nocloop/dist-local dist-local
COPY --from=build /opt/nocloop/brand.ts /opt/nocloop/tsconfig.json /opt/nocloop/package.json /opt/nocloop/LICENSE ./
RUN mkdir -m 700 /data && chown node:node /data
USER node
HEALTHCHECK --interval=30s --timeout=8s CMD ["node","--import","tsx","apps/companion/cli.ts","diagnostics"]
CMD ["node","--import","tsx","apps/companion/cli.ts","start"]
