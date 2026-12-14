# YuanHeng Console · Tenant & Audit Frontend

> The admin console paired with the Rust backend [YuanHeng · saas-tenant-audit-rs](https://github.com/blanguezantonio14000-ctrl/saas-tenant-audit-rs).
> It does two things only: **manage tenants and permissions**, **search audit logs and security alerts**. No recruiting, exam, or other business pages.
> 中文说明见 [`README.md`](README.md).

## 1. What it is

An admin console extracted from a real multi-tenant SaaS platform (React 18 + TypeScript + Vite). Its API contract matches the YuanHeng Rust services: tenants, RBAC, audit events, operation/security logs, export tasks, and security alerts under `/api/v1/**`.

It is a **runnable console skeleton**, not a component library. You can:

- Deploy it as-is with the YuanHeng backend; or
- Adapt menus, pages, and copy as a starting point for your own admin console.

## 2. Feature list

| Module | Page | What it does |
| --- | --- | --- |
| Workspace | Overview | Current identity's tenant context, roles, data scope, granted permissions (read-only) |
| Tenant | Tenants | Create and suspend tenants; suspension bumps the backend's global authorization revision |
| Tenant | Members | List members of a tenant, add a user ID as member |
| Tenant | Departments | Create departments (code unique within tenant, parent must be in the same tenant) |
| Permissions | Roles & permissions | Role CRUD, permission binding, member-role binding, CSV permission-matrix export, my permissions and server-side permission check |
| Audit | Audit logs | Switch between audit events / operation logs / security logs, filter by result, paginate (cap 200) |
| Audit | Exports | Create an export task and query status by ID (objectKey / SHA-256) |
| Security | Security alerts | Filter by status/type, view details, ACK/RESOLVE/IGNORE with an audit trail |

## 3. Design boundaries (security)

- **No internal service token in the browser**: `X-Internal-Token` is injected by the gateway; the frontend reaches `/api/v1` only through the gateway and keeps the session in a cookie.
- **Authorization is server-side**: the frontend's `permissions` only controls menu/button visibility; real checks happen on the server. `hasPermission()` is a pure function for easy testing.
- **Tenant filtering is mandatory for audit queries**: the frontend always sends `tenantId`; the backend rejects arbitrary ES DSL and enforces a 90-day range and 200-row page cap.
- **UTC time convention**: backend timestamps are UTC; the UI formats to local time and keeps the raw value in `title` for troubleshooting.
- **No credentials in the repo**: `.gitignore` excludes all local `.env*` files; sample config uses placeholders only.

## 4. Structure

```
src/
  api.ts                  # API client + DTOs + endpoints (tenant/RBAC/audit/alerts)
  auth.ts                 # Session integration (login, restore, clear, logout)
  components.tsx          # Shared UI: table/modal/badge/time/error banner
  pages.tsx               # Tenant/member/department/audit/export pages
  pages/RolesAdmin.tsx    # Roles and permissions
  pages/AlertsAdmin.tsx   # Security alerts and handling
  app/routes.ts           # Menu and routing pure functions (no React, testable)
  app/LoginScreen.tsx     # Login page
  shared/hooks/           # useHashRoute / useLoad
  shared/ui/ErrorBoundary.tsx
  styles/tokens.css       # Design tokens
```

## 5. Run locally

```bash
npm install
cp .env.example .env      # optionally set VITE_GATEWAY_URL / VITE_BASE
npm run dev
```

Verification:

```bash
npm test          # pure-function tests for routes / hooks
npm run typecheck
npm run build
```

A backend is required: the YuanHeng Rust services (or any service implementing the same `/api/v1` contract). No mock backend is bundled.

## 6. Integrate with your own backend

The `api` object in `src/api.ts` centralizes all endpoints, and `request<T>()` handles the `ApiEnvelope` response and error codes. To integrate:

1. Return the unified envelope `{ code, message, data, requestId, traceId, timestamp }` with `code === 'OK'` on success;
2. Implement the endpoints listed in the `api` object (paths are in `src/api.ts`);
3. Adjust credentials in `src/auth.ts` and `request()` for your auth scheme.

The frontend assumes no specific identity vendor; the sample uses a local session. Switching to OIDC / JWT means changing only `auth.ts`.

## 7. Bring your admin scenario — change requests welcome 🐾

This UI came from a real multi-tenant SaaS, but admin consoles vary widely. We strongly welcome **change requests driven by concrete scenarios**:

- Tenant model: do you need org trees, project groups, or external collaborators?
- Permission model: ABAC, row/field-level permissions, or integration with an existing system?
- Audit compliance: field requirements, retention, masking, or export formats from regulations?
- UI: another component framework, dark theme, i18n, accessibility?
- Integration: SDK embedding, a different gateway, or single sign-on?
- Any interaction or API design that felt awkward.

**How to contribute**: for Issues, describe the scenario, current behavior, and expected behavior; mark feature requests `enhancement`. For PRs, pass `npm test`, `npm run typecheck`, and `npm run build` first; discuss large changes in an Issue before implementing. Report security issues privately via GitHub Security Advisories — never put real credentials, production data, or internal network information into public Issues.

## 8. License

MIT. See `LICENSE`. Paired backend: [saas-tenant-audit-rs](https://github.com/blanguezantonio14000-ctrl/saas-tenant-audit-rs).
