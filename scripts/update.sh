#!/bin/bash
# ============================================================
# update.sh - 版本更新脚本
# 舞蹈服饰跨境电商ERP
# ============================================================
# 使用方式:
#   ./scripts/update.sh              # 标准更新
#   ./scripts/update.sh --no-backup   # 跳过备份直接更新
# ============================================================
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info()  { echo -e "${BLUE}[INFO]${NC}  $1"; }
log_ok()    { echo -e "${GREEN}[OK]${NC}    $1"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_ROOT"

NO_BACKUP=false
if [ "${1:-}" = "--no-backup" ]; then
    NO_BACKUP=true
fi

log_info "舞蹈服饰跨境电商ERP - 版本更新"
log_info "项目根目录: $PROJECT_ROOT"
echo "========================================"

# ---- 1. 备份 ----
if [ "$NO_BACKUP" = false ]; then
    log_info "步骤 1/5: 执行备份..."
    bash "$SCRIPT_DIR/backup.sh" --db-only
    log_ok "备份完成"
else
    log_warn "跳过备份"
fi

# ---- 2. 拉取最新代码 ----
log_info "步骤 2/5: 拉取最新代码..."
if [ -d .git ]; then
    git fetch --all 2>&1 | tail -3
    CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)
    git pull origin "$CURRENT_BRANCH" 2>&1 | tail -5
    log_ok "代码已更新到最新"
else
    log_warn "非 Git 仓库，跳过代码拉取"
fi

# ---- 3. 构建新镜像 ----
log_info "步骤 3/5: 重新构建镜像..."
if docker compose build app 2>&1 | tail -5; then
    log_ok "新镜像构建完成"
else
    log_error "镜像构建失败"
    exit 1
fi

# ---- 4. 滚动更新 ----
log_info "步骤 4/5: 滚动更新服务..."
docker compose up -d --force-recreate --remove-orphans
log_ok "服务已更新"

# ---- 5. 健康检查 ----
log_info "步骤 5/5: 健康检查..."
MAX_RETRIES=30
set +a
source .env 2>/dev/null || true
set -a
for i in $(seq 1 $MAX_RETRIES); do
    if curl -sf "http://localhost:${APP_PORT:-5000}" > /dev/null 2>&1; then
        log_ok "应用服务已就绪"
        break
    fi
    if [ $i -eq $MAX_RETRIES ]; then
        log_error "服务未就绪！请检查: docker compose logs"
        exit 1
    fi
    sleep 1
done

echo "========================================"
log_ok "版本更新完成!"
echo ""
echo "  当前版本: $(git rev-parse --short HEAD 2>/dev/null || echo 'unknown')"
echo "  更新时间: $(date '+%Y-%m-%d %H:%M:%S')"
echo "  访问地址: http://localhost:${APP_PORT:-5000}"
echo "========================================"
