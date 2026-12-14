/**
 * 认证接入：网关注入的本地会话（无 OAuth2 / OIDC / PKCE）。
 *
 * 登录走上游网关接口：
 *   - 客户：POST /api/auth/login        { phone, password }
 *   - 员工：POST /api/auth/staffLogin   { empId, password }
 * 响应 R{code,msg,data}，code=200 成功；Sa-Token Cookie 由浏览器同源自动保存，
 * 后续请求通过 credentials:'include' 带上会话（见 api.ts）。
 *
 * 明确无 JWT / OIDC Provider / PKCE。
 */
import { setBearer } from './api';

const USER_KEY = 'tenant-audit-web.console.user';
const TOKEN_KEY = 'tenant-audit-web.console.marker';

export interface ConsoleUser {
  id: number;
  name: string;
  userType: 'staff' | 'user';
  phone?: string;
  status?: string;
}

export interface LoginResult {
  ok: boolean;
  message: string;
  user?: ConsoleUser;
}

/** 登录（员工用 empId，客户用 phone） */
export async function login(mode: 'staff' | 'user', account: string, password: string): Promise<LoginResult> {
  const path = mode === 'staff' ? '/auth/staffLogin' : '/auth/login';
  const body = mode === 'staff' ? { empId: account, password } : { phone: account, password };
  try {
    const res = await fetch(`/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    });
    const env = await res.json() as { code: number; msg: string; data?: ConsoleUser };
    if (!res.ok || env.code !== 200) {
      return { ok: false, message: env.msg || '登录失败' };
    }
    const user = env.data!;
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    // Sa-Token 会话在 Cookie 中，这里只存一个标记供前端判断登录态
    sessionStorage.setItem(TOKEN_KEY, 'satoken-session');
    setBearer('satoken-session');
    return { ok: true, message: env.msg || '登录成功', user };
  } catch (e) {
    return { ok: false, message: `无法连接认证服务：${e instanceof Error ? e.message : String(e)}` };
  }
}

export function restoreSession(): string | null {
  const marker = sessionStorage.getItem(TOKEN_KEY);
  if (marker) setBearer(marker);
  return marker;
}

export function currentUser(): ConsoleUser | null {
  const raw = sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as ConsoleUser; } catch { return null; }
}

export function saveToken(token: string | null): void {
  if (!token) {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    setBearer(null);
  }
}

/** 401 时清会话：唯一入口，避免调用方硬编码存储键造成漂移。 */
export function clearSession(): void {
  saveToken(null);
}

/** 退出：清本地会话 + 调后端 logout */
export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  } catch { /* 退出不阻断 */ }
  saveToken(null);
  window.location.hash = '';
  window.location.reload();
}
