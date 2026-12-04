FROM node:22-alpine AS build
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json frontend/
RUN cd frontend && npm ci
COPY backend/package.json backend/package-lock.json backend/
RUN cd backend && npm ci

COPY frontend frontend
COPY backend backend
RUN cd frontend && npm run build \
 && cd ../backend && npm run build && npm prune --omit=dev \
 && chmod -R a+rX /app/backend /app/frontend/dist

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/backend/package.json backend/package.json
COPY --from=build /app/backend/node_modules backend/node_modules
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/backend/drizzle backend/drizzle
COPY --from=build /app/frontend/dist frontend/dist
WORKDIR /app/backend
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
