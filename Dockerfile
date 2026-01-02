# Stage 1: Dependencies
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json pnpm-lock.yaml* ./
RUN corepack enable pnpm
RUN pnpm install --frozen-lockfile

# Stage 2: Builder
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN corepack enable pnpm
RUN ls -la /app/drizzle.config.ts
RUN pnpm run build

# Stage 3: Production Image
FROM node:20-alpine AS runner
WORKDIR /app

# Add libc6-compat for compatibility
RUN apk add --no-cache libc6-compat

ENV NODE_ENV=production

# Copy built application
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Copy config and db files directly from build context (not from builder stage)
COPY drizzle.config.ts .
COPY .env.example ./.env
COPY src/db ./src/db

# Add non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

USER nextjs

EXPOSE 3000

ENV PORT=3000

CMD ["node", "dist/index.js"]
