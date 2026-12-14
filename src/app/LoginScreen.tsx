import { useState } from 'react';
import { login, restoreSession } from '../auth';
import { ErrorBanner, Field } from '../components';

/** 登录页：员工 / 客户双模式。从 App.tsx 抽出，独立成 feature。 */
export function LoginScreen({ onLogin }: { onLogin: (token: string) => void }) {
  const [mode, setMode] = useState<'staff' | 'user'>('staff');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true); setError('');
    const r = await login(mode, account.trim(), password);
    setBusy(false);
    if (r.ok) {
      const token = restoreSession();
      if (token) onLogin(token);
    } else {
      setError(r.message);
    }
  };

  return (
    <div className="login">
      <div className="login-card">
        <div className="brand"><span className="brand-mark">A</span><span>垣衡控制台</span></div>
        <h1>租户与审计控制台</h1>
        <p className="muted">租户、权限与审计统一管理 · Sa-Token 本地会话</p>
        <ErrorBanner error={error} />
        <div className="inline-form" style={{ marginBottom: 12 }}>
          <button className={mode === 'staff' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            onClick={() => { setMode('staff'); setAccount(''); }}>员工登录</button>
          <button className={mode === 'user' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            onClick={() => { setMode('user'); setAccount(''); }}>客户登录</button>
        </div>
        <Field label={mode === 'staff' ? '工号' : '手机号'}>
          <input className="input" value={account} onChange={(e) => setAccount(e.target.value)}
            placeholder={mode === 'staff' ? '例如 1001' : '手机号'} />
        </Field>
        <Field label="密码">
          <input className="input" type="password" value={password}
            onChange={(e) => setPassword(e.target.value)} placeholder="密码"
            onKeyDown={(e) => { if (e.key === 'Enter' && account && password && !busy) void submit(); }} />
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy || !account.trim() || !password}
          onClick={() => void submit()}>{busy ? '登录中…' : '登录'}</button>
        <div className="login-foot">认证由上游网关会话签发，前端不签发令牌、不持有内部服务令牌</div>
      </div>
    </div>
  );
}
