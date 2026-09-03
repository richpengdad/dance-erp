#!/bin/bash
# 重置 admin 密码
# 用法: bash reset-password.sh
# 在服务器上执行: cd /opt/dance-erp && bash scripts/reset-password.sh

docker exec dance-erp-postgres psql -U erp_admin -d dance_erp -c "UPDATE sys_users SET password_hash = 'Dragon5141810' WHERE username = 'admin';"
echo "密码已重置，用户名: admin，密码: Dragon5141810"
