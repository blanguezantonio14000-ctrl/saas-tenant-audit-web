/**
 * P0-5 安全告警与处置页。
 * 四类关键事件（管理员新增/权限变更/审计配置变更/导出）产生告警，
 * 支持按状态/类型筛选，查看详情并对告警做 ACK/RESOLVE/IGNORE 处置留痕。
 */
import { useState } from 'react';
import { api, type AlertDetail, type SecurityAlert } from '../api';
import {
  Badge, DataTable, ErrorBanner, Loading, Modal, PageHeader, TimeCell, type Column,
} from '../components';
import { useLoad } from '../shared/hooks/useLoad';

interface Props {
  tenantId: number;
  permissions: string[];
}

const statusTone = (s: string): 'ok' | 'warn' | 'danger' | 'neutral' =>
  s === 'RESOLVED' ? 'ok' : s === 'OPEN' ? 'danger' : s === 'ACK' ? 'warn' : 'neutral';

const ALERT_TYPE_TEXT: Record<string, string> = {
  ADMIN_CREATED: '新增管理员',
  PERMISSION_CHANGED: '权限变更',
  AUDIT_CONFIG_CHANGED: '审计配置变更',
  AUDIT_EXPORTED: '审计导出',
};

export function AlertsPage({ tenantId, permissions }: Props) {
  const canHandle = permissions.includes('*') || permissions.includes('audit:read');
  const [status, setStatus] = useState('');
  const [alertType, setAlertType] = useState('');
  const { data, error, loading, reload } = useLoad(
    () => api.listAlerts(tenantId, {
      status: status || undefined,
      alertType: alertType || undefined,
      size: 100,
    }),
    [tenantId, status, alertType],
  );
  const [detail, setDetail] = useState<AlertDetail | null>(null);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const openDetail = async (alertId: string) => {
    setDetailError(null); setNote('');
    try { setDetail(await api.getAlert(tenantId, alertId)); }
    catch (e) { setDetailError(e); }
  };

  const handle = async (action: 'ACK' | 'RESOLVE' | 'IGNORE') => {
    if (!detail) return;
    setBusy(true); setActionError(null);
    try {
      await api.handleAlert(tenantId, detail.alertId, {
        action, note: note || undefined,
        operatorUserId: detail.actorUserId ?? 0,
      });
      setDetail(null);
      await reload();
    } catch (e) { setActionError(e); }
    finally { setBusy(false); }
  };

  const columns: Column<SecurityAlert>[] = [
    {
      key: 'alertType', title: '类型',
      render: (r) => ALERT_TYPE_TEXT[r.alertType] ?? r.alertType,
    },
    {
      key: 'severity', title: '级别',
      render: (r) => <Badge tone={r.severity === 'CRITICAL' ? 'danger' : 'warn'}>{r.severity}</Badge>,
    },
    { key: 'title', title: '标题' },
    {
      key: 'status', title: '状态',
      render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge>,
    },
    { key: 'createdAt', title: '时间', render: (r) => <TimeCell value={r.createdAt} /> },
    {
      key: 'op', title: '操作',
      render: (r) => <button className="btn btn-sm btn-ghost" onClick={() => openDetail(r.alertId)}>查看/处置</button>,
    },
  ];

  return (
    <>
      <PageHeader
        title="安全告警"
        desc="关键安全事件产生告警；处置为追加留痕，并写入审计日志"
      />
      <div className="inline-form">
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">全部状态</option>
          <option value="OPEN">OPEN</option>
          <option value="ACK">ACK</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="IGNORED">IGNORED</option>
        </select>
        <select className="input" value={alertType} onChange={(e) => setAlertType(e.target.value)}>
          <option value="">全部类型</option>
          {Object.entries(ALERT_TYPE_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="muted small">服务端强制注入 tenantId，租户过滤不可绕过</span>
      </div>
      <ErrorBanner error={error ?? actionError} />
      {loading ? <Loading /> : (
        <DataTable columns={columns} rows={data?.items ?? []} empty="该租户暂无安全告警" />
      )}

      {detail && (
        <Modal title={`告警详情 · ${detail.alertId}`} onClose={() => setDetail(null)}>
          <ErrorBanner error={detailError} />
          <div className="kv"><span>类型</span>{ALERT_TYPE_TEXT[detail.alertType] ?? detail.alertType}</div>
          <div className="kv"><span>标题</span>{detail.title}</div>
          <div className="kv"><span>状态</span><Badge tone={statusTone(detail.status)}>{detail.status}</Badge></div>
          {detail.handles.length > 0 && (
            <div className="card" style={{ marginTop: 10 }}>
              <div className="card-label">处置记录</div>
              {detail.handles.map((h) => (
                <div className="kv" key={h.handleId}>
                  <span>{h.action}</span>
                  <span className="muted small">{h.note || '-'} · 用户 {h.operatorUserId}</span>
                </div>
              ))}
            </div>
          )}
          {canHandle && detail.status !== 'RESOLVED' && (
            <>
              <div style={{ marginTop: 12 }}>
                <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="处置说明（可选）" />
              </div>
              <div className="modal-actions">
                <button className="btn btn-sm" disabled={busy} onClick={() => handle('ACK')}>确认</button>
                <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => handle('RESOLVE')}>解决</button>
                <button className="btn btn-sm" disabled={busy} onClick={() => handle('IGNORE')}>忽略</button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
