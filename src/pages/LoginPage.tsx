import { Button, Form, Input, App } from 'antd';
import { LockOutlined, MailOutlined, SafetyCertificateOutlined, TrophyOutlined, LineChartOutlined, BookOutlined } from '@ant-design/icons';
import { useState, type CSSProperties, type MouseEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../api/client';
import '../login.css';

const BARS = [40, 65, 50, 85, 60, 95, 75];

export function LoginPage() {
  const { login } = useAuth();
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const [tilt, setTilt] = useState({ mx: 0.5, my: 0.5 });
  // pointer position over the hero tilts the 3D scene
  const onMove = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ mx: (e.clientX - r.left) / r.width, my: (e.clientY - r.top) / r.height });
  };
  return (
    <div className="lg">
      <section className="lg-hero" onMouseMove={onMove} style={{ '--mx': tilt.mx, '--my': tilt.my } as CSSProperties}>
        <div className="lg-brand"><span className="lg-logo"><TrophyOutlined style={{ color: '#fff' }} /></span>Exvora</div>

        <div className="lg-scene" aria-hidden>
          <div className="lg-stage">
            <div className="lg-floor" />
            <div className="lg-card lg-c1">
              <BookOutlined style={{ fontSize: 22, color: '#34d399' }} />
              <h4>Mock tests</h4><small>Exam-like papers with solutions</small>
              <div className="lg-bars">{BARS.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 0.25}s` }} />)}</div>
            </div>
            <div className="lg-card lg-c2">
              <LineChartOutlined style={{ fontSize: 22, color: '#a5b4fc' }} />
              <h4>Live analytics</h4><small>Scores, accuracy and growth</small>
              <svg viewBox="0 0 220 70" width="100%" height="70" style={{ marginTop: 8 }}>
                <defs><linearGradient id="lg-g" x1="0" x2="1"><stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#818cf8" /></linearGradient></defs>
                <polyline points="0,58 30,46 60,52 90,30 120,36 150,16 185,22 220,6" fill="none" stroke="url(#lg-g)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="lg-card lg-c3" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <svg className="lg-ring" viewBox="0 0 76 76">
                <circle cx="38" cy="38" r="30" fill="none" stroke="#ffffff22" strokeWidth="8" />
                <circle cx="38" cy="38" r="30" fill="none" stroke="#fbbf24" strokeWidth="8" strokeLinecap="round" transform="rotate(-90 38 38)" />
              </svg>
              <div><h4 style={{ margin: 0 }}>Rank up</h4><small>Leaderboards that motivate</small></div>
            </div>
            <div className="lg-orb lg-o1" /><div className="lg-orb lg-o2" /><div className="lg-orb lg-o3" />
            <div className="lg-cube"><i /><i /><i /><i /><i /><i /></div>
          </div>
        </div>

        <div className="lg-copy">
          <h1>Run the platform that helps students <span>win their exams.</span></h1>
          <p>Manage tests, content, students and rewards from one place.</p>
        </div>
      </section>

      <section className="lg-form">
        <div className="lg-panel">
          <h2>Welcome back</h2>
          <p>Sign in with your admin account.</p>
          <Form layout="vertical" requiredMark={false} onFinish={async (v) => {
            setBusy(true);
            try { await login(v.email, v.password); } catch (e) { message.error(errorMessage(e)); } finally { setBusy(false); }
          }}>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}><Input size="large" prefix={<MailOutlined />} autoComplete="username" placeholder="you@exvora.in" /></Form.Item>
            <Form.Item name="password" label="Password" rules={[{ required: true }]}><Input.Password size="large" prefix={<LockOutlined />} autoComplete="current-password" placeholder="Your password" /></Form.Item>
            <Button type="primary" htmlType="submit" block loading={busy} size="large">Sign in</Button>
          </Form>
          <div className="lg-foot"><SafetyCertificateOutlined /> Secured admin access</div>
        </div>
      </section>
    </div>
  );
}
