import { useState } from 'react';
import { api, type AuditEvent, type Department, type Member, type Tenant } from './api';
import { Badge, DataTable, ErrorBanner, Field, Loading, Modal, PageHeader, TimeCell, type Column } from './components';
import { useLoad } from './shared/hooks/useLoad';
import { RolesAdminPage } from './pages/RolesAdmin';
import { AlertsPage as AlertsAdminPage } from './pages/AlertsAdmin';

interface PageProps {
  tenantId: number;
  permissions: string[];
}

function statusBadge(status: string) {
  const tone = status === 'ACTIVE' || status === 'OPENING' || status === 'SUCCESS' ? 'ok'
    : status === 'SUSPENDED' || status === 'PENDING' ? 'warn'
    : status === 'FAILURE' || status === 'DENIED' || status === 'DEAD_LETTER' ? 'danger' : 'neutral';
  return <Badge tone={tone}>{status}</Badge>;
}

// ---------------------------------------------------------------- 概览

export function OverviewPage({ tenantId, permissions }: PageProps) {
  const { data, error, loading } = useLoad(
    () => api.permissionsMe(tenantId),
    [tenantId],
  );
  return (
    <>
      <PageHeader title="概览" desc="当前登录身份的租户上下文与授权范围" />
      <ErrorBanner error={error} />
      {loading ? <Loading /> : data && (
        <div className="grid">
          <div className="card"><div className="card-label">租户 ID</div><div className="card-value">{data.tenantId}</div></div>
          <div className="card"><div className="card-label">用户 ID</div><div className="card-value">{data.userId}</div></div>
          <div className="card"><div className="card-label">数据范围</div><div className="card-value">{data.dataScope}</div></div>
          <div className="card"><div className="card-label">角色</div><div className="card-value">{data.roles.join(', ') || '-'}</div></div>
        </div>
      )}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-label">已授予权限（{permissions.length}）</div>
        <div className="chips">{permissions.map((p) => <code key={p} className="chip">{p}</code>)}</div>
      </div>
      <div className="note">
        前端只经网关访问 <code>/api/v1</code>，<code>X-Internal-Token</code> 由网关注入；
        浏览器仅持有 Sa-Token 会话 Cookie。后端时间统一 UTC，界面按本地时区展示。
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 租户

export function TenantsPage({ tenantId, permissions }: PageProps) {
  const canWrite = permissions.includes('*') || permissions.includes('tenant:update');
  const { data, error, loading, reload } = useLoad(() => api.listTenants(), []);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  const submit = async () => {
    setBusy(true); setActionError(null);
    try { await api.createTenant({ tenantCode: code, tenantName: name }); setOpen(false); setCode(''); setName(''); reload(); }
    catch (e) { setActionError(e); }
    finally { setBusy(false); }
  };

  const columns: Column<Tenant>[] = [
    { key: 'id', title: 'ID', width: '80px' },
    { key: 'tenantCode', title: '租户编码' },
    { key: 'tenantName', title: '租户名称' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
    { key: 'createdAt', title: '创建时间', render: (r) => <TimeCell value={r.createdAt} /> },
    { key: 'op', title: '操作', render: (r) => canWrite && r.status === 'ACTIVE' ? (
      <button className="btn btn-sm btn-ghost" onClick={async () => {
        setActionError(null);
        try { await api.suspendTenant(r.id); reload(); } catch (e) { setActionError(e); }
      }}>暂停</button>
    ) : <span className="muted">-</span> },
  ];

  return (
    <>
      <PageHeader title="租户管理" desc="租户核心数据由 Rust Tenant Service 唯一写入"
        actions={canWrite && <button className="btn btn-primary" onClick={() => setOpen(true)}>新建租户</button>} />
      <ErrorBanner error={error || actionError} />
      {loading ? <Loading /> : <DataTable columns={columns} rows={data?.items ?? []} />}
      {open && <Modal title="新建租户" onClose={() => setOpen(false)}>
        <Field label="租户编码" hint="全局唯一，仅字母数字与连字符"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="acme" /></Field>
        <Field label="租户名称"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="示例企业有限公司" /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={busy || !code || !name} onClick={submit}>{busy ? '提交中…' : '创建'}</button>
        </div>
      </Modal>}
      <div className="note">当前上下文租户 ID：{tenantId}。暂停操作会触发 Rust 侧全局鉴权 revision 递增，Java 缓存随即失效。</div>
    </>
  );
}

// ---------------------------------------------------------------- 成员

export function MembersPage({ tenantId, permissions }: PageProps) {
  const canWrite = permissions.includes('*') || permissions.includes('tenant:member:manage');
  const { data, error, loading, reload } = useLoad(() => api.listMembers(tenantId), [tenantId]);
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  const columns: Column<Member>[] = [
    { key: 'userId', title: '用户 ID' },
    { key: 'tenantId', title: '租户 ID' },
    { key: 'memberStatus', title: '状态', render: (r) => statusBadge(r.memberStatus) },
    { key: 'joinedAt', title: '加入时间', render: (r) => <TimeCell value={r.joinedAt} /> },
  ];

  return (
    <>
      <PageHeader title="成员管理" desc={`租户 ${tenantId} 的成员列表`} />
      <ErrorBanner error={error || actionError} />
      {canWrite && <div className="inline-form">
        <input className="input" value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="用户 ID" />
        <button className="btn btn-primary" disabled={busy || !/^\d+$/.test(userId)} onClick={async () => {
          setBusy(true); setActionError(null);
          try { await api.addMember(tenantId, Number(userId)); setUserId(''); reload(); }
          catch (e) { setActionError(e); } finally { setBusy(false); }
        }}>添加成员</button>
      </div>}
      {loading ? <Loading /> : <DataTable columns={columns} rows={data?.items ?? []} />}
    </>
  );
}

// ---------------------------------------------------------------- 部门

export function DepartmentsPage({ tenantId, permissions }: PageProps) {
  const canWrite = permissions.includes('*') || permissions.includes('tenant:role:manage');
  const { data, error, loading, reload } = useLoad(() => api.listDepartments(tenantId), [tenantId]);
  const [open, setOpen] = useState(false);
  const [dcode, setDcode] = useState('');
  const [dname, setDname] = useState('');
  const [actionError, setActionError] = useState<unknown>(null);

  const columns: Column<Department>[] = [
    { key: 'id', title: 'ID', width: '80px' },
    { key: 'departmentCode', title: '部门编码' },
    { key: 'departmentName', title: '部门名称' },
    { key: 'parentId', title: '上级 ID', render: (r) => r.parentId ?? <span className="muted">根部门</span> },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
  ];

  return (
    <>
      <PageHeader title="部门管理" desc="部门编码在租户内唯一，父部门必须属于同一租户"
        actions={canWrite && <button className="btn btn-primary" onClick={() => setOpen(true)}>新建部门</button>} />
      <ErrorBanner error={error || actionError} />
      {loading ? <Loading /> : <DataTable columns={columns} rows={data?.items ?? []} />}
      {open && <Modal title="新建部门" onClose={() => setOpen(false)}>
        <Field label="部门编码"><input className="input" value={dcode} onChange={(e) => setDcode(e.target.value)} placeholder="engineering" /></Field>
        <Field label="部门名称"><input className="input" value={dname} onChange={(e) => setDname(e.target.value)} placeholder="研发中心" /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!dcode || !dname} onClick={async () => {
            setActionError(null);
            try { await api.createDepartment(tenantId, { departmentCode: dcode, departmentName: dname }); setOpen(false); setDcode(''); setDname(''); reload(); }
            catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}
    </>
  );
}

// ---------------------------------------------------------------- 权限

/** 当前登录身份的授权上下文 + 服务端权限校验器（只读，保留原有能力）。 */
function MyPermissionPanel({ tenantId, permissions }: PageProps) {
  const [check, setCheck] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { data, error: loadError, loading } = useLoad(() => api.permissionsMe(tenantId), [tenantId]);

  return (
    <>
      <ErrorBanner error={loadError || error} />
      {loading ? <Loading /> : data && <div className="grid">
        <div className="card"><div className="card-label">角色</div><div className="card-value">{data.roles.join(', ') || '-'}</div></div>
        <div className="card"><div className="card-label">数据范围</div><div className="card-value">{data.dataScope}</div></div>
      </div>}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-label">权限清单</div>
        <div className="chips">{permissions.map((p) => <code key={p} className="chip">{p}</code>)}</div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-label">权限校验（调用服务端 /authorization/check）</div>
        <div className="inline-form">
          <input className="input" value={check} onChange={(e) => setCheck(e.target.value)} placeholder="例如 document:read" />
          <button className="btn btn-primary" disabled={!check} onClick={async () => {
            setError(null); setResult(null);
            try { const r = await api.checkPermission(tenantId, check); setResult(r.allowed); }
            catch (e) { setError(e); }
          }}>校验</button>
        </div>
        {result !== null && <div className={result ? 'verdict ok' : 'verdict no'}>{result ? '允许' : '拒绝'}</div>}
      </div>
    </>
  );
}

export function PermissionsPage(props: PageProps) {
  const [tab, setTab] = useState<'manage' | 'mine'>('manage');
  return (
    <>
      <div className="tabs">
        <button className={tab === 'manage' ? 'tab active' : 'tab'} onClick={() => setTab('manage')}>角色管理</button>
        <button className={tab === 'mine' ? 'tab active' : 'tab'} onClick={() => setTab('mine')}>我的权限</button>
      </div>
      {tab === 'manage'
        ? <RolesAdminPage tenantId={props.tenantId} permissions={props.permissions} />
        : <MyPermissionPanel {...props} />}
    </>
  );
}

/** P0-5：安全告警页（由 App 分派到 #alerts）。 */
export function AlertsPage(props: PageProps) {
  return <AlertsAdminPage tenantId={props.tenantId} permissions={props.permissions} />;
}

// ---------------------------------------------------------------- 审计日志

const AUDIT_COLUMNS: Column<AuditEvent>[] = [
  { key: 'eventId', title: '事件 ID' },
  { key: 'eventType', title: '事件类型' },
  { key: 'action', title: '动作' },
  { key: 'result', title: '结果', render: (r) => statusBadge(r.result) },
  { key: 'resourceType', title: '资源类型', render: (r) => r.resourceType ?? <span className="muted">-</span> },
  { key: 'resourceId', title: '资源 ID', render: (r) => r.resourceId ?? <span className="muted">-</span> },
  { key: 'occurredAt', title: '发生时间', render: (r) => <TimeCell value={r.occurredAt} /> },
  { key: 'requestId', title: 'requestId', render: (r) => <code className="mono">{r.requestId ?? '-'}</code> },
];

function AuditTable({ tenantId, kind }: { tenantId: number; kind: 'audit' | 'operation' | 'security' }) {
  const [result, setResult] = useState('');
  const [size, setSize] = useState(20);
  const [query, setQuery] = useState<Record<string, string | number | undefined>>({});
  const loader = kind === 'audit' ? api.queryAudit : kind === 'operation' ? api.operationLogs : api.securityLogs;
  const { data, error, loading } = useLoad(
    () => loader(tenantId, { ...query, size }),
    [tenantId, kind, JSON.stringify(query), size],
  );

  return (
    <>
      <div className="inline-form">
        <select className="input" value={result} onChange={(e) => { setResult(e.target.value); setQuery((q) => ({ ...q, result: e.target.value || undefined })); }}>
          <option value="">全部结果</option><option value="SUCCESS">SUCCESS</option>
          <option value="FAILURE">FAILURE</option><option value="DENIED">DENIED</option>
        </select>
        <select className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>
          <option value={20}>20 条</option><option value={50}>50 条</option><option value={100}>100 条</option><option value={200}>200 条（上限）</option>
        </select>
        <span className="muted">服务端强制注入 tenantId，拒绝任意 DSL</span>
      </div>
      <ErrorBanner error={error} />
      {loading ? <Loading /> : <DataTable columns={AUDIT_COLUMNS} rows={data?.items ?? []} empty="该租户暂无匹配的日志" />}
      {data && <div className="muted small">返回 {data.size} 条 / 上限 {data.limit}</div>}
    </>
  );
}

export function AuditPage({ tenantId }: PageProps) {
  const [tab, setTab] = useState<'audit' | 'operation' | 'security'>('audit');
  return (
    <>
      <PageHeader title="审计日志" desc="MySQL 为权威记录，ES 为可重建检索副本；平台级查询需独立授权" />
      <div className="tabs">
        <button className={tab === 'audit' ? 'tab active' : 'tab'} onClick={() => setTab('audit')}>审计事件</button>
        <button className={tab === 'operation' ? 'tab active' : 'tab'} onClick={() => setTab('operation')}>操作日志</button>
        <button className={tab === 'security' ? 'tab active' : 'tab'} onClick={() => setTab('security')}>安全日志</button>
      </div>
      <AuditTable tenantId={tenantId} kind={tab} />
    </>
  );
}

// ---------------------------------------------------------------- 导出

export function ExportsPage({ tenantId }: PageProps) {
  const [exportId, setExportId] = useState('');
  const [status, setStatus] = useState<{ exportId: string; status: string; objectKey: string | null; sha256: string | null } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <PageHeader title="审计导出" desc="导出动作本身会产生审计事件；文件归档 Worker 待后续落地" />
      <ErrorBanner error={error} />
      <div className="inline-form">
        <button className="btn btn-primary" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try { const r = await api.createExport(tenantId); setExportId(r.exportId); setStatus({ ...r, objectKey: null, sha256: null }); }
          catch (e) { setError(e); } finally { setBusy(false); }
        }}>创建导出任务</button>
        <input className="input" value={exportId} onChange={(e) => setExportId(e.target.value)} placeholder="导出任务 ID" />
        <button className="btn btn-ghost" disabled={!exportId} onClick={async () => {
          setError(null);
          try { setStatus(await api.getExport(tenantId, exportId)); } catch (e) { setError(e); }
        }}>查询状态</button>
      </div>
      {status && <div className="card" style={{ marginTop: 16 }}>
        <div className="kv"><span>exportId</span><code>{status.exportId}</code></div>
        <div className="kv"><span>状态</span>{statusBadge(status.status)}</div>
        <div className="kv"><span>objectKey</span><code>{status.objectKey ?? '-'}</code></div>
        <div className="kv"><span>SHA-256</span><code>{status.sha256 ?? '-'}</code></div>
      </div>}
    </>
  );
}
