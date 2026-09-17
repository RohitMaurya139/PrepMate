# interview service
#
# Build from the backend/ directory, not from this folder:
#   docker build -f services/interview/Dockerfile -t fresherai-interview .
#
# The build context has to be backend/ because every service imports
# backend/shared, which lives outside its own directory.

FROM node:22-alpine AS deps

WORKDIR /app

# Workspace dependencies (ioredis, used by shared/redis).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Service dependencies. Copied separately so a source change does not
# invalidate the dependency layer.
COPY services/interview/package.json services/interview/package-lock.json ./services/interview/
RUN cd services/interview && npm ci --omit=dev


FROM node:22-alpine AS runtime

# dumb-init reaps zombies and forwards SIGTERM, which the graceful-shutdown
# handler in shared/http depends on when ECS stops a task.
RUN apk add --no-cache dumb-init

ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/services/interview/node_modules ./services/interview/node_modules

COPY shared ./shared
COPY services/interview ./services/interview

# Run unprivileged. `node` is a non-root user that ships with the base image.
USER node

WORKDIR /app/services/interview

EXPOSE 8003

# Lets Docker/ECS see an unhealthy task even when the process is still alive
# (for example when MongoDB has gone away).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8003)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "index.js"]
