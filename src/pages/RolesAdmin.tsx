/**
 * P0-6 角色与权限管理页。
 * 从只读展示升级为可管理：角色 CRUD、权限勾选、成员绑定、权限矩阵 CSV 导出。
 * 服务端判定权限，前端只做入口控制与交互；所有变更走 Rust tenant-service。
 */
import { useState } from 'react';
import {
  api, type PermissionItem, type Role,
} from '../api';
import {
  Badge, DataTable, ErrorBanner, Loading, Modal, PageHeader, type Column,
} from '../components';
import { useLoad } from '../shared/hooks/useLoad';

interface Props {
  tenantId: number;
  permissions: string[];
}

const ROLE_COLUMNS: Column<Role>[] = [
  { key: 'roleCode', title: '角色编码' },
  { key: 'roleName', title: '角色名称' },
  {
    key: 'isSystem', title: '类型',
    render: (r) => <Badge tone={r.isSystem ? 'neutral' : 'ok'}>{r.isSystem ? '系统内置' : '自定义'}</Badge>,
  },
  {
    key: 'status', title: '状态',
    render: (r) => <Badge tone={r.status === 'ACTIVE' ? 'ok' : 'warn'}>{r.status}</Badge>,
  },
  { key: 'permCount', title: '权限数', render: (r) => String(r.permissions.length) },
];

export function RolesAdminPage({ tenantId, permissions }: Props) {
  const canManage = permissions.includes('*') || permissions.includes('tenant:role:manage');
  const { data, error, loading, reload } = useLoad(() => api.listRoles(tenantId), [tenantId]);
  const permLoad = useLoad(() => api.listPermissions(tenantId), [tenantId]);
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [editRole, setEditRole] = useState<Role | null>(null);
  const [bindUser, setBindUser] = useState('');
  const [bindRoleCode, setBindRoleCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState('');

  const allPerms: PermissionItem[] = permLoad.data ?? [];
  const roles: Role[] = data ?? [];

  const togglePerm = (p: string) =>
    setSelectedPerms((prev) => prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]);

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true); setActionError(null); setNotice('');
    try { await fn(); await reload(); setNotice(msg); }
    catch (e) { setActionError(e); }
    finally { setBusy(false); }
  };

  const openEdit = (role: Role) => {
    setEditRole(role);
    setSelectedPerms(role.permissions);
  };

  const savePermissions = () =>
    run(async () => {
      if (!editRole) return;
      await api.bindRolePermissions(tenantId, editRole.roleId, selectedPerms);
      setEditRole(null);
    }, '角色权限已更新，鉴权缓存将随 revision 失效');

  const exportMatrix = async () => {
    setActionError(null); setNotice('');
    try {
      const m = await api.exportPermissionMatrix(tenantId);
      const blob = new Blob([m.content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = m.filename; a.click();
      URL.revokeObjectURL(url);
      setNotice(`已导出 ${m.filename}`);
    } catch (e) { setActionError(e); }
  };

  const columns: Column<Role>[] = [
    ...ROLE_COLUMNS,
    {
      key: 'op', title: '操作',
      render: (r) => !canManage ? null : (
        <span>
          <button className="btn btn-sm btn-ghost" onClick={() => openEdit(r)}>配置权限</button>
          {!r.isSystem && (
            <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() =>
              run(() => api.deleteRole(tenantId, r.roleId), '角色已删除')
            }>删除</button>
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="角色与权限"
        desc="角色、权限与成员绑定由 Rust Tenant Service 唯一写入；权限变更经 revision 即时失效"
        actions={<button className="btn btn-sm" disabled={busy} onClick={exportMatrix}>导出权限矩阵</button>}
      />
      <ErrorBanner error={error ?? permLoad.error ?? actionError} />
      {notice && <div className="note">{notice}</div>}
      {loading ? <Loading /> : <DataTable columns={columns} rows={roles} empty="该租户暂无角色" />}

      {canManage && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-label">新建自定义角色</div>
          <div className="inline-form">
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="角色编码，如 manager" />
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="角色名称，如 部门管理员" />
            <button className="btn btn-primary" disabled={busy || !code || !name} onClick={() =>
              run(async () => {
                await api.createRole(tenantId, { roleCode: code, roleName: name, permissionCodes: selectedPerms });
                setCode(''); setName(''); setSelectedPerms([]);
              }, '角色已创建')
            }>创建角色</button>
          </div>
          <div className="card-label">选择初始权限（{selectedPerms.length} 项）</div>
          <div className="chips">
            {allPerms.map((p) => (
              <button
                key={p.permissionCode}
                className={`chip ${selectedPerms.includes(p.permissionCode) ? '' : 'muted'}`}
                onClick={() => togglePerm(p.permissionCode)}
                aria-pressed={selectedPerms.includes(p.permissionCode)}
              >{p.permissionCode}</button>
            ))}
          </div>
        </div>
      )}

      {canManage && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-label">为成员绑定角色</div>
          <div className="inline-form">
            <input className="input" value={bindUser} onChange={(e) => setBindUser(e.target.value)} placeholder="用户 ID" />
            <select className="input" value={bindRoleCode} onChange={(e) => setBindRoleCode(e.target.value)}>
              <option value="">选择角色</option>
              {roles.map((r) => <option key={r.roleId} value={r.roleCode}>{r.roleCode} / {r.roleName}</option>)}
            </select>
            <button className="btn btn-primary" disabled={busy || !/^\d+$/.test(bindUser) || !bindRoleCode} onClick={() =>
              run(async () => {
                await api.bindMemberRole(tenantId, Number(bindUser), bindRoleCode);
                setBindUser(''); setBindRoleCode('');
              }, '成员角色已绑定')
            }>绑定</button>
          </div>
        </div>
      )}

      {editRole && (
        <Modal title={`配置权限 · ${editRole.roleCode}`} onClose={() => setEditRole(null)}>
          <ErrorBanner error={permLoad.error} />
          {permLoad.loading ? <Loading /> : (
            <div className="chips">
              {allPerms.map((p) => (
                <button
                  key={p.permissionCode}
                  className={`chip ${selectedPerms.includes(p.permissionCode) ? '' : 'muted'}`}
                  onClick={() => togglePerm(p.permissionCode)}
                  aria-pressed={selectedPerms.includes(p.permissionCode)}
                  title={p.permissionName}
                >{p.permissionCode}</button>
              ))}
            </div>
          )}
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={() => setEditRole(null)}>取消</button>
            <button className="btn btn-primary" disabled={busy} onClick={savePermissions}>保存权限</button>
          </div>
        </Modal>
      )}
    </>
  );
}
