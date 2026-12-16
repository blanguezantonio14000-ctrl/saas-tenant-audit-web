/**
 * app/routes.ts 单元测试（Node 原生 test runner + 类型剥离，零新增依赖）。
 * 运行：npm test
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MENUS, GROUPS, DEFAULT_ROUTE, hasPermission, visibleMenus, visibleGroups,
  findGroup, breadcrumb, allGroupRoutes, resolveActive,
} from './routes.ts';

test('菜单包含所有预期页面且标识唯一', () => {
  const ids = MENUS.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length, '菜单 id 不得重复');
  for (const expected of ['overview', 'tenants', 'members', 'audit', 'exports']) {
    assert.ok(ids.includes(expected), `缺少菜单 ${expected}`);
  }
});

test('hasPermission: null 恒通过，* 通配，精确匹配', () => {
  assert.equal(hasPermission(null, []), true);
  assert.equal(hasPermission('tenant:read', ['*']), true);
  assert.equal(hasPermission('tenant:read', ['tenant:read']), true);
  assert.equal(hasPermission('tenant:read', ['tenant:write']), false);
});

test('visibleMenus 按权限过滤', () => {
  const all = visibleMenus(['*']);
  assert.equal(all.length, MENUS.length);
  const limited = visibleMenus([]);
  assert.ok(limited.every((m) => m.perm === null), '无权限时只剩公开菜单');
  assert.ok(!limited.some((m) => m.id === 'tenants'));
});

test('resolveActive: 合法路由保留，非法/无权回落默认页', () => {
  assert.equal(resolveActive('overview', []), 'overview');
  assert.equal(resolveActive('tenants', ['tenant:read']), 'tenants');
  assert.equal(resolveActive('tenants', []), DEFAULT_ROUTE);
  assert.equal(resolveActive('no-such-page', ['*']), DEFAULT_ROUTE);
});

// ---------------------------------------------------------------- V1.0 菜单信息架构

test('分组菜单覆盖全部旧入口，一个不丢、无重复', () => {
  const grouped = allGroupRoutes();
  assert.equal(new Set(grouped).size, grouped.length, '分组内不得有重复路由');
  assert.equal(grouped.length, MENUS.length, '分组路由数应与扁平菜单一致');
  for (const m of MENUS) {
    assert.ok(grouped.includes(m.id), `分组菜单缺少旧入口 ${m.id}`);
  }
});

test('一级分组标识稳定且对应文档 M01/M07/M08', () => {
  const ids = GROUPS.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, '一级分组 id 应唯一');
  // M08 为治理与合规域（ADR-GOV/ORG/RET/ALERT/P1 配套前端）
  assert.deepEqual(ids, ['M01', 'M07', 'M08'], '工作台(M01)、系统管理(M07)、治理与合规(M08)');
});

test('治理与合规 6 个入口存在且归属 M08', () => {
  const governanceRoutes = [
    'policy-governance', 'org-governance', 'retention',
    'alert-engineering', 'data-safety', 'delivery-sla',
  ];
  for (const id of governanceRoutes) {
    const g = findGroup(id);
    assert.ok(g, `${id} 应能反查到分组`);
    assert.equal(g!.id, 'M08', `${id} 应归属治理与合规域`);
  }
  assert.deepEqual(GROUPS.find((g) => g.id === 'M08')!.children.map((m) => m.id), governanceRoutes);
});

test('每个路由都能反查到唯一分组，面包屑正确', () => {
  for (const m of MENUS) {
    const g = findGroup(m.id);
    assert.ok(g, `路由 ${m.id} 应有分组`);
    const crumb = breadcrumb(m.id);
    assert.deepEqual(crumb, { group: g!.name, leaf: m.label });
  }
  assert.equal(breadcrumb('no-such-page'), null);
});

test('visibleGroups 按权限过滤且不留空组', () => {
  const all = visibleGroups(['*']);
  assert.equal(all.length, GROUPS.length, '全权限时所有分组可见');
  for (const g of all) assert.ok(g.children.length > 0, '不应出现空分组');

  const limited = visibleGroups([]);
  assert.ok(limited.length > 0, '无权限时仍应有公开分组');
  for (const g of limited) {
    assert.ok(g.children.length > 0, '过滤后不应残留空组');
    assert.ok(g.children.every((m) => m.perm === null));
  }
  // 系统管理组仅剩公开项（permissions 本就是公开菜单），不会出现租户/审计等受限项
  const m07 = limited.find((g) => g.id === 'M07');
  assert.ok(m07, 'M07 应保留公开项 permissions');
  assert.deepEqual(m07!.children.map((m) => m.id), ['permissions']);
});

test('P0-5 安全告警入口存在且归属 M07 系统管理', () => {
  const ids = MENUS.map((m) => m.id);
  assert.ok(ids.includes('alerts'), '缺少安全告警菜单');
  const group = findGroup('alerts');
  assert.ok(group, 'alerts 应能反查到分组');
  assert.equal(group!.id, 'M07');
  assert.equal(breadcrumb('alerts')!.leaf, '安全告警');
});
