/**
 * 治理与合规页面（ADR-GOV / ORG / RET / ALERT / P1）。
 *
 * 与既有页面保持同一套约定：useLoad 加载状态机 + components.tsx 通用 UI +
 * PageProps（tenantId / permissions）。所有请求走 api.ts 的 /api/v1 客户端，
 * 浏览器不持有内部服务令牌（由网关注入）。
 */
import { useState } from 'react';
import {
  api,
  type ArchiveManifestVo, type ComplianceReport, type DeliveryOutboxVo,
  type DeliveryDestinationVo, type GovernanceFinding, type OrgNodeVo,
  type PermissionBoundaryVo, type RedactionRuleVo, type AlertRuleVo,
  type AlertChannelVo, type SiemExportVo, type SlaReportVo, type UnreachableFinding,
  type RetentionPolicyVo, type AlertRuleVo as RuleVo,
} from '../api';
import { Badge, DataTable, ErrorBanner, Field, Loading, Modal, PageHeader, type Column } from '../components';
import { useLoad } from '../shared/hooks/useLoad';

interface PageProps { tenantId: number; permissions: string[] }

function severityTone(s: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (s === 'CRITICAL' || s === 'HIGH') return 'danger';
  if (s === 'MEDIUM') return 'warn';
  return 'neutral';
}

function statusBadge(status: string) {
  const tone = status === 'ACTIVE' || status === 'PUBLISHED' || status === 'OK' ? 'ok'
    : status === 'PENDING' || status === 'OPEN' ? 'warn'
      : status === 'INACTIVE' || status === 'DEAD_LETTER' || status === 'DISABLED' ? 'danger' : 'neutral';
  return <Badge tone={tone}>{status}</Badge>;
}

/** 把后端可能返回的 PascalCase / camelCase 字段统一成展示用字符串。 */
function text(v: unknown): string {
  if (v === null || v === undefined) return '-';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  try { return JSON.stringify(v); } catch { return String(v); }
}

// ============================================================ 权限治理

export function PolicyGovernancePage({ tenantId }: PageProps) {
  const analysis = useLoad(() => api.governanceAnalyze(tenantId), [tenantId]);
  const boundaries = useLoad(() => api.listBoundaries(tenantId), [tenantId]);
  const reach = useLoad(() => api.reachability(tenantId), [tenantId]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ boundaryId: '', principals: 'role:MEMBER', maximumActions: 'document:*', maximumResources: 'document:*' });
  const [actionError, setActionError] = useState<unknown>(null);

  const findingCols: Column<GovernanceFinding>[] = [
    { key: 'severity', title: '严重度', width: '90px', render: (r) => <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> },
    { key: 'kind', title: '类型' },
    { key: 'policyId', title: '策略 ID' },
    { key: 'message', title: '说明' },
    { key: 'recommendation', title: '修复建议' },
  ];
  const boundaryCols: Column<PermissionBoundaryVo>[] = [
    { key: 'boundaryId', title: '边界 ID' },
    { key: 'principals', title: '适用主体', render: (r) => r.principals.join(', ') || '-' },
    { key: 'maximumActions', title: '动作上限', render: (r) => r.maximumActions.join(', ') || '-' },
    { key: 'maximumResources', title: '资源上限', render: (r) => r.maximumResources.join(', ') || '-' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
    { key: 'op', title: '操作', render: (r) => r.status === 'ACTIVE'
      ? <button className="btn btn-sm btn-ghost" onClick={async () => {
        setActionError(null);
        try { await api.deactivateBoundary(tenantId, r.boundaryId); boundaries.reload(); }
        catch (e) { setActionError(e); }
      }}>停用</button> : <span className="muted">已停用</span> },
  ];
  const reachCols: Column<UnreachableFinding>[] = [
    { key: 'policyId', title: '策略 ID' },
    { key: 'kind', title: '不可达类型' },
    { key: 'reason', title: '原因' },
  ];

  const summary = analysis.data?.summary;
  return (
    <>
      <PageHeader title="权限治理" desc="过度授权分析、权限边界与不可达策略判定"
        actions={<button className="btn btn-primary" onClick={() => setOpen(true)}>新建边界</button>} />
      <ErrorBanner error={analysis.error || boundaries.error || reach.error || actionError} />
      <div className="grid">
        <div className="card"><div className="card-label">策略总数</div><div className="card-value">{summary?.totalPolicies ?? '-'}</div></div>
        <div className="card"><div className="card-label">发现项</div><div className="card-value">{summary?.findingCount ?? '-'}</div></div>
        <div className="card"><div className="card-label">过度授权评分</div><div className="card-value">{summary?.overPrivilegedScore ?? '-'}</div></div>
        <div className="card"><div className="card-label">不可达策略</div><div className="card-value">{reach.data?.unreachableCount ?? '-'}</div></div>
      </div>
      <h3>过度授权发现</h3>
      {analysis.loading ? <Loading /> : <DataTable columns={findingCols} rows={analysis.data?.findings ?? []} empty="未发现过度授权" />}
      <h3>权限边界（上限）</h3>
      {boundaries.loading ? <Loading /> : <DataTable columns={boundaryCols} rows={boundaries.data?.items ?? []} empty="无权限边界" />}
      <h3>不可达策略</h3>
      {reach.loading ? <Loading /> : <DataTable columns={reachCols} rows={reach.data?.findings ?? []} empty="无不可达策略" />}

      {open && <Modal title="新建权限边界" onClose={() => setOpen(false)}>
        <Field label="边界 ID" hint="租户内唯一；创建后不可修改"><input className="input" value={form.boundaryId} onChange={(e) => setForm({ ...form, boundaryId: e.target.value })} /></Field>
        <Field label="适用主体" hint="逗号分隔"><input className="input" value={form.principals} onChange={(e) => setForm({ ...form, principals: e.target.value })} /></Field>
        <Field label="动作上限"><input className="input" value={form.maximumActions} onChange={(e) => setForm({ ...form, maximumActions: e.target.value })} /></Field>
        <Field label="资源上限"><input className="input" value={form.maximumResources} onChange={(e) => setForm({ ...form, maximumResources: e.target.value })} /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!form.boundaryId} onClick={async () => {
            setActionError(null);
            const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
            try {
              await api.saveBoundary(tenantId, {
                boundaryId: form.boundaryId, principals: split(form.principals),
                maximumActions: split(form.maximumActions), maximumResources: split(form.maximumResources),
              });
              setOpen(false); boundaries.reload();
            } catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}
    </>
  );
}

// ============================================================ 组织层级

export function OrgGovernancePage({ tenantId }: PageProps) {
  const nodes = useLoad(() => api.listOrgNodes(tenantId), [tenantId]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ orgId: '', parentOrgId: '', nodeType: 'OU', name: '' });
  const [deleg, setDeleg] = useState({ userId: '', action: 'member:invite', targetOrgId: '' });
  const [delegResult, setDelegResult] = useState<boolean | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  const cols: Column<OrgNodeVo>[] = [
    { key: 'orgId', title: '节点 ID' },
    { key: 'nodeType', title: '类型', render: (r) => <Badge tone={r.nodeType === 'ROOT' ? 'ok' : r.nodeType === 'ACCOUNT' ? 'warn' : 'neutral'}>{r.nodeType}</Badge> },
    { key: 'name', title: '名称' },
    { key: 'path', title: '物化路径' },
    { key: 'depth', title: '深度' },
  ];

  return (
    <>
      <PageHeader title="组织层级" desc="OU 树、账号工厂与委派管理员（scope 子树授权）"
        actions={<button className="btn btn-primary" onClick={() => setOpen(true)}>新建节点</button>} />
      <ErrorBanner error={nodes.error || actionError} />
      <h3>组织单元树</h3>
      {nodes.loading ? <Loading /> : <DataTable columns={cols} rows={nodes.data?.items ?? []} empty="尚无组织节点" />}

      <div className="grid" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-label">委派管理员判定</div>
          <div className="card-body">
            <Field label="用户 ID"><input className="input" type="number" value={deleg.userId} onChange={(e) => setDeleg({ ...deleg, userId: e.target.value })} /></Field>
            <Field label="操作"><input className="input" value={deleg.action} onChange={(e) => setDeleg({ ...deleg, action: e.target.value })} /></Field>
            <Field label="目标组织 ID"><input className="input" type="number" value={deleg.targetOrgId} onChange={(e) => setDeleg({ ...deleg, targetOrgId: e.target.value })} /></Field>
            <button className="btn btn-primary" disabled={!deleg.userId || !deleg.targetOrgId} onClick={async () => {
              setActionError(null);
              try {
                const r = await api.checkDelegation({
                  organizationId: tenantId, userId: Number(deleg.userId),
                  action: deleg.action, targetOrgId: Number(deleg.targetOrgId),
                });
                setDelegResult(r.granted);
              } catch (e) { setActionError(e); }
            }}>判定</button>
            {delegResult !== null && <div style={{ marginTop: 12 }}>
              <Badge tone={delegResult ? 'ok' : 'danger'}>{delegResult ? '已授权' : '未授权'}</Badge>
            </div>}
          </div>
        </div>
        <div className="card">
          <div className="card-label">边界说明</div>
          <div className="card-body muted">
            组织层是新增覆盖层：orgId 为空的账号仍按原 flat 模型工作。
            委派仅在 scope 子树内生效，且仍受权限边界与显式 Deny 约束。
            云资源供给 / SCP 继承由平台层承接。
          </div>
        </div>
      </div>

      {open && <Modal title="新建组织节点" onClose={() => setOpen(false)}>
        <Field label="节点 ID"><input className="input" type="number" value={form.orgId} onChange={(e) => setForm({ ...form, orgId: e.target.value })} /></Field>
        <Field label="父节点 ID" hint="留空为根节点"><input className="input" type="number" value={form.parentOrgId} onChange={(e) => setForm({ ...form, parentOrgId: e.target.value })} /></Field>
        <Field label="类型"><select className="input" value={form.nodeType} onChange={(e) => setForm({ ...form, nodeType: e.target.value })}><option>ROOT</option><option>OU</option><option>ACCOUNT</option></select></Field>
        <Field label="名称"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!form.orgId || !form.name} onClick={async () => {
            setActionError(null);
            try {
              await api.createOrgNode(tenantId, {
                orgId: Number(form.orgId),
                parentOrgId: form.parentOrgId ? Number(form.parentOrgId) : undefined,
                nodeType: form.nodeType, name: form.name,
              });
              setOpen(false); nodes.reload();
            } catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}
    </>
  );
}

// ============================================================ 留存归档

export function RetentionPage({ tenantId }: PageProps) {
  const policies = useLoad(() => api.listRetentionPolicies(), []);
  const compliance = useLoad(() => api.retentionCompliance(tenantId), [tenantId]);
  const tiers = useLoad(() => api.tierSummary(tenantId), [tenantId]);
  const manifests = useLoad(() => api.listManifests(tenantId), [tenantId]);
  const [open, setOpen] = useState(false);
  const [policy, setPolicy] = useState({ policyId: '', onlineDays: '90', analyzeDays: '730', archiveDays: '4380' });
  const [batch, setBatch] = useState('');
  const [actionError, setActionError] = useState<unknown>(null);

  const cols: Column<ArchiveManifestVo>[] = [
    { key: 'batchId', title: '批次 ID' },
    { key: 'eventCount', title: '事件数' },
    { key: 'tier', title: '层级', render: (r) => <Badge tone={r.tier === 'COLD' ? 'warn' : 'neutral'}>{r.tier}</Badge> },
    { key: 'objectKey', title: '对象键' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
    { key: 'op', title: '操作', render: (r) => r.status === 'PENDING'
      ? <button className="btn btn-sm btn-ghost" onClick={async () => {
        setActionError(null);
        try { await api.publishManifest(tenantId, r.batchId); manifests.reload(); }
        catch (e) { setActionError(e); }
      }}>标记已投递</button> : <span className="muted">已投递</span> },
  ];

  return (
    <>
      <PageHeader title="留存归档" desc="冷热分层（在线 90 天 / 分析 2 年 / 长期 12 年）与归档清单"
        actions={<button className="btn btn-primary" onClick={() => setOpen(true)}>配置策略</button>} />
      <ErrorBanner error={policies.error || compliance.error || tiers.error || manifests.error || actionError} />
      <div className="grid">
        <div className="card"><div className="card-label">在线（HOT）</div><div className="card-value">{tiers.data?.hot ?? '-'}</div></div>
        <div className="card"><div className="card-label">温层（WARM）</div><div className="card-value">{tiers.data?.warm ?? '-'}</div></div>
        <div className="card"><div className="card-label">冷层（COLD）</div><div className="card-value">{tiers.data?.cold ?? '-'}</div></div>
        <div className="card"><div className="card-label">合规</div><div className="card-value">
          {compliance.data ? <Badge tone={compliance.data.compliant ? 'ok' : 'danger'}>{compliance.data.compliant ? '达标' : '不达标'}</Badge> : '-'}
        </div></div>
      </div>
      {compliance.data && !compliance.data.compliant && <div className="note">合规说明：{compliance.data.reason}（等保下限 {compliance.data.complianceMinDays} 天）</div>}

      <h3>归档清单</h3>
      <div className="toolbar">
        <input className="input" value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="批次 ID，如 archive-20261216" />
        <button className="btn btn-primary" disabled={!batch} onClick={async () => {
          setActionError(null);
          try { await api.generateManifest({ tenantId, batchId: batch }); setBatch(''); manifests.reload(); }
          catch (e) { setActionError(e); }
        }}>生成清单</button>
      </div>
      {manifests.loading ? <Loading /> : <DataTable columns={cols} rows={manifests.data?.items ?? []} empty="无归档清单" />}

      <h3>留存策略</h3>
      {policies.loading ? <Loading /> : <DataTable columns={[
        { key: 'policyId', title: '策略 ID' },
        { key: 'policy', title: '租户', render: (r: { policy: RetentionPolicyVo }) => r.policy.tenantId },
        { key: 'online', title: '在线天数', render: (r: { policy: RetentionPolicyVo }) => r.policy.onlineDays },
        { key: 'analyze', title: '分析天数', render: (r: { policy: RetentionPolicyVo }) => r.policy.analyzeDays },
        { key: 'archive', title: '归档天数', render: (r: { policy: RetentionPolicyVo }) => r.policy.archiveDays },
        { key: 'compliance', title: '合规', render: (r: { compliance: ComplianceReport }) => <Badge tone={r.compliance.compliant ? 'ok' : 'danger'}>{r.compliance.compliant ? '达标' : '不达标'}</Badge> },
      ] as Column<{ policy: RetentionPolicyVo; compliance: ComplianceReport }>[]} rows={policies.data?.items ?? []} />}

      {open && <Modal title="配置留存策略" onClose={() => setOpen(false)}>
        <Field label="策略 ID"><input className="input" value={policy.policyId} onChange={(e) => setPolicy({ ...policy, policyId: e.target.value })} /></Field>
        <Field label="在线天数"><input className="input" type="number" value={policy.onlineDays} onChange={(e) => setPolicy({ ...policy, onlineDays: e.target.value })} /></Field>
        <Field label="分析天数（等保 ≥180）"><input className="input" type="number" value={policy.analyzeDays} onChange={(e) => setPolicy({ ...policy, analyzeDays: e.target.value })} /></Field>
        <Field label="归档天数"><input className="input" type="number" value={policy.archiveDays} onChange={(e) => setPolicy({ ...policy, archiveDays: e.target.value })} /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!policy.policyId} onClick={async () => {
            setActionError(null);
            try {
              await api.saveRetentionPolicy({
                policyId: policy.policyId, tenantId,
                onlineDays: Number(policy.onlineDays), analyzeDays: Number(policy.analyzeDays),
                archiveDays: Number(policy.archiveDays),
              });
              setOpen(false); policies.reload(); compliance.reload();
            } catch (e) { setActionError(e); }
          }}>保存</button>
        </div>
      </Modal>}
    </>
  );
}

// ============================================================ 告警与 SIEM

export function AlertEngineeringPage({ tenantId }: PageProps) {
  const rules = useLoad(() => api.listAlertRules(tenantId), [tenantId]);
  const channels = useLoad(() => api.listAlertChannels(tenantId), [tenantId]);
  const exports = useLoad(() => api.listSiemExports(tenantId), [tenantId]);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [chOpen, setChOpen] = useState(false);
  const [rule, setRule] = useState({ ruleId: '', alertType: 'ADMIN_CREATED', mode: 'STATIC_COUNT', thresholdCount: '3', windowMinutes: '5', severity: 'CRITICAL' });
  const [ch, setCh] = useState({ channelId: '', channelType: 'WEBHOOK', endpoint: '' });
  const [actionError, setActionError] = useState<unknown>(null);

  const ruleCols: Column<AlertRuleVo>[] = [
    { key: 'ruleId', title: '规则 ID' },
    { key: 'alertType', title: '告警类型' },
    { key: 'mode', title: '模式' },
    { key: 'thresholdCount', title: '静态阈值' },
    { key: 'windowMinutes', title: '窗口(分)' },
    { key: 'severity', title: '等级', render: (r) => <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
  ];
  const chCols: Column<AlertChannelVo>[] = [
    { key: 'channelId', title: '通道 ID' },
    { key: 'channelType', title: '类型' },
    { key: 'endpointMasked', title: '目标（掩码）' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
  ];
  const siemCols: Column<SiemExportVo>[] = [
    { key: 'siemEventId', title: 'SIEM 事件 ID' },
    { key: 'alertType', title: '告警类型' },
    { key: 'severity', title: '等级', render: (r) => <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> },
    { key: 'schemaVersion', title: 'Schema' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
    { key: 'op', title: '操作', render: (r) => r.status === 'PENDING'
      ? <button className="btn btn-sm btn-ghost" onClick={async () => {
        setActionError(null);
        try { await api.publishSiemExport(tenantId, r.siemEventId); exports.reload(); }
        catch (e) { setActionError(e); }
      }}>标记已投递</button> : <span className="muted">已投递</span> },
  ];

  return (
    <>
      <PageHeader title="告警与 SIEM" desc="静态/动态阈值规则、多通道通知负载与 SIEM 标准化出口"
        actions={<>
          <button className="btn btn-ghost" onClick={() => setChOpen(true)}>新建通道</button>
          <button className="btn btn-primary" onClick={() => setRuleOpen(true)}>新建规则</button>
        </>} />
      <ErrorBanner error={rules.error || channels.error || exports.error || actionError} />
      <div className="note">通知与 SIEM 事件只生成标准化负载与清单，实际外投由部署层 sink 承接；云 SDK 与凭证不进浏览器。</div>

      <h3>告警规则</h3>
      {rules.loading ? <Loading /> : <DataTable columns={ruleCols} rows={rules.data?.items ?? []} empty="无告警规则（按原 WARN 行为告警）" />}
      <h3>通知通道</h3>
      {channels.loading ? <Loading /> : <DataTable columns={chCols} rows={channels.data?.items ?? []} empty="无通知通道" />}
      <h3>SIEM 出口</h3>
      {exports.loading ? <Loading /> : <DataTable columns={siemCols} rows={exports.data?.items ?? []} empty="无 SIEM 出口记录" />}

      {ruleOpen && <Modal title="新建告警规则" onClose={() => setRuleOpen(false)}>
        <Field label="规则 ID"><input className="input" value={rule.ruleId} onChange={(e) => setRule({ ...rule, ruleId: e.target.value })} /></Field>
        <Field label="告警类型"><select className="input" value={rule.alertType} onChange={(e) => setRule({ ...rule, alertType: e.target.value })}>
          <option>ADMIN_CREATED</option><option>PERMISSION_CHANGED</option><option>AUDIT_CONFIG_CHANGED</option><option>AUDIT_EXPORTED</option><option>AUDIT_PROTECTION</option>
        </select></Field>
        <Field label="模式"><select className="input" value={rule.mode} onChange={(e) => setRule({ ...rule, mode: e.target.value })}>
          <option value="STATIC_COUNT">静态阈值</option><option value="DYNAMIC_BASELINE">动态基线</option>
        </select></Field>
        <Field label="静态阈值"><input className="input" type="number" value={rule.thresholdCount} onChange={(e) => setRule({ ...rule, thresholdCount: e.target.value })} /></Field>
        <Field label="窗口分钟"><input className="input" type="number" value={rule.windowMinutes} onChange={(e) => setRule({ ...rule, windowMinutes: e.target.value })} /></Field>
        <Field label="命中等级"><select className="input" value={rule.severity} onChange={(e) => setRule({ ...rule, severity: e.target.value })}>
          <option>INFO</option><option>WARN</option><option>CRITICAL</option>
        </select></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setRuleOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!rule.ruleId} onClick={async () => {
            setActionError(null);
            try {
              await api.saveAlertRule({
                ruleId: rule.ruleId, tenantId, alertType: rule.alertType, mode: rule.mode,
                thresholdCount: Number(rule.thresholdCount), windowMinutes: Number(rule.windowMinutes),
                severity: rule.severity,
              });
              setRuleOpen(false); rules.reload();
            } catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}

      {chOpen && <Modal title="新建通知通道" onClose={() => setChOpen(false)}>
        <Field label="通道 ID"><input className="input" value={ch.channelId} onChange={(e) => setCh({ ...ch, channelId: e.target.value })} /></Field>
        <Field label="类型"><select className="input" value={ch.channelType} onChange={(e) => setCh({ ...ch, channelType: e.target.value })}>
          <option>WEBHOOK</option><option>SLACK</option><option>EMAIL</option>
        </select></Field>
        <Field label="目标地址" hint="不含凭证；列表仅回显掩码"><input className="input" value={ch.endpoint} onChange={(e) => setCh({ ...ch, endpoint: e.target.value })} /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setChOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!ch.channelId || !ch.endpoint} onClick={async () => {
            setActionError(null);
            try {
              await api.saveAlertChannel({ ...ch, tenantId });
              setChOpen(false); setCh({ channelId: '', channelType: 'WEBHOOK', endpoint: '' }); channels.reload();
            } catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}
    </>
  );
}

// ============================================================ 数据安全

export function DataSafetyPage({ tenantId }: PageProps) {
  const rules = useLoad(() => api.listRedactionRules(tenantId), [tenantId]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ruleId: '', fieldPath: 'data.idCard', action: 'PARTIAL', keepPrefix: '3', keepSuffix: '4' });
  const [actionError, setActionError] = useState<unknown>(null);

  const cols: Column<RedactionRuleVo>[] = [
    { key: 'ruleId', title: '规则 ID' },
    { key: 'fieldPath', title: '字段路径' },
    { key: 'action', title: '动作', render: (r) => <Badge tone={r.action === 'DELETE' ? 'danger' : r.action === 'HASH' ? 'warn' : 'neutral'}>{r.action}</Badge> },
    { key: 'keepPrefix', title: '保留前缀' },
    { key: 'keepSuffix', title: '保留后缀' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
  ];

  return (
    <>
      <PageHeader title="数据安全" desc="写入前脱敏规则与审计防护说明"
        actions={<button className="btn btn-primary" onClick={() => setOpen(true)}>新建脱敏规则</button>} />
      <ErrorBanner error={rules.error || actionError} />
      <div className="note">
        脱敏在 ingest 写 MySQL / ES / 哈希链前与告警 detail 写入前强制执行，原始敏感值不落库。
        路径支持点分与 <code>*</code> 单层通配（如 <code>items.*.email</code>）。无规则时保持原行为。
      </div>
      <div className="card">
        <div className="card-label">审计自身防护（AUDIT_PROTECTION）</div>
        <div className="card-body muted">
          <code>security.audit.stopped.v1</code> / <code>security.audit.deleted.v1</code> 映射为 AUDIT_PROTECTION，
          固定 CRITICAL，数据库触发器禁止降级。完整性验证可在「审计日志」页的校验入口执行。
        </div>
      </div>
      <h3>脱敏规则</h3>
      {rules.loading ? <Loading /> : <DataTable columns={cols} rows={rules.data?.items ?? []} empty="无脱敏规则（敏感值将原样落库，请谨慎）" />}

      {open && <Modal title="新建脱敏规则" onClose={() => setOpen(false)}>
        <Field label="规则 ID"><input className="input" value={form.ruleId} onChange={(e) => setForm({ ...form, ruleId: e.target.value })} /></Field>
        <Field label="字段路径" hint="点分路径，支持 * 通配"><input className="input" value={form.fieldPath} onChange={(e) => setForm({ ...form, fieldPath: e.target.value })} /></Field>
        <Field label="动作"><select className="input" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
          <option>PARTIAL</option><option>MASK</option><option>HASH</option><option>DELETE</option>
        </select></Field>
        {form.action === 'PARTIAL' && <>
          <Field label="保留前缀"><input className="input" type="number" value={form.keepPrefix} onChange={(e) => setForm({ ...form, keepPrefix: e.target.value })} /></Field>
          <Field label="保留后缀"><input className="input" type="number" value={form.keepSuffix} onChange={(e) => setForm({ ...form, keepSuffix: e.target.value })} /></Field>
        </>}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!form.ruleId || !form.fieldPath} onClick={async () => {
            setActionError(null);
            try {
              await api.saveRedactionRule({
                ruleId: form.ruleId, tenantId, fieldPath: form.fieldPath, action: form.action,
                keepPrefix: Number(form.keepPrefix), keepSuffix: Number(form.keepSuffix),
              });
              setOpen(false); rules.reload();
            } catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}
    </>
  );
}

// ============================================================ 投递与 SLA

export function DeliverySlaPage({ tenantId }: PageProps) {
  const dests = useLoad(() => api.listDeliveryDestinations(tenantId), [tenantId]);
  const outbox = useLoad(() => api.listDeliveryOutbox(tenantId), [tenantId]);
  const sla = useLoad(() => api.propagationSla(), []);
  const [destOpen, setDestOpen] = useState(false);
  const [dest, setDest] = useState({ destinationId: '', destinationType: 'KAFKA' });
  const [ack, setAck] = useState({ nodeId: '', revision: '' });
  const [fanout, setFanout] = useState({ deliveryId: '', topic: 'audit.event' });
  const [actionError, setActionError] = useState<unknown>(null);

  const destCols: Column<DeliveryDestinationVo>[] = [
    { key: 'destinationId', title: '目的地 ID' },
    { key: 'destinationType', title: '类型' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
  ];
  const outboxCols: Column<DeliveryOutboxVo>[] = [
    { key: 'deliveryId', title: '投递 ID' },
    { key: 'destinationId', title: '目的地' },
    { key: 'topic', title: 'Topic' },
    { key: 'status', title: '状态', render: (r) => statusBadge(r.status) },
    { key: 'retryCount', title: '重试' },
    { key: 'op', title: '操作', render: (r) => r.status === 'PENDING'
      ? <button className="btn btn-sm btn-ghost" onClick={async () => {
        setActionError(null);
        try { await api.publishDelivery(tenantId, r.destinationId, r.deliveryId); outbox.reload(); }
        catch (e) { setActionError(e); }
      }}>标记已投递</button> : <span className="muted">已投递</span> },
  ];

  const report: SlaReportVo | undefined = sla.data?.report;
  return (
    <>
      <PageHeader title="投递与 SLA" desc="多目的地 fan-out 状态与权限生效延迟（默认 30s SLA）"
        actions={<button className="btn btn-primary" onClick={() => setDestOpen(true)}>新建目的地</button>} />
      <ErrorBanner error={dests.error || outbox.error || sla.error || actionError} />

      <h3>权限生效 SLA</h3>
      <div className="grid">
        <div className="card"><div className="card-label">SLA 阈值</div><div className="card-value">{report ? `${report.slaMs / 1000}s` : '-'}</div></div>
        <div className="card"><div className="card-label">达标率</div><div className="card-value">{report ? `${(report.complianceRate * 100).toFixed(1)}%` : '-'}</div></div>
        <div className="card"><div className="card-label">p95 延迟</div><div className="card-value">{report?.p95Ms != null ? `${report.p95Ms}ms` : '-'}</div></div>
        <div className="card"><div className="card-label">p99 延迟</div><div className="card-value">{report?.p99Ms != null ? `${report.p99Ms}ms` : '-'}</div></div>
      </div>
      {report && report.violatingNodes.length > 0 && <div className="note">未达标节点：{report.violatingNodes.join(', ')}</div>}
      <div className="toolbar">
        <input className="input" value={ack.nodeId} onChange={(e) => setAck({ ...ack, nodeId: e.target.value })} placeholder="节点 ID" />
        <input className="input" type="number" value={ack.revision} onChange={(e) => setAck({ ...ack, revision: e.target.value })} placeholder="revision" />
        <button className="btn btn-primary" disabled={!ack.nodeId || !ack.revision} onClick={async () => {
          setActionError(null);
          try {
            await api.reportAck({ nodeId: ack.nodeId, revision: Number(ack.revision) });
            sla.reload();
          } catch (e) { setActionError(e); }
        }}>上报 ACK</button>
      </div>

      <h3>投递目的地</h3>
      {dests.loading ? <Loading /> : <DataTable columns={destCols} rows={dests.data?.items ?? []} empty="无目的地" />}
      <div className="toolbar">
        <input className="input" value={fanout.deliveryId} onChange={(e) => setFanout({ ...fanout, deliveryId: e.target.value })} placeholder="投递 ID" />
        <input className="input" value={fanout.topic} onChange={(e) => setFanout({ ...fanout, topic: e.target.value })} placeholder="Topic" />
        <button className="btn btn-primary" disabled={!fanout.deliveryId || !fanout.topic} onClick={async () => {
          setActionError(null);
          try {
            await api.fanoutDelivery({
              deliveryId: fanout.deliveryId, tenantId, topic: fanout.topic,
              payload: { tenantId, topic: fanout.topic, source: 'console' },
            });
            setFanout({ ...fanout, deliveryId: '' }); outbox.reload();
          } catch (e) { setActionError(e); }
        }}>发起多目的地投递</button>
      </div>
      <h3>投递 outbox</h3>
      {outbox.loading ? <Loading /> : <DataTable columns={outboxCols} rows={outbox.data?.items ?? []} empty="无投递记录" />}

      {destOpen && <Modal title="新建投递目的地" onClose={() => setDestOpen(false)}>
        <Field label="目的地 ID"><input className="input" value={dest.destinationId} onChange={(e) => setDest({ ...dest, destinationId: e.target.value })} /></Field>
        <Field label="类型" hint="KAFKA / WEBHOOK / SIEM 等逻辑类型"><input className="input" value={dest.destinationType} onChange={(e) => setDest({ ...dest, destinationType: e.target.value })} /></Field>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setDestOpen(false)}>取消</button>
          <button className="btn btn-primary" disabled={!dest.destinationId} onClick={async () => {
            setActionError(null);
            try {
              await api.saveDeliveryDestination({ ...dest, tenantId, config: {} });
              setDestOpen(false); dests.reload();
            } catch (e) { setActionError(e); }
          }}>创建</button>
        </div>
      </Modal>}
    </>
  );
}
