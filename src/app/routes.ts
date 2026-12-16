/**
 * 路由与菜单配置（纯数据 + 纯函数，无 React 依赖，便于单测）。
 *
 * 从 App.tsx 抽出：原文件把登录、菜单、权限、租户、布局、页面 switch 塞在
 * 一个文件里。分层后 App.tsx 只做组合，本模块负责"有哪些页面、谁能看"。
 *
 * V1.0 菜单信息架构改造（超级管理员端 / 运维视角）：
 * - 平台端是租户与审计控制台，落地文档 M01 工作台 + M07 系统管理两个业务域；
 *   本控制台只覆盖租户与审计两个业务域，业务页面由上游应用自行接入。
 * - 单一数据源：GROUPS 是菜单结构的唯一定义，扁平 MENUS 由它派生，
 *   避免两处维护导致 id / 权限漂移。
 * - 路由 id 保持不变，hash 链接与既有书签零兼容成本。
 */

export interface Menu {
  id: string;
  label: string;
  icon: string;
  /** null 表示所有已登录用户可见；否则需要对应权限点。 */
  perm: string | null;
}

export interface MenuGroup {
  /** 稳定分组 ID，对应文档 M01/M07。 */
  id: string;
  name: string;
  icon: string;
  children: Menu[];
}

/** 一级 / 二级菜单结构（单一数据源）。 */
export const GROUPS: MenuGroup[] = [
  {
    id: 'M01', name: '工作台', icon: '◈',
    children: [
      { id: 'overview', label: '概览', icon: '▤', perm: null },
    ],
  },
  {
    id: 'M07', name: '系统管理', icon: '⚙',
    children: [
      { id: 'tenants', label: '租户管理', icon: '▣', perm: 'tenant:read' },
      { id: 'members', label: '成员管理', icon: '◉', perm: 'tenant:member:manage' },
      { id: 'departments', label: '部门管理', icon: '▤', perm: 'tenant:read' },
      { id: 'permissions', label: '角色与权限', icon: '◇', perm: null },
      { id: 'audit', label: '审计日志', icon: '▦', perm: 'audit:read' },
      { id: 'exports', label: '审计导出', icon: '↧', perm: 'audit:export' },
      { id: 'alerts', label: '安全告警', icon: '⚑', perm: 'audit:read' },
    ],
  },
  {
    // ADR-GOV/ORG/RET/ALERT/P1：今天新增的后端治理能力，统一归入治理域。
    id: 'M08', name: '治理与合规', icon: '⬡',
    children: [
      { id: 'policy-governance', label: '权限治理', icon: '◈', perm: 'tenant:read' },
      { id: 'org-governance', label: '组织层级', icon: '⬢', perm: 'tenant:read' },
      { id: 'retention', label: '留存归档', icon: '▧', perm: 'audit:read' },
      { id: 'alert-engineering', label: '告警与 SIEM', icon: '⚑', perm: 'audit:read' },
      { id: 'data-safety', label: '数据安全', icon: '⛨', perm: 'audit:read' },
      { id: 'delivery-sla', label: '投递与 SLA', icon: '⇄', perm: 'audit:read' },
    ],
  },
];

/** 扁平菜单，由 GROUPS 派生，供权限判定与路由解析复用。 */
export const MENUS: Menu[] = GROUPS.flatMap((g) => g.children);

export const DEFAULT_ROUTE = 'overview';

/** 权限判定：拥有 * 或显式列出即通过；perm 为 null 恒通过。 */
export function hasPermission(permission: string | null, granted: readonly string[]): boolean {
  if (permission === null) return true;
  return granted.includes('*') || granted.includes(permission);
}

/** 按权限过滤后的扁平菜单（保持原有对外行为）。 */
export function visibleMenus(granted: readonly string[]): Menu[] {
  return MENUS.filter((m) => hasPermission(m.perm, granted));
}

/** 按权限过滤后的分组：过滤掉没有可见二级项的一级分组，避免空组。 */
export function visibleGroups(granted: readonly string[]): MenuGroup[] {
  return GROUPS
    .map((g) => ({ ...g, children: g.children.filter((m) => hasPermission(m.perm, granted)) }))
    .filter((g) => g.children.length > 0);
}

/** 找到某路由所属的一级分组；未找到返回 null。 */
export function findGroup(route: string): MenuGroup | null {
  return GROUPS.find((g) => g.children.some((m) => m.id === route)) ?? null;
}

/** 面包屑：一级名称 / 二级名称；未找到返回 null。 */
export function breadcrumb(route: string): { group: string; leaf: string } | null {
  const g = findGroup(route);
  const leaf = g?.children.find((m) => m.id === route);
  return g && leaf ? { group: g.name, leaf: leaf.label } : null;
}

/** 所有分组路由的 id，用于完整性校验。 */
export function allGroupRoutes(): string[] {
  return GROUPS.flatMap((g) => g.children.map((m) => m.id));
}

/** 非法/无权路由回落到默认页，避免空白内容区。 */
export function resolveActive(route: string, granted: readonly string[]): string {
  const allowed = visibleMenus(granted);
  return allowed.some((m) => m.id === route) ? route : DEFAULT_ROUTE;
}

/** 读取 hash 路由；形如 #tenants -> tenants，空 -> overview。 */
export function currentHash(): string {
  return (window.location.hash || '#' + DEFAULT_ROUTE).slice(1) || DEFAULT_ROUTE;
}
