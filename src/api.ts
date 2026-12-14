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
