'use client';

import { useState, useEffect, useCallback } from 'react';
import { useApiList, apiCall } from '@/hooks/use-api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChevronDown, ChevronRight, Search, Clock, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';

interface ImportLog {
  id: string;
  type: string;
  store_id: string | null;
  store_name: string | null;
  file_name: string | null;
  total_rows: number;
  matched_count: number;
  unmatched_count: number;
  unmatched_data: Array<{
    row: number;
    shop_sku: string;
    platform_sku: string;
    product_name: string;
    reason: string;
  }> | null;
  status: 'success' | 'partial' | 'failed';
  error_message: string | null;
  operator_id: string | null;
  operator_name: string | null;
  created_at: string;
}

const statusConfig = {
  success: { label: '全部匹配', icon: CheckCircle2, className: 'bg-green-100 text-green-700' },
  partial: { label: '部分匹配', icon: AlertCircle, className: 'bg-amber-100 text-amber-700' },
  failed: { label: '导入失败', icon: XCircle, className: 'bg-red-100 text-red-700' },
};

export default function StoreProductsImportLogsPage() {
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, loading, refresh } = useApiList<ImportLog>(
    '/api/import-logs',
    { type: 'store_products', search: search || undefined }
  );

  const handleSearch = useCallback(() => {
    setSearch(searchInput);
  }, [searchInput]);

  return (
    <div className="space-y-4">
      {/* Search bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索文件名、店铺名..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="pl-8"
          />
        </div>
        <Button variant="outline" size="sm" onClick={handleSearch}>
          <Search className="h-4 w-4 mr-1" /> 搜索
        </Button>
      </div>

      {/* Records */}
      {loading ? (
        <div className="text-center py-12 text-muted-foreground">加载中...</div>
      ) : data.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Clock className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>暂无导入记录</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((log) => {
            const config = statusConfig[log.status] || statusConfig.success;
            const StatusIcon = config.icon;
            const isExpanded = expandedId === log.id;
            const unmatched = log.unmatched_data || [];

            return (
              <Card key={log.id} className="overflow-hidden">
                {/* Record header */}
                <div
                  className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  )}

                  <StatusIcon className={cn('h-5 w-5 flex-shrink-0', {
                    'text-green-600': log.status === 'success',
                    'text-amber-600': log.status === 'partial',
                    'text-red-600': log.status === 'failed',
                  })} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">{log.file_name || '未命名文件'}</span>
                      <Badge variant="secondary" className={cn('text-xs', config.className)}>
                        {config.label}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      {log.store_name && <span>店铺: {log.store_name}</span>}
                      <span>总行数: {log.total_rows}</span>
                      <span className="text-green-600">匹配: {log.matched_count}</span>
                      {log.unmatched_count > 0 && (
                        <span className="text-amber-600">未匹配: {log.unmatched_count}</span>
                      )}
                      {log.operator_name && <span>操作人: {log.operator_name}</span>}
                      <span>{formatDateTime(log.created_at)}</span>
                    </div>
                  </div>
                </div>

                {/* Expanded detail: unmatched SKUs */}
                {isExpanded && unmatched.length > 0 && (
                  <div className="border-t border-border bg-muted/30">
                    <div className="px-4 py-3">
                      <div className="text-xs font-medium text-muted-foreground mb-2">
                        未匹配 SKU 列表（{unmatched.length} 条）
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border text-left text-muted-foreground">
                              <th className="py-1.5 pr-3 font-medium">行号</th>
                              <th className="py-1.5 pr-3 font-medium">销售平台SKU</th>
                              <th className="py-1.5 pr-3 font-medium">数据中台SKU</th>
                              <th className="py-1.5 pr-3 font-medium">产品名称</th>
                              <th className="py-1.5 font-medium">未匹配原因</th>
                            </tr>
                          </thead>
                          <tbody>
                            {unmatched.map((item, idx) => (
                              <tr key={idx} className="border-b border-border/50 last:border-0">
                                <td className="py-1.5 pr-3 text-muted-foreground">{item.row || idx + 1}</td>
                                <td className="py-1.5 pr-3 font-mono">{item.shop_sku || '-'}</td>
                                <td className="py-1.5 pr-3 font-mono">{item.platform_sku || '-'}</td>
                                <td className="py-1.5 pr-3 truncate max-w-[200px]">{item.product_name || '-'}</td>
                                <td className="py-1.5 text-amber-600">{item.reason || '中台SKU未找到'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Expanded detail: error message */}
                {isExpanded && log.error_message && (
                  <div className="border-t border-border bg-red-50 px-4 py-3">
                    <div className="text-xs text-red-600">
                      <span className="font-medium">错误信息: </span>
                      {log.error_message}
                    </div>
                  </div>
                )}

                {/* Expanded: no unmatched */}
                {isExpanded && unmatched.length === 0 && !log.error_message && (
                  <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
                    {log.status === 'success' ? '所有 SKU 均已匹配成功' : '无详细信息'}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
