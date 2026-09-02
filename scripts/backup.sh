#!/bin/bash
# ============================================================
# backup.sh - 数据备份脚本
# 舞蹈服饰跨境电商ERP
# ============================================================
# 使用方式:
#   ./scripts/backup.sh              # 备份所有数据
#   ./scripts/backup.sh --db-only     # 仅备份数据库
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

set -a
source .env 2>/dev/null || true
set +a

BACKUP_DIR="${PROJECT_ROOT}/backups"
BACKUP_NAME="erp-backup-$(date +%Y%m%d_%H%M%S)"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_NAME}"
DB_ONLY=false

if [ "${1:-}" = "--db-only" ]; then
    DB_ONLY=true
fi

mkdir -p "$BACKUP_PATH"
log_info "开始备份: $BACKUP_NAME"

# ---- 1. 数据库备份 ----
log_info "步骤 1: 备份 PostgreSQL 数据库..."
DB_CONTAINER="dance-erp-postgres"
if docker ps --format '{{.Names}}' | grep -q "$DB_CONTAINER"; then
    docker exec "$DB_CONTAINER" pg_dump \
        -U "${DB_USER:-erp_admin}" \
        -d "${DB_NAME:-dance_erp}" \
        --format=custom \
        --file=/tmp/erp.dump 2>&1 || true
    docker cp "$DB_CONTAINER:/tmp/erp.dump" "${BACKUP_PATH}/database.dump"
    docker exec "$DB_CONTAINER" rm -f /tmp/erp.dump
    log_ok "数据库已备份: ${BACKUP_PATH}/database.dump"
else
    log_warn "PostgreSQL 容器未运行，跳过数据库备份"
    log_info "若使用 Supabase 云端，请通过 Supabase Dashboard 备份"
fi

if [ "$DB_ONLY" = true ]; then
    log_ok "仅数据库备份完成: $BACKUP_PATH"
    exit 0
fi

# ---- 2. 配置备份 ----
log_info "步骤 2: 备份配置文件..."
if [ -f .env ]; then
    cp .env "${BACKUP_PATH}/.env"
    log_ok "环境配置已备份"
fi

# ---- 3. Redis 持久化备份 ----
log_info "步骤 3: 备份 Redis 数据..."
REDIS_CONTAINER="dance-erp-redis"
if docker ps --format '{{.Names}}' | grep -q "$REDIS_CONTAINER"; then
    docker exec "$REDIS_CONTAINER" redis-cli --rdb /tmp/dump.rdb 2>/dev/null || true
    docker cp "$REDIS_CONTAINER:/data/appendonly.aof" "${BACKUP_PATH}/redis-aof" 2>/dev/null || true
    log_ok "Redis 数据已备份"
else
    log_warn "Redis 容器未运行，跳过"
fi

# ---- 4. 压缩 ----
log_info "步骤 4: 压缩备份文件..."
cd "$BACKUP_DIR"
tar -czf "${BACKUP_NAME}.tar.gz" "$BACKUP_NAME"
rm -rf "$BACKUP_NAME"

BACKUP_SIZE=$(du -h "${BACKUP_NAME}.tar.gz" | awk '{print $1}')
log_ok "备份压缩完成: ${BACKUP_NAME}.tar.gz ($BACKUP_SIZE)"

# ---- 5. 清理旧备份 (保留最近 7 天) ----
log_info "步骤 5: 清理旧备份 (保留 7 天)..."
find "$BACKUP_DIR" -name "erp-backup-*.tar.gz" -mtime +7 -delete 2>/dev/null || true
log_ok "旧备份已清理"

echo "========================================"
log_ok "备份完成!"
echo "  备份路径: ${BACKUP_DIR}/${BACKUP_NAME}.tar.gz"
echo "  备份大小: $BACKUP_SIZE"
echo "  备份时间: $(date '+%Y-%m-%d %H:%M:%S')"
echo "========================================"
