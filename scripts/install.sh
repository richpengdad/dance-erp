#!/bin/bash
# ============================================================
# install.sh - 一键部署脚本
# 舞蹈服饰跨境电商ERP
# ============================================================
# 使用方式:
#   ./scripts/install.sh              # 标准安装
#   ./scripts/install.sh --local-db   # 使用本地 PostgreSQL
# ============================================================
set -euo pipefail

# ---- 颜色输出 ----
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info()  { echo -e "${BLUE}[INFO]${NC}  $1"; }
log_ok()    { echo -e "${GREEN}[OK]${NC}    $1"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# ---- 检查 root ----
if [ "$EUID" -ne 0 ]; then
    log_warn "建议以 root 用户运行，当前用户: $(whoami)"
fi

# ---- 项目根目录 ----
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_ROOT"

log_info "舞蹈服饰跨境电商ERP - 安装部署"
log_info "项目根目录: $PROJECT_ROOT"
echo "========================================"

# ---- 1. 检查 Docker ----
log_info "步骤 1/6: 检查 Docker 环境..."
if ! command -v docker &> /dev/null; then
    log_error "Docker 未安装！请先安装 Docker。"
    log_info "安装命令: curl -fsSL https://get.docker.com | sh"
    exit 1
fi
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null 2>&1; then
    log_error "Docker Compose 未安装！"
    exit 1
fi
log_ok "Docker 环境正常: $(docker --version)"

# ---- 2. 检查/创建 .env ----
log_info "步骤 2/6: 检查环境配置..."
if [ ! -f .env ]; then
    log_warn ".env 文件不存在，正在从模板创建..."
    cat > .env << 'ENVEOF'
# === 应用 ===
APP_PORT=5000

# === 数据库 (本地 PostgreSQL) ===
DB_NAME=dance_erp
DB_USER=erp_admin
DB_PASSWORD=ChangeThisInProduction
DB_PORT=5432

# === PostgREST (Supabase 兼容 REST API - 本地模式) ===
JWT_SECRET=dance-erp-postgrest-jwt-secret-2024-secure
SUPABASE_ANON_KEY=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6ImRhbmNlLWVycCIsImlhdCI6MTc4ODQyNzM0OCwiZXhwIjoxODkzNDU2MDAwfQ.rpct-RfhhlU-zOVITKEQOtaPH7lnUHtBTocTpMd1gZo
SUPABASE_SERVICE_ROLE_KEY=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoiZGFuY2UtZXJwIiwiaWF0IjoxNzg4NDI3MzQ4LCJleHAiOjE4OTM0NTYwMDB9.20SvCgvMkAdBhXFU3XXyWAgy8D6hmCtVNrTC1APVSpY

# === Redis ===
REDIS_PORT=6379

# === 中台 API ===
MID_PLATFORM_API_URL=
MID_PLATFORM_API_TOKEN=
ENVEOF
    log_warn ".env 文件已创建，请修改 DB_PASSWORD 后重新运行"
    log_info "必填项: DB_PASSWORD (数据库密码)"
    log_info "编辑命令: vim .env"
    exit 0
fi
log_ok ".env 文件存在"

# 加载环境变量
set -a
source .env
set +a

# ---- 3. 构建镜像 ----
log_info "步骤 3/6: 构建应用镜像..."
if docker compose build app 2>&1 | tail -5; then
    log_ok "应用镜像构建完成"
else
    log_error "镜像构建失败"
    exit 1
fi

# ---- 4. 启动服务 ----
log_info "步骤 4/6: 启动服务..."
docker compose up -d
log_ok "服务已启动"

# ---- 5. 等待健康检查 ----
log_info "步骤 5/6: 等待服务就绪..."
MAX_RETRIES=30
for i in $(seq 1 $MAX_RETRIES); do
    if curl -sf "http://localhost:${APP_PORT:-5000}" > /dev/null 2>&1; then
        log_ok "应用服务已就绪"
        break
    fi
    if [ $i -eq $MAX_RETRIES ]; then
        log_warn "应用服务未在 $MAX_RETRIES 秒内就绪，请手动检查: docker compose logs"
    fi
    sleep 1
done

# ---- 6. 输出信息 ----
log_info "步骤 6/6: 部署完成"
echo "========================================"
echo ""
log_ok "舞蹈服饰跨境电商ERP 已成功部署!"
echo ""
echo "  访问地址:  http://$(hostname -I 2>/dev/null | awk '{print $1}' || echo 'localhost'):${APP_PORT:-5000}"
echo "  默认账号:  admin / admin"
echo ""
echo "  常用命令:"
echo "    查看日志:   docker compose logs -f"
echo "    重启服务:   docker compose restart"
echo "    停止服务:   docker compose down"
echo "    备份数据:   ./scripts/backup.sh"
echo "    更新版本:   ./scripts/update.sh"
echo ""
