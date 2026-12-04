# GrantRadar on Railway: build SPA + Node server adapter, run on a slim image.
# SQLite lives on the Railway Volume mounted at /data.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/migrations ./migrations
EXPOSE 8080
CMD ["node", "dist-server/server/railway-server.js"]
