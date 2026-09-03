# ============================================================
# Dockerfile - 舞蹈服饰跨境电商ERP - 前端多阶段构建
# ============================================================

# ---------- Stage 1: Dependencies ----------
FROM node:20-alpine AS deps
LABEL maintainer="ERP Team"
WORKDIR /app

# 启用 pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# 复制 lock 文件和 package.json
COPY package.json pnpm-lock.yaml* ./

# 安装依赖
RUN pnpm install --frozen-lockfile

# ---------- Stage 2: Builder ----------
FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache bash
RUN corepack enable && corepack prepare pnpm@latest --activate

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 设置环境变量
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# 构建阶段需要 devDependencies（typescript 等），覆盖为 development
ENV NODE_ENV=development

# 构建
RUN pnpm run build

# ---------- Stage 3: Runner ----------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV PORT=5000
ENV HOSTNAME=0.0.0.0

# 安装 tini 用于信号处理
RUN apk add --no-cache tini

# 创建非 root 用户
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# 复制构建产物
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# 复制部署脚本
COPY --chown=nextjs:nodejs scripts/ ./scripts/
RUN chmod +x ./scripts/*.sh

USER nextjs

EXPOSE 5000

ENTRYPOINT ["tini", "--"]
CMD ["node", "server.js"]
