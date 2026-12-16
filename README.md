# 垣衡控制台 · 租户与审计前端

> 与 Rust 后端 [垣衡 YuanHeng · saas-tenant-audit-rs](https://github.com/blanguezantonio14000-ctrl/saas-tenant-audit-rs) 配套的管理控制台。
> 只做两件事：**管租户与权限**、**查审计与安全告警**。不含任何招聘、考试或其他业务页面。
> 英文说明见 [`README.en.md`](README.en.md)。

## 一、这是什么

从真实 SaaS 平台剥离出来的租户与审计管理界面（React 18 + TypeScript + Vite）。后端契约对齐垣衡 Rust 服务：`/api/v1/**` 下的租户、RBAC、审计事件、操作/安全日志、导出任务、安全告警接口。

它是一套**可直接运行的控制台骨架**，不是组件库。你可以：

- 直接部署，配上垣衡后端就能用；
- 或按你的业务改菜单、页面和文案，作为管理后台起点。

## 二、功能清单

| 模块 | 页面 | 能做什么 |
| --- | --- | --- |
| 工作台 | 概览 | 当前身份的租户上下文、角色、数据范围、已授予权限（只读） |
| 租户 | 租户管理 | 新建租户、暂停租户；暂停会触发后端全局鉴权 revision 递增 |
| 租户 | 成员管理 | 按租户列成员、添加用户 ID 为成员 |
| 租户 | 部门管理 | 新建部门（编码租户内唯一、父部门必须同租户） |
| 权限 | 角色与权限 | 角色 CRUD、权限勾选绑定、成员绑定角色、权限矩阵 CSV 导出、我的权限与服务端权限校验 |
| 审计 | 审计日志 | 审计事件 / 操作日志 / 安全日志三栏切换，按结果筛选、分页（上限 200） |
| 审计 | 审计导出 | 创建导出任务、按 ID 查询状态（objectKey / SHA-256） |
| 安全 | 安全告警 | 按状态/类型筛选、查看详情、ACK/RESOLVE/IGNORE 处置并留痕 |
| 治理与合规 | 权限治理 | 过度授权分析、权限边界 CRUD/停用、不可达策略判定 |
| 治理与合规 | 组织层级 | OU 树、物化路径、委派管理员判定、组织节点创建 |
| 治理与合规 | 留存归档 | 留存策略配置、合规报告、冷热分层计数、归档清单生成与投递标记 |
| 治理与合规 | 告警与 SIEM | 告警规则（静态/动态阈值）、通知通道、SIEM 出口清单 |
| 治理与合规 | 数据安全 | 写入前脱敏规则 CRUD、审计防护说明 |
| 治理与合规 | 投递与 SLA | 多目的地配置、fan-out 投递、outbox 状态、权限生效 SLA 与 ACK 上报 |

## 三、设计边界（安全相关）

- **浏览器不持有内部服务令牌**：`X-Internal-Token` 由网关注入，前端只经网关访问 `/api/v1`，靠会话 Cookie 维持登录。
- **治理端点镜像**：后端为留存/告警/脱敏/投递/SLA 等治理能力提供了 `/api/v1` 镜像（与 `/internal/v1` 共用同一鉴权中间件），前端无需也不得直连 `/internal/v1`。
- **权限由服务端判定**：前端的 `permissions` 只做入口显示与按钮控制，真正的鉴权在服务端；`hasPermission()` 是纯函数，便于单测。
- **审计查询强制租户过滤**：前端始终带 `tenantId`；后端不接受任意 ES DSL，并有 90 天跨度、200 条分页上限。
- **UTC 时间口径**：后端时间统一 UTC，界面按本地时区展示，原值保留在 `title` 便于排障。
- **凭据不进仓库**：`.gitignore` 排除所有 `.env*` 本地文件；示例配置请只用占位符。

## 四、目录结构

```
src/
  api.ts                  # 统一 API 客户端 + DTO + 端点（租户/RBAC/审计/告警）
  auth.ts                 # 会话接入（登录、恢复、清理、退出）
  components.tsx          # 通用 UI：表格/弹窗/徽章/时间/错误条
  pages.tsx               # 租户/成员/部门/审计/导出页面
  pages/RolesAdmin.tsx    # 角色与权限管理
  pages/AlertsAdmin.tsx   # 安全告警与处置
  pages/Governance.tsx    # 治理与合规 6 页（权限/组织/留存/告警SIEM/数据安全/投递SLA）
  app/routes.ts           # 菜单与路由纯函数（无 React 依赖，可单测）
  app/LoginScreen.tsx     # 登录页
  shared/hooks/           # useHashRoute / useLoad
  shared/ui/ErrorBoundary.tsx
  styles/tokens.css       # 设计令牌
```

## 五、本地运行

```bash
npm install
cp .env.example .env      # 按需配置 VITE_GATEWAY_URL / VITE_BASE
npm run dev
```

验证：

```bash
npm test          # routes / hooks 纯函数单测
npm run typecheck
npm run build
```

需要后端：垣衡 Rust 服务（或实现相同 `/api/v1` 契约的服务）。前端本身不含 mock 后端。

## 六、接入你自己的后端

`src/api.ts` 里的 `api` 对象集中了所有端点，`request<T>()` 统一处理 `ApiEnvelope` 响应与错误码。你只需：

1. 让后端返回统一响应结构 `{ code, message, data, requestId, traceId, timestamp }`，成功 `code === 'OK'`；
2. 实现 `api` 对象列出的端点（路径见 `src/api.ts`）；
3. 按你的认证方式调整 `src/auth.ts` 与 `request()` 中的凭据携带逻辑。

前端不假设任何具体认证厂商；示例用的是本地会话，换成 OIDC / JWT 只改 `auth.ts`。

## 七、欢迎带着你的管理场景来提需求 🐾

这套界面来自真实多租户 SaaS，但不同团队的控制台差异很大。非常欢迎**具体业务场景驱动**的修改需求：

- 租户模型：需要组织树、项目组、外部协作者等更多层级？
- 权限模型：要 ABAC、行级/字段级权限，或接现有权限系统？
- 审计合规：等保/GDPR/行业监管的字段、留存、脱敏、导出格式？
- 界面形态：换 UI 框架、加暗色主题、国际化、无障碍？
- 集成方式：换成 SDK 嵌入、接别的网关、加单点登录？
- 你觉得别扭的任何交互或 API 设计。

**参与方式**：提 Issue 请写清场景、当前行为、期望行为；功能需求标注 `enhancement`。提 PR 请先跑 `npm test`、`npm run typecheck`、`npm run build`，较大改动建议先开 Issue 讨论。安全问题请用 GitHub Security Advisories 私下报告，不要把真实凭据、生产数据、内部网络信息写进公开 Issue。

## 八、许可证

MIT，见 `LICENSE`。配套后端见 [saas-tenant-audit-rs](https://github.com/blanguezantonio14000-ctrl/saas-tenant-audit-rs)。
