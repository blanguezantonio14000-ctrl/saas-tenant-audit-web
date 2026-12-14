import { useEffect, useState } from 'react';

/** 订阅 hashchange，返回当前 hash 路由片段（不含 #）。 */
export function useHashRoute(read: () => string): string {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [read]);
  return route;
}
