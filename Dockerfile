# syntax=docker/dockerfile:1.7
#
# Production image for the White Wheels website (Next.js, standalone output).
#
# NEXT_PUBLIC_* values are compiled into the browser bundle at BUILD time, so pass
# them as build args (one image per environment):
#
#   docker build \
#     --build-arg NEXT_PUBLIC_API_URL=https://white-wheels-backend.onrender.com \
#     --build-arg NEXT_PUBLIC_APP_URL=https://whitewheels.ng \
#     -t white-wheels-web .
#   docker run -p 3000:3000 white-wheels-web
#
# Render: New Web Service -> Runtime "Docker" -> this repo. Add NEXT_PUBLIC_API_URL
# and NEXT_PUBLIC_APP_URL as environment variables; Render passes them to the
# matching ARGs below during the build. Health check path: /

ARG NODE_VERSION=24

# ---------------------------------------------------------------- dependencies
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
# libc6-compat: some Next.js native helpers (SWC) expect glibc symbols on Alpine.
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# ---------------------------------------------------------------- build
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
RUN apk add --no-cache libc6-compat

ARG NEXT_PUBLIC_API_URL=https://white-wheels-backend.onrender.com
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
# public/ may be empty (git does not keep empty folders); the runtime stage copies it.
RUN mkdir -p public && npm run build

# ---------------------------------------------------------------- runtime
FROM node:${NODE_VERSION}-alpine AS runtime
# tini forwards SIGTERM so the server shuts down cleanly on deploys.
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Standalone server (includes its own minimal node_modules) + static assets.
# The standalone output does NOT include public/ or .next/static: both must be
# copied, or every /images, /videos and /_next/static request returns 404.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

# Never run as root.
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/" > /dev/null || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
