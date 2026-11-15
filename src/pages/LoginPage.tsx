import { Button, Card, Form, Input, Typography, App } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../api/client';
import { brand } from '../theme';

export function LoginPage() {
  const { login } = useAuth();
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16, background: `linear-gradient(135deg, ${brand.indigo}, ${brand.violet})` }}>
      <Card style={{ width: '100%', maxWidth: 400 }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>Exvora Admin</Typography.Title>
        <Typography.Paragraph type="secondary">Sign in with your admin account.</Typography.Paragraph>
        <Form layout="vertical" onFinish={async (v) => {
          setBusy(true);
          try { await login(v.email, v.password); } catch (e) { message.error(errorMessage(e)); } finally { setBusy(false); }
        }}>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}><Input prefix={<MailOutlined />} autoComplete="username" /></Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true }]}><Input.Password prefix={<LockOutlined />} autoComplete="current-password" /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy}>Sign in</Button>
        </Form>
      </Card>
    </div>
  );
}
