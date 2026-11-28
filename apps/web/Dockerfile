# Website (Next.js standalone) for hosting in Ethiopia (D-57, MILESTONES 7.11).
# Build from the repository root (the website uses packages/shared):
#   docker build -f apps/web/Dockerfile \
#     --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<your supabase> \
#     --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key> \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://<website domain> \
#     -t freight-web .
#   docker run -p 3000:3000 freight-web
# Only the public URL and anon key are ever given to the website (CLAUDE.md). Never the service role key.

FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
# Only the website and the shared package are installed (the lock file lists every workspace).
RUN npm ci --workspace @freight/web --workspace @freight/shared --include-workspace-root --ignore-scripts --no-audit --no-fund

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build --workspace @freight/web

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/en > /dev/null || exit 1
CMD ["node", "apps/web/server.js"]
