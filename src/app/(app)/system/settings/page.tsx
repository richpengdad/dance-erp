'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Eye, EyeOff, Save, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { apiCall } from '@/hooks/use-api';

interface ConfigItem {
  key: string;
  value: string;
  description: string | null;
  updated_at: string;
  isSet: boolean;
}

export default function SystemSettingsPage() {
  const [configs, setConfigs] = useState<ConfigItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [jstToken, setJstToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiCall<ConfigItem[]>('/api/system/configs');
      const items = res.data || [];
      setConfigs(items);
      const jst = items.find((c) => c.key === 'jst_api_token');
      if (jst && jst.isSet) {
        // 显示脱敏值作为占位，实际编辑时清空
        setJstToken('');
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfigs();
  }, [loadConfigs]);

  const jstConfig = configs.find((c) => c.key === 'jst_api_token');

  const handleSave = async () => {
    if (!jstToken.trim()) {
      setError('请输入聚水潭API Token');
      return;
    }
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await apiCall('/api/system/configs', 'POST', {
        key: 'jst_api_token',
        value: jstToken.trim(),
      });
      setSaved(true);
      setJstToken('');
      setShowToken(false);
      await loadConfigs();
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                聚水潭 API Token
                {jstConfig?.isSet ? (
                  <Badge variant="default" className="bg-green-600">已配置</Badge>
                ) : (
                  <Badge variant="destructive">未配置</Badge>
                )}
              </CardTitle>
              <CardDescription className="mt-1">
                用于调用聚水潭开放平台接口，同步店铺产品关联关系
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {jstConfig?.isSet && jstConfig.value && (
            <div className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              当前Token：<code className="font-mono">{jstConfig.value}</code>
              <span className="ml-2 text-xs">
                更新于 {new Date(jstConfig.updated_at).toLocaleString('zh-CN')}
              </span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="jst-token">
              {jstConfig?.isSet ? '更新 Token' : '请输入 Token'}
            </Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="jst-token"
                  type={showToken ? 'text' : 'password'}
                  value={jstToken}
                  onChange={(e) => setJstToken(e.target.value)}
                  placeholder="Bearer eyJhbGciOiJIUzI1NiJ9..."
                  className="pr-10 font-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button onClick={handleSave} disabled={saving || !jstToken.trim()}>
                {saving ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : null}
                保存
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Token 格式为 JWT（以 eyJ 开头），在聚水潭开放平台后台获取。保存后将立即生效，无需重启服务。
            </p>
          </div>

          {saved && (
            <div className="flex items-center gap-2 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
              <CheckCircle2 className="h-4 w-4" />
              Token 已保存成功
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {error}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
