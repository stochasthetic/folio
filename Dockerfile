FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig*.json ./
COPY public public
COPY src src
COPY server server
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data && chmod 700 /data
COPY --from=build /app/dist dist
COPY src/lib/ledgerMath.ts src/lib/ledgerMath.ts
COPY server server
ENV FOLIO_DIR=/data FOLIO_CONTAINER=1 PORT=8787
USER node
CMD ["node", "server/folio.mjs", "serve"]
