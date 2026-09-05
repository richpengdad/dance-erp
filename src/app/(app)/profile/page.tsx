'use client';

import { useState, useEffect } from 'react';
import { User, Lock, Save, Shield, Store } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { apiCall } from '@/hooks/use-api';

interface UserProfile {
  id: string;
  username: string;
  email: string | null;
  phone: string | null;
  display_name: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  user_stores?: Array<{
    store_id: string;
    stores: {
      id: string;
      name: string;
      platforms: { id: string; name: string; icon?: string | null };
      companies: { id: string; name: string };
    };
  }>;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Profile form
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Messages
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pwdMsg, setPwdMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    const res = await apiCall<UserProfile>('/api/auth/profile');
    if (res.success && res.data) {
      setProfile(res.data);
      setDisplayName(res.data.display_name || '');
      setEmail(res.data.email || '');
      setPhone(res.data.phone || '');
    }
    setLoading(false);
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    setProfileMsg(null);
    const res = await apiCall('/api/auth/profile', 'PUT', { display_name: displayName, email, phone });
    if (res.success) {
      setProfileMsg({ type: 'success', text: '个人信息更新成功' });
      loadProfile();
    } else {
      setProfileMsg({ type: 'error', text: res.error || '更新失败' });
    }
    setSavingProfile(false);
  };

  const handleChangePassword = async () => {
    setSavingPassword(true);
    setPwdMsg(null);
    const res = await apiCall('/api/auth/password', 'POST', { old_password: oldPassword, new_password: newPassword, confirm_password: confirmPassword });
    if (res.success) {
      setPwdMsg({ type: 'success', text: '密码修改成功，请重新登录' });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPwdMsg({ type: 'error', text: res.error || '修改失败' });
    }
    setSavingPassword(false);
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-muted-foreground">加载中...</div>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">个人中心</h1>
        <p className="text-sm text-muted-foreground mt-1">管理个人信息与账户安全</p>
      </div>

      {/* Account Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="h-4 w-4" /> 账户信息
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <Label className="text-muted-foreground">登陆名</Label>
            <p className="font-medium mt-1">{profile?.username}</p>
          </div>
          <div>
            <Label className="text-muted-foreground">员工姓名</Label>
            <p className="font-medium mt-1">{profile?.display_name || '-'}</p>
          </div>
          <div>
            <Label className="text-muted-foreground">账户状态</Label>
            <p className="font-medium mt-1">
              {profile?.is_active ? (
                <span className="inline-flex items-center gap-1 text-green-600">
                  <Shield className="h-3.5 w-3.5" /> 正常
                </span>
              ) : (
                <span className="text-red-600">已禁用</span>
              )}
            </p>
          </div>
          <div>
            <Label className="text-muted-foreground">注册时间</Label>
            <p className="font-medium mt-1">{profile?.created_at ? new Date(profile.created_at).toLocaleString('zh-CN') : '-'}</p>
          </div>
          <div>
            <Label className="text-muted-foreground">最后登录</Label>
            <p className="font-medium mt-1">{profile?.last_login_at ? new Date(profile.last_login_at).toLocaleString('zh-CN') : '暂未登录'}</p>
          </div>
        </CardContent>
      </Card>

      {/* Edit Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="h-4 w-4" /> 修改个人信息
          </CardTitle>
          <CardDescription>更新员工姓名、邮箱和手机号</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="displayName">员工姓名</Label>
              <Input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="请输入员工姓名" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">邮箱</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">手机号</Label>
              <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="请输入手机号" />
            </div>
          </div>
          {profileMsg && (
            <p className={`text-sm ${profileMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
              {profileMsg.text}
            </p>
          )}
          <div className="flex justify-end">
            <Button onClick={handleSaveProfile} disabled={savingProfile}>
              <Save className="h-4 w-4 mr-1" />
              {savingProfile ? '保存中...' : '保存'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4" /> 修改密码
          </CardTitle>
          <CardDescription>定期更换密码以保障账户安全</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="oldPassword">原密码</Label>
              <Input id="oldPassword" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} placeholder="请输入原密码" />
            </div>
            <div />
            <div className="space-y-2">
              <Label htmlFor="newPassword">新密码</Label>
              <Input id="newPassword" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="至少6位" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">确认新密码</Label>
              <Input id="confirmPassword" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="再次输入新密码" />
            </div>
          </div>
          {pwdMsg && (
            <p className={`text-sm ${pwdMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
              {pwdMsg.text}
            </p>
          )}
          <div className="flex justify-end">
            <Button onClick={handleChangePassword} disabled={savingPassword}>
              <Lock className="h-4 w-4 mr-1" />
              {savingPassword ? '修改中...' : '修改密码'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Associated Stores */}
      {profile?.user_stores && profile.user_stores.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Store className="h-4 w-4" /> 关联店铺
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {profile.user_stores.map((us) => (
              <div key={us.store_id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{us.stores.name}</span>
                  <span className="text-muted-foreground">{us.stores.platforms?.name}</span>
                </div>
                <span className="text-muted-foreground">{us.stores.companies?.name}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
