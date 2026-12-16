/**
 * 统一 API 客户端 —— 对齐 contracts/API-CONTRACT.md v1.1 企业标准。
 *
 * - 统一响应结构：字符串 code / message / data / requestId / traceId / timestamp(UTC ISO 8601)
 * - 成功固定 code === "OK"；失败按字符串错误码映射文案，并保留 requestId 便于排障
 * - 认证为 Sa-Token 本地会话：credentials:'include' 带 Cookie；X-Internal-Token 由网关注入，浏览器绝不持有
 * - 后端时间一律 UTC，前端只在展示层转本地时区，原值保留在 title 里
 */

export interface ApiEnvelope<T> {
  code: string;
  message: string;
  data: T | null;
  requestId: string;
  traceId: string;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// 治理能力 DTO（ADR-GOV / ORG / RET / ALERT / P1；与后端 serde 字段 camelCase 对齐）
// ---------------------------------------------------------------------------

export interface PageList<T> {
  items: T[];
  size?: number;
  limit?: number;
}

/** 策略治理：过度授权 finding。 */
export interface GovernanceFinding {
  findingId: string;
  kind: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  policyId: string;
  message: string;
  recommendation: string;
}

export interface GovernanceSummary {
  totalPolicies: number;
  findingCount: number;
  overPrivilegedScore: number;
  bySeverity?: Record<string, number>;
}

/** 权限边界。 */
export interface PermissionBoundaryVo {
  boundaryId: string;
  tenantId: number;
  principals: string[];
  maximumActions: string[];
  maximumResources: string[];
  status: string;
  description?: string | null;
}

/** 策略可达性不可达 finding。 */
export interface UnreachableFinding {
  policyId: string;
  kind: 'CONTRADICTORY_CONDITION' | 'ALLOW_COVERED_BY_DENY' | 'WILDCARD_SWALLOWED';
  reason: string;
}

/** 组织树节点。 */
export interface OrgNodeVo {
  orgId: string;
  organizationId: string;
  parentOrgId: string | null;
  nodeType: 'ROOT' | 'OU' | 'ACCOUNT';
  name: string;
  path: string;
  depth: number;
}

/** 留存策略与合规报告。 */
export interface RetentionPolicyVo {
  policyId: string;
  tenantId: number;
  onlineDays: number;
  analyzeDays: number;
  archiveDays: number;
  enabled: boolean;
}

export interface ComplianceReport {
  onlineDays: number;
  analyzeDays: number;
  archiveDays: number;
  complianceMinDays: number;
  compliant: boolean;
  reason: string;
}

export interface ArchiveManifestVo {
  batchId: string;
  eventCount: number;
  tier: string;
  objectKey: string;
  status: string;
  retryCount: number;
  publishedAt?: string | null;
}

/** 告警规则与通知通道。 */
export interface AlertRuleVo {
  ruleId: string;
  tenantId: number;
  alertType: string;
  mode: 'STATIC_COUNT' | 'DYNAMIC_BASELINE';
  thresholdCount: number;
  windowMinutes: number;
  baselineMultiplier: number;
  minBaseline: number;
  severity: string;
  status: string;
}

export interface AlertChannelVo {
  channelId: string;
  tenantId: number;
  channelType: string;
  endpointMasked: string;
  alertTypes?: unknown;
  status: string;
}

export interface SiemExportVo {
  siemEventId: string;
  alertId: string;
  alertType: string;
  severity: string;
  schemaVersion: string;
  status: string;
  retryCount: number;
  publishedAt?: string | null;
}

/** 写入前脱敏规则。 */
export interface RedactionRuleVo {
  ruleId: string;
  fieldPath: string;
  action: 'MASK' | 'DELETE' | 'HASH' | 'PARTIAL';
  keepPrefix: number;
  keepSuffix: number;
  status: string;
}

/** 多目的地投递。 */
export interface DeliveryDestinationVo {
  destinationId: string;
  destinationType: string;
  status: string;
}

export interface DeliveryOutboxVo {
  deliveryId: string;
  destinationId: string;
  topic: string;
  status: string;
  retryCount: number;
  publishedAt?: string | null;
}

/** 权限生效 SLA。 */
export interface SlaReportVo {
  revision: number;
  slaMs: number;
  nodeCount: number;
  metCount: number;
  complianceRate: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  violatingNodes: string[];
}

export class ApiError extends Error {
  readonly code: string;
  readonly requestId: string;
  readonly traceId: string;
  readonly status: number;

  constructor(env: Partial<ApiEnvelope<unknown>>, status: number) {
    super(env.message || `请求失败 (HTTP ${status})`);
    this.name = 'ApiError';
    this.code = env.code || 'UNKNOWN_ERROR';
    this.requestId = env.requestId || '-';
    this.traceId = env.traceId || '-';
    this.status = status;
  }
}

/** 字符串错误码 -> 中文文案（与 contracts/error-codes/error-codes.yaml 对齐）。 */
export const ERROR_TEXT: Record<string, string> = {
  OK: '操作成功',
  UNAUTHORIZED: '登录状态已失效，请重新登录',
  FORBIDDEN: '没有权限执行该操作',
  NOT_FOUND: '请求的资源不存在',
  INVALID_ARGUMENT: '参数不合法',
  SYSTEM_ERROR: '系统繁忙，请稍后重试',
  TENANT_NOT_FOUND: '租户不存在',
  TENANT_CODE_DUPLICATED: '租户编码已存在',
  TENANT_MEMBER_NOT_FOUND: '租户成员不存在',
  TENANT_SUSPENDED: '租户已暂停',
  PERMISSION_DENIED: '权限不足',
  INVALID_TENANT_CONTEXT: '缺少租户上下文',
  AUDIT_QUERY_FORBIDDEN: '日志查询被拒绝：必须指定租户并使用合法授权',
  AUDIT_EXPORT_FAILED: '导出任务创建失败',
  EVENT_SCHEMA_INVALID: '事件格式不合法',
};

export function errorText(code: string): string {
  return ERROR_TEXT[code] || `操作失败（${code}）`;
}

let bearerToken: string | null = null;

export function setBearer(token: string | null): void {
  bearerToken = token;
}

export function getBearer(): string | null {
  return bearerToken;
}

function newRequestId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return 'req_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** 平台级日志查询才使用，需后端独立令牌授权，前端不主动发送 */
  platformScope?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  let url = '/api/v1' + path;
  if (query) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
    }
    const s = p.toString();
    if (s) url += '?' + s;
  }
  return url;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers = new Headers();
  headers.set('Accept', 'application/json');
  headers.set('X-Request-Id', newRequestId());
  if (opts.body !== undefined) headers.set('Content-Type', 'application/json');
  if (bearerToken && bearerToken !== 'satoken-session') {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }
  if (opts.platformScope) headers.set('X-Platform-Scope', 'true');

  let response: Response;
  try {
    response = await fetch(buildUrl(path, opts.query), {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      headers,
      // Sa-Token 会话 Cookie 同源自动携带
      credentials: 'include',
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch (e) {
    throw new ApiError({ code: 'SERVICE_UNREACHABLE', message: '无法连接网关，请检查网络' }, 0);
  }

  let env: Partial<ApiEnvelope<T>> = {};
  try {
    env = (await response.json()) as Partial<ApiEnvelope<T>>;
  } catch {
    throw new ApiError({ code: 'INVALID_RESPONSE', message: '服务返回了非 JSON 响应' }, response.status);
  }
  if (!response.ok || env.code !== 'OK') {
    throw new ApiError(env, response.status);
  }
  return env.data as T;
}

/** 后端 UTC ISO 8601 -> 本地展示；原值保留在 title 便于排障。 */
export function fmtUtc(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', { hour12: false });
}

export function utcTitle(iso?: string | null): string {
  return iso ? `UTC: ${iso}` : '';
}

// ---------------------------------------------------------------- DTO

export interface TenantContextResponse {
  tenantId: number;
  userId: number;
  memberId: number;
  roles: string[];
  permissions: string[];
  dataScope: string;
}

export interface PermissionCheckVo {
  allowed: boolean;
  permission: string;
}

export interface Tenant {
  id: number;
  tenantCode: string;
  tenantName: string;
  status: string;
  tenantType?: string;
  createdAt?: string;
}

export interface Member {
  tenantId: number;
  userId: number;
  memberStatus: string;
  joinedAt?: string;
}

export interface Department {
  id: number;
  tenantId: number;
  parentId: number | null;
  departmentCode: string;
  departmentName: string;
  status: string;
}

export interface AuditEvent {
  eventId: string;
  tenantId: number | null;
  actorUserId: number | null;
  eventType: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  result: string;
  requestId: string | null;
  traceId: string | null;
  occurredAt: string;
}

export interface QueryResult<T> {
  items: T[];
  size: number;
  limit: number;
}

export interface RevisionVo {
  revision: number;
}

/** 角色（P0-6） */
export interface Role {
  roleId: string;
  tenantId: number;
  roleCode: string;
  roleName: string;
  isSystem: boolean;
  status: string;
  permissions: string[];
}

export interface PermissionItem {
  permissionId: string;
  permissionCode: string;
  permissionName: string;
  resourceType: string;
  action: string;
}

export interface PermissionMatrix {
  tenantId: number;
  format: string;
  filename: string;
  content: string;
}

/** 安全告警（P0-5） */
export interface SecurityAlert {
  alertId: string;
  tenantId: number;
  alertType: string;
  severity: string;
  title: string;
  status: string;
  actorUserId: number | null;
  createdAt: string;
}

export interface AlertHandle {
  handleId: string;
  action: string;
  note: string | null;
  operatorUserId: number;
  createdAt: string;
}

export interface AlertDetail extends SecurityAlert {
  detail: Record<string, unknown> | null;
  handles: AlertHandle[];
}

// ---------------------------------------------------------------- 端点

export const api = {
  /** 当前用户在指定租户的授权上下文（RBAC 菜单依据） */
  permissionsMe: (tenantId: number) =>
    request<TenantContextResponse>('/permissions/me', { query: { tenantId } }),

  myPermissionsInternal: (tenantId: number) =>
    request<TenantContextResponse>('/permissions/me', { query: { tenantId } }),

  checkPermission: (tenantId: number, permission: string) =>
    request<PermissionCheckVo>('/authorization/check', { query: { tenantId, permission } }),

  listTenants: () => request<QueryResult<Tenant>>('/tenants'),

  createTenant: (body: { tenantCode: string; tenantName: string }) =>
    request<Tenant>('/tenants', { method: 'POST', body }),

  suspendTenant: (tenantId: number) =>
    request<unknown>(`/tenants/${tenantId}/suspend`, { method: 'POST', body: {} }),

  listMembers: (tenantId: number) =>
    request<QueryResult<Member>>(`/tenants/${tenantId}/members`, { query: { tenantId } }),

  addMember: (tenantId: number, userId: number) =>
    request<unknown>(`/tenants/${tenantId}/members`, { method: 'POST', body: { tenantId, userId } }),

  listDepartments: (tenantId: number) =>
    request<QueryResult<Department>>(`/tenants/${tenantId}/departments`, { query: { tenantId } }),

  createDepartment: (tenantId: number, body: { departmentCode: string; departmentName: string; parentId?: number }) =>
    request<Department>(`/tenants/${tenantId}/departments`, { method: 'POST', body }),

  queryAudit: (tenantId: number, q: Record<string, string | number | undefined>) =>
    request<QueryResult<AuditEvent>>('/audit/events', { query: { tenantId, ...q } }),

  operationLogs: (tenantId: number, q: Record<string, string | number | undefined>) =>
    request<QueryResult<AuditEvent>>('/operation/logs', { query: { tenantId, ...q } }),

  securityLogs: (tenantId: number, q: Record<string, string | number | undefined>) =>
    request<QueryResult<AuditEvent>>('/security/logs', { query: { tenantId, ...q } }),

  resourceTrail: (tenantId: number, resourceType: string, resourceId: string) =>
    request<QueryResult<AuditEvent>>(`/audit/resources/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}`, {
      query: { tenantId },
    }),

  createExport: (tenantId: number) =>
    request<{ exportId: string; status: string }>('/audit/exports', { method: 'POST', body: { tenantId } }),

  getExport: (tenantId: number, exportId: string) =>
    request<{ exportId: string; status: string; objectKey: string | null; sha256: string | null }>(
      `/audit/exports/${encodeURIComponent(exportId)}`,
      { query: { tenantId } },
    ),

  // ---- P0-6 角色与权限管理 ----
  listRoles: (tenantId: number) =>
    request<Role[]>(`/tenants/${tenantId}/roles`),

  createRole: (tenantId: number, body: { roleCode: string; roleName: string; permissionCodes: string[] }) =>
    request<Role>(`/tenants/${tenantId}/roles`, { method: 'POST', body }),

  updateRole: (tenantId: number, roleId: string, body: { roleName?: string; status?: string }) =>
    request<Role>(`/tenants/${tenantId}/roles/${encodeURIComponent(roleId)}`, { method: 'PATCH', body }),

  deleteRole: (tenantId: number, roleId: string) =>
    request<{ removed: boolean }>(`/tenants/${tenantId}/roles/${encodeURIComponent(roleId)}`, { method: 'DELETE' }),

  bindRolePermissions: (tenantId: number, roleId: string, permissionCodes: string[]) =>
    request<Role>(`/tenants/${tenantId}/roles/${encodeURIComponent(roleId)}/permissions`, {
      method: 'PUT', body: { permissionCodes },
    }),

  bindMemberRole: (tenantId: number, userId: number, roleCode: string) =>
    request<{ bound: boolean }>(`/tenants/${tenantId}/members/${userId}/role`, {
      method: 'PUT', body: { roleCode },
    }),

  listPermissions: (tenantId: number) =>
    request<PermissionItem[]>(`/tenants/${tenantId}/permissions`),

  exportPermissionMatrix: (tenantId: number) =>
    request<PermissionMatrix>(`/tenants/${tenantId}/permissions/matrix`, { query: { format: 'csv' } }),

  // ---- P0-5 安全告警与处置 ----
  listAlerts: (tenantId: number, q: { status?: string; alertType?: string; size?: number } = {}) =>
    request<QueryResult<SecurityAlert>>('/audit/alerts', { query: { tenantId, ...q } }),

  getAlert: (tenantId: number, alertId: string) =>
    request<AlertDetail>(`/audit/alerts/${encodeURIComponent(alertId)}`, { query: { tenantId } }),

  handleAlert: (tenantId: number, alertId: string, body: {
    action: string; note?: string; operatorUserId: number;
  }) =>
    request<{ alertId: string; status: string; handleId: string }>(
      `/audit/alerts/${encodeURIComponent(alertId)}/handle`,
      { method: 'POST', body: { ...body, tenantId } },
    ),

  // ---- ADR-GOV-001：策略治理 / 权限边界 ----
  governanceAnalyze: (tenantId: number) =>
    request<{ findings: GovernanceFinding[]; summary: GovernanceSummary }>(
      `/tenants/${tenantId}/governance/analyze`,
    ),

  listBoundaries: (tenantId: number) =>
    request<PageList<PermissionBoundaryVo>>(`/tenants/${tenantId}/boundaries`),

  saveBoundary: (tenantId: number, body: {
    boundaryId: string; principals: string[]; maximumActions: string[];
    maximumResources: string[]; description?: string;
  }) =>
    request<{ boundaryId: string; tenantId: number; status: string }>(
      `/tenants/${tenantId}/boundaries`, { method: 'POST', body },
    ),

  deactivateBoundary: (tenantId: number, boundaryId: string) =>
    request<{ boundaryId: string; status: string }>(
      `/tenants/${tenantId}/boundaries/${encodeURIComponent(boundaryId)}/deactivate`,
      { method: 'POST', body: {} },
    ),

  reachability: (tenantId: number) =>
    request<{
      tenantId: number; policyCount: number; unreachableCount: number;
      findings: UnreachableFinding[];
    }>('/authorization/policies/reachability', { query: { tenantId } }),

  // ---- ADR-ORG-001：组织层级 ----
  listOrgNodes: (organizationId: number) =>
    request<PageList<OrgNodeVo>>(`/org/${organizationId}/nodes`),

  createOrgNode: (organizationId: number, body: {
    orgId: number; parentOrgId?: number; nodeType: string; name: string;
  }) =>
    request<{ orgId: number; path: string; depth: number }>(
      `/org/${organizationId}/nodes`, { method: 'POST', body },
    ),

  checkDelegation: (body: {
    organizationId: number; userId: number; action: string; targetOrgId: number;
  }) =>
    request<{ granted: boolean; userId: number; action: string; targetOrgId: number }>(
      '/org/delegation/check', { method: 'POST', body },
    ),

  createAccountFromTemplate: (templateId: string, body: {
    accountCodeSuffix: string; accountName: string; orgId: number;
    parentTenantId?: number; tagsOverride?: Record<string, string>;
  }) =>
    request<{
      accountCode: string; idempotencyKey: string; roles: string[];
      boundaryId: string | null; created: boolean;
    }>(`/org/account-factory/${encodeURIComponent(templateId)}/create`, { method: 'POST', body }),

  // ---- ADR-RET-001：留存 / 归档 ----
  listRetentionPolicies: () =>
    request<PageList<{ policy: RetentionPolicyVo; compliance: ComplianceReport }>>(
      '/retention/policies',
    ),

  saveRetentionPolicy: (body: {
    policyId: string; tenantId: number; onlineDays: number;
    analyzeDays: number; archiveDays: number;
  }) =>
    request<{ policyId: string; compliance: ComplianceReport }>(
      '/retention/policies', { method: 'POST', body },
    ),

  retentionCompliance: (tenantId: number) =>
    request<ComplianceReport>(`/retention/policies/${tenantId}/compliance`),

  tierSummary: (tenantId: number) =>
    request<{
      tenantId: number; policy: RetentionPolicyVo; hot: number; warm: number;
      cold: number; complianceMinDays: number;
    }>(`/retention/tiers/${tenantId}`),

  generateManifest: (body: { tenantId: number; batchId: string; limit?: number }) =>
    request<{
      batchId: string; idempotencyKey: string; eventCount: number; tier: string;
      objectKey: string; contentSha256: string; status: string;
    }>('/retention/archive/manifest', { method: 'POST', body }),

  listManifests: (tenantId: number) =>
    request<PageList<ArchiveManifestVo>>(`/retention/archive/manifests/${tenantId}`),

  publishManifest: (tenantId: number, batchId: string) =>
    request<{ batchId: string; status: string }>(
      `/retention/archive/manifest/${tenantId}/${encodeURIComponent(batchId)}/publish`,
      { method: 'POST', body: {} },
    ),

  // ---- ADR-ALERT-001：告警规则 / 通道 / SIEM ----
  listAlertRules: (tenantId: number) =>
    request<PageList<AlertRuleVo>>(`/alerts/rules/${tenantId}`),

  saveAlertRule: (body: {
    ruleId: string; tenantId: number; alertType: string; mode: string;
    thresholdCount?: number; windowMinutes?: number; baselineMultiplier?: number;
    minBaseline?: number; severity?: string;
  }) => request<{ ruleId: string; status: string }>('/alerts/rules', { method: 'POST', body }),

  listAlertChannels: (tenantId: number) =>
    request<PageList<AlertChannelVo>>(`/alerts/channels/${tenantId}`),

  saveAlertChannel: (body: {
    channelId: string; tenantId: number; channelType: string;
    endpoint: string; alertTypes?: string[];
  }) => request<{ channelId: string; status: string }>('/alerts/channels', { method: 'POST', body }),

  listSiemExports: (tenantId: number) =>
    request<PageList<SiemExportVo>>(`/alerts/siem/exports/${tenantId}`),

  publishSiemExport: (tenantId: number, siemEventId: string) =>
    request<{ siemEventId: string; status: string }>(
      `/alerts/siem/exports/${tenantId}/${encodeURIComponent(siemEventId)}/publish`,
      { method: 'POST', body: {} },
    ),

  // ---- ADR-P1-001：脱敏 / 投递 / 生效 SLA ----
  listRedactionRules: (tenantId: number) =>
    request<PageList<RedactionRuleVo>>(`/redaction/rules/${tenantId}`),

  saveRedactionRule: (body: {
    ruleId: string; tenantId: number; fieldPath: string; action: string;
    keepPrefix?: number; keepSuffix?: number;
  }) => request<{ ruleId: string; status: string }>('/redaction/rules', { method: 'POST', body }),

  listDeliveryDestinations: (tenantId: number) =>
    request<PageList<DeliveryDestinationVo>>(`/delivery/destinations/${tenantId}`),

  saveDeliveryDestination: (body: {
    destinationId: string; tenantId: number; destinationType: string; config?: unknown;
  }) => request<{ destinationId: string; status: string }>(
    '/delivery/destinations', { method: 'POST', body },
  ),

  fanoutDelivery: (body: {
    deliveryId: string; tenantId: number; topic: string; payload: unknown;
    destinationIds?: string[];
  }) => request<{
    deliveryId: string; destinationCount: number;
    destinations: Array<{ destinationId: string; created: boolean }>;
  }>('/delivery/fanout', { method: 'POST', body }),

  listDeliveryOutbox: (tenantId: number) =>
    request<PageList<DeliveryOutboxVo>>(`/delivery/outbox/${tenantId}`),

  publishDelivery: (tenantId: number, destinationId: string, deliveryId: string) =>
    request<{ deliveryId: string; destinationId: string; status: string }>(
      `/delivery/outbox/${tenantId}/${encodeURIComponent(destinationId)}/${encodeURIComponent(deliveryId)}/publish`,
      { method: 'POST', body: {} },
    ),

  propagationSla: (revision?: number) =>
    request<{
      report: SlaReportVo; recentAggregateCompliance: number; slaMs: number;
    }>('/authorization/propagation/sla', { query: { revision } }),

  reportAck: (body: { nodeId: string; revision: number; ackMs?: number }) =>
    request<{ nodeId: string; revision: number; ackMs: number }>(
      '/authorization/propagation/ack', { method: 'POST', body },
    ),
};

/** 服务健康（不经 /api/v1，直连网关透传或本地 dev 地址）。 */
export async function health(port: number): Promise<'UP' | 'DOWN'> {
  try {
    const r = await fetch(`/health/${port}`);
    return r.ok ? 'UP' : 'DOWN';
  } catch {
    return 'DOWN';
  }
}
