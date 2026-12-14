import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** 自定义降级视图；不传则使用内置的企业级错误页。 */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 应用级错误边界：捕获渲染期异常，避免整页白屏。
 *
 * 为什么放在 shared/ui：两个前端都需要；控制台无此组件时任一页面抛错即白屏，
 * 是审查中发现的可用性缺口。错误对象与堆栈展示在开发环境可见，生产只展示摘要。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 生产环境可在此接入前端日志上报；此处保留 console 以便排障。
    console.error('[ErrorBoundary] 渲染异常:', error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);

    const isDev = import.meta.env.DEV;
    return (
      <div className="fatal-error" role="alert">
        <div className="fatal-error-card">
          <div className="fatal-error-icon">!</div>
          <h2>页面暂时无法加载</h2>
          <p>界面遇到异常，可尝试重新加载。若持续出现，请把下方信息提供给管理员。</p>
          {isDev && <pre>{error.message}{'\n'}{error.stack}</pre>}
          <div className="fatal-error-actions">
            <button className="btn btn-primary" onClick={this.reset}>重试</button>
            <button className="btn btn-ghost" onClick={() => window.location.reload()}>刷新页面</button>
          </div>
        </div>
      </div>
    );
  }
}
