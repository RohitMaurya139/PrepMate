# PrepMate web: the built frontend, served by Caddy, which also terminates
# HTTPS and proxies /api to the gateway (deploy/ec2/Caddyfile).
#
# The build context is the repository root, because the frontend imports
# backend/shared/pricing.js. backend/docker-compose.prod.yml builds it; by hand:
#
#   docker build -f deploy/ec2/web.Dockerfile \
#     --build-arg VITE_BACKEND_URL=https://example.duckdns.org \
#     --build-arg VITE_FIREBASE_APIKEY=... --build-arg VITE_RAZORPAY_KEY_ID=... .

FROM node:22-alpine AS build

WORKDIR /repo/frontend

# Dependencies first, so a source change does not invalidate this layer.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

# The price list the billing service charges from. It imports nothing.
COPY backend/shared/pricing.js /repo/backend/shared/pricing.js
COPY frontend ./

# Vite copies these into the JavaScript, so only public values belong here (the
# Firebase web key and the Razorpay key id are public by design). The build
# stops if any is missing or the API address is not https
# (frontend/scripts/build-env.js).
ARG VITE_BACKEND_URL
ARG VITE_FIREBASE_APIKEY
ARG VITE_RAZORPAY_KEY_ID
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL \
    VITE_FIREBASE_APIKEY=$VITE_FIREBASE_APIKEY \
    VITE_RAZORPAY_KEY_ID=$VITE_RAZORPAY_KEY_ID

RUN npm run build


FROM caddy:2-alpine

COPY deploy/ec2/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/frontend/dist /srv
