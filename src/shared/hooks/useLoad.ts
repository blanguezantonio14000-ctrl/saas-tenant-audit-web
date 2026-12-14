import { useCallback, useEffect, useState } from 'react';

/**
 * 统一的异步加载状态机：loading / data / error / reload。
 *
 * 从 pages.tsx 内部抽出为共享 hook。关键约定：
 *   - alive 标记防止组件卸载后 setState（原实现已具备，保留）；
 *   - deps 变化或 reload() 触发重新加载；
 *   - loader 引用不进依赖数组，由调用方通过 deps 显式声明，避免每次渲染重复请求。
 */
export function useLoad<T>(loader: () => Promise<T>, deps: readonly unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [seq, setSeq] = useState(0);

  const reload = useCallback(() => setSeq((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    loader().then(
      (v) => { if (alive) { setData(v); setLoading(false); } },
      (e) => { if (alive) { setError(e); setLoading(false); } },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, seq]);

  return { data, error, loading, reload };
}
