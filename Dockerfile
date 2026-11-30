# One container: the backend serves the built frontend (see backend/src/app.js).
# Build:  docker build -t ecopath-dashboard .   (Cloud Run builds it for you with --source)

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci
COPY backend backend
COPY frontend frontend
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/backend backend
COPY --from=build /app/frontend/dist frontend/dist
USER node
# Cloud Run sets PORT; config.js reads it.
CMD ["node", "backend/src/server.js"]
