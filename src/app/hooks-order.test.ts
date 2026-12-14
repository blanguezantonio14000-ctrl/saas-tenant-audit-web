/**
 * App hooks 顺序回归（Node 原生 test runner，零新增依赖）。
 * 运行：npm test
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

test('所有 hook 调用都在未登录提前返回之前', () => {
  const guard = appSource.indexOf('if (!token) return <LoginScreen');
  assert.ok(guard > 0, 'App.tsx 应包含未登录提前返回');
  const before = appSource.slice(0, guard);
  const after = appSource.slice(guard);
  for (const hook of ['useState(', 'useEffect(', 'useCallback(', 'useHashRoute(']) {
    assert.ok(before.includes(hook), `${hook} 必须在提前返回前调用`);
    assert.ok(!after.includes(hook), `${hook} 不得出现在提前返回后`);
  }
});

test('展开状态随当前分组变化自动补齐', () => {
  assert.ok(appSource.includes('setOpenGroups((prev) => prev.includes(activeGroupId)'));
});
