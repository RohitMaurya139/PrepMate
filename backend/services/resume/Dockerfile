# resume service
#
# Build from the backend/ directory, not from this folder:
#   docker build -f services/resume/Dockerfile -t fresherai-resume .
#
# The build context has to be backend/ because every service imports
# backend/shared, which lives outside its own directory.
#
# Debian (bookworm-slim) rather than Alpine: the resume builder's PDF download
# prints with a headless Chromium, which needs glibc and the system libraries
# Playwright installs below.

FROM node:22-bookworm-slim AS deps

WORKDIR /app

# Workspace dependencies (ioredis, used by shared/redis).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Service dependencies. Copied separately so a source change does not
# invalidate the dependency layer.
COPY services/resume/package.json services/resume/package-lock.json ./services/resume/
RUN cd services/resume && npm ci --omit=dev


FROM node:22-bookworm-slim AS runtime

# dumb-init reaps zombies (Chromium's helper processes among them) and forwards
# SIGTERM, which the graceful-shutdown handler in shared/http depends on when
# ECS stops a task. fonts-liberation gives Chromium metric-compatible fallbacks;
# the resume fonts themselves are inlined from @fontsource.
RUN apt-get update \
  && apt-get install -y --no-install-recommends dumb-init fonts-liberation \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/services/resume/node_modules ./services/resume/node_modules

# The headless Chromium shell matching the pinned playwright-core, plus the
# system libraries it needs. Installed as root into a path every user can read.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN cd services/resume \
  && npx playwright-core install --with-deps chromium-headless-shell \
  && chmod -R a+rX /ms-playwright

COPY shared ./shared
COPY services/resume ./services/resume

# Uploads are written then deleted immediately. Keep them on a writable path
# that the unprivileged user owns, outside the read-only application code.
ENV UPLOAD_DIR=/tmp/uploads

# Run unprivileged. `node` is a non-root user that ships with the base image.
USER node

WORKDIR /app/services/resume

EXPOSE 8002

# Lets Docker/ECS see an unhealthy task even when the process is still alive
# (for example when MongoDB has gone away).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8002)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "index.js"]
