# Single image: builds the React app, then runs the API which also serves the static frontend.
FROM registry.redhat.io/ubi9/nodejs-22-minimal:latest AS build
USER 0
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN cd frontend && npm ci --no-audit --no-fund
COPY frontend ./frontend
RUN cd frontend && npm run build

FROM registry.redhat.io/ubi9/nodejs-22-minimal:latest
USER 0
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend/src ./src
COPY backend/db ./db
COPY backend/scripts ./scripts
COPY --from=build /build/frontend/dist ./public
RUN chown -R 1001:0 /app && chmod -R g=u /app
ENV NODE_ENV=production STATIC_DIR=/app/public PORT=4000
# HOST must be set at deploy time to the pod/container interface address (never 0.0.0.0 by default).
USER 1001
EXPOSE 4000
CMD ["node", "src/server.js"]
