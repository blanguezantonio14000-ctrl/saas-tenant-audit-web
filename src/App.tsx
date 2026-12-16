/**
 * 应用组合根（App Shell）。
 *
 * 分层后本文件只负责：会话状态、租户上下文加载、把已解析的路由交给对应页面、布局装配。
 * 登录表单 → app/LoginScreen；菜单与权限 → app/routes；hash 订阅 → shared/hooks/useHashRoute；
 * 通用 UI → shared/ui；数据请求 → api。
 */
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, type TenantContextResponse } from './api';
import { clearSession, logout, restoreSession, currentUser } from './auth';
import { ErrorBanner, Loading } from './components';
import {
  breadcrumb, currentHash, findGroup, resolveActive, visibleGroups,
} from './app/routes';
import { useHashRoute } from './shared/hooks/useHashRoute';
import { LoginScreen } from './app/LoginScreen';
import {
  AlertsPage, AuditPage, DepartmentsPage, ExportsPage, MembersPage, OverviewPage,
  PermissionsPage, TenantsPage,
} from './pages';
import {
  AlertEngineeringPage, DataSafetyPage, DeliverySlaPage, OrgGovernancePage,
  PolicyGovernancePage, RetentionPage,
} from './pages/Governance';

const TENANT_KEY = 'tenant-audit-web.tenant_id';

/** 路由 -> 页面组件。集中映射，避免巨型 switch 散落在布局里。 */
function renderPage(
  active: string,
  tenantId: number,
  permissions: string[],
): React.ReactNode {
  switch (active) {
    case 'tenants': return <TenantsPage tenantId={tenantId} permissions={permissions} />;
    case 'members': return <MembersPage tenantId={tenantId} permissions={permissions} />;
    case 'departments': return <DepartmentsPage tenantId={tenantId} permissions={permissions} />;
    case 'permissions': return <PermissionsPage tenantId={tenantId} permissions={permissions} />;
    case 'audit': return <AuditPage tenantId={tenantId} permissions={permissions} />;
    case 'exports': return <ExportsPage tenantId={tenantId} permissions={permissions} />;
    case 'alerts': return <AlertsPage tenantId={tenantId} permissions={permissions} />;
    // ADR-GOV/ORG/RET/ALERT/P1：今天新增的治理能力
    case 'policy-governance': return <PolicyGovernancePage tenantId={tenantId} permissions={permissions} />;
    case 'org-governance': return <OrgGovernancePage tenantId={tenantId} permissions={permissions} />;
    case 'retention': return <RetentionPage tenantId={tenantId} permissions={permissions} />;
    case 'alert-engineering': return <AlertEngineeringPage tenantId={tenantId} permissions={permissions} />;
    case 'data-safety': return <DataSafetyPage tenantId={tenantId} permissions={permissions} />;
    case 'delivery-sla': return <DeliverySlaPage tenantId={tenantId} permissions={permissions} />;
    default: return <OverviewPage tenantId={tenantId} permissions={permissions} />;
  }
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => restoreSession());
  const [ctx, setCtx] = useState<TenantContextResponse | null>(null);
  const [ctxError, setCtxError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const route = useHashRoute(currentHash);
  const [tenantId, setTenantId] = useState<number>(() => Number(sessionStorage.getItem(TENANT_KEY)) || 1);

  const loadContext = useCallback(() => {
    if (!token) return;
    setLoading(true); setCtxError(null);
    api.permissionsMe(tenantId).then(
      (v) => { setCtx(v); setLoading(false); },
      (e) => {
        setCtxError(e); setLoading(false);
        if (e instanceof ApiError && e.status === 401) {
          clearSession();
          setToken(null);
        }
      },
    );
  }, [token, tenantId]);

  useEffect(loadContext, [loadContext]);

  const permissions = ctx?.permissions ?? [];
  const active = resolveActive(route, permissions);
  const groups = visibleGroups(permissions);
  const crumb = breadcrumb(active);
  const activeGroupId = findGroup(active)?.id ?? null;

  // React hooks 必须在任何提前返回之前调用：未登录/已登录的 hook 数量必须一致，
  // 否则登录态切换会触发 "Rendered more hooks than during the previous render" (#310)。
  // 一级分组展开状态：当前路由所在组自动展开；用户可手动折叠/展开。
  const [openGroups, setOpenGroups] = useState<string[]>(() => activeGroupId ? [activeGroupId] : []);
  useEffect(() => {
    if (activeGroupId) setOpenGroups((prev) => prev.includes(activeGroupId) ? prev : [...prev, activeGroupId]);
  }, [activeGroupId]);
  const toggleGroup = (id: string) => setOpenGroups((prev) =>
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const changeTenant = (v: number) => {
    if (!Number.isFinite(v) || v <= 0) return;
    sessionStorage.setItem(TENANT_KEY, String(v));
    setTenantId(v);
  };

  if (!token) return <LoginScreen onLogin={setToken} />;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">A</span><span>垣衡控制台</span></div>
        <div className="sidebar-label">租户与审计</div>
        <nav aria-label="主导航">
          {groups.map((g) => {
            const open = openGroups.includes(g.id);
            return (
              <div className="nav-group" key={g.id}>
                <button type="button" className="nav-group-head"
                  aria-expanded={open} onClick={() => toggleGroup(g.id)}>
                  <span className="nav-icon" aria-hidden="true">{g.icon}</span>
                  <span className="nav-group-name">{g.name}</span>
                  <span className={'nav-caret' + (open ? ' open' : '')} aria-hidden="true">›</span>
                </button>
                {open && (
                  <div className="nav-children">
                    {g.children.map((m) => (
                      <a key={m.id} className={active === m.id ? 'nav-item active' : 'nav-item'}
                        href={`#${m.id}`} aria-current={active === m.id ? 'page' : undefined}>
                        <span className="nav-icon" aria-hidden="true">{m.icon}</span>{m.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">API 契约 v1.1<br />UTC 时间口径<br />服务端 RBAC 判定</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <span className="topbar-title">企业管理控制台</span>
            {crumb && <span className="breadcrumb" aria-label="当前位置">
              <span className="divider" />{crumb.group}<span className="crumb-sep">/</span>{crumb.leaf}
            </span>}
            <span className="divider" />
            <label className="tenant-picker">租户
              <input className="input input-sm" type="number" min={1} value={tenantId}
                onChange={(e) => changeTenant(Number(e.target.value))} />
            </label>
          </div>
          <div className="topbar-right">
            {ctx && <span className="muted small">{currentUser()?.name ? `${currentUser()!.name} · ` : ''}用户 {ctx.userId} · {ctx.dataScope}</span>}
            <button className="btn btn-sm btn-ghost" onClick={loadContext}>刷新</button>
            <button className="btn btn-sm btn-ghost" onClick={() => void logout()}>退出</button>
          </div>
        </header>
        <main className="content">
          <ErrorBanner error={ctxError} />
          {loading ? <Loading text="加载授权上下文…" /> : renderPage(active, tenantId, permissions)}
        </main>
      </div>
    </div>
  );
}
