# Backend Architecture

This document describes the current runtime structure of the backend and its adjacent services.

## Runtime topology

- [server/src/index.js](../server/src/index.js) starts the API server.
- [server/src/setup.js](../server/src/setup.js) bootstraps Redis, Bull queues, RabbitMQ fallback transport, and WebSocket.
- [server/src/app.js](../server/src/app.js) creates the main Express app.
- [server/src/admin-app.js](../server/src/admin-app.js) creates the admin SSR app.
- [server/src/worker.js](../server/src/worker.js) processes background jobs.
- [nginx/proxy.conf](../nginx/proxy.conf) routes HTTP and websocket traffic.

## Request flow

1. Nginx forwards browser and API traffic to the correct upstream.
2. Express applies security, session, CORS, metrics, and request-context middleware.
3. Routes dispatch to domain controllers and services.
4. Domain services use repositories and the shared event bus.
5. Background work is handled by Bull queues or the worker process.

## Realtime flow

1. Socket.IO is attached to the HTTP server during bootstrap.
2. Authenticated clients connect using validated access-token cookies; guest socket access is disabled.
3. Sockets join their own user room; order and admin room subscriptions require server-side authorization.
4. Order domain events are emitted to the relevant websocket rooms.
5. The React client listens for updates through the global websocket provider.

## Data and infra

- PostgreSQL stores orders, users, events, sessions, and reporting data.
- Redis stores sessions, CSRF tokens, cache entries, token blacklists, and websocket adapter state.
- Bull handles retryable background jobs.
- RabbitMQ is used when configured; otherwise the in-memory event bus is used.

## Key backend domains

- Identity: authentication, sessions, authorization
- Catalog: products, categories, inventory
- Ordering: carts, checkout, order lifecycle
- Payment: payment initiation, callbacks, webhooks
- Shipping: shipment updates and tracking
- Vendor: onboarding and scoped operational APIs; payout execution and commission processing remain outstanding.
- Shared: common events, errors, and utilities

## Auth and security

- Browser auth uses httpOnly cookies.
- CSRF protects state-changing API requests.
- Role and permission checks are enforced in middleware and service layers.
- WebSocket auth reuses the existing authenticated cookie flow.

## Documentation map

- [DEVELOPMENT.md](DEVELOPMENT.md)
- [WEBSOCKET_ARCHITECTURE.md](WEBSOCKET_ARCHITECTURE.md)
- [SCHEMA.md](SCHEMA.md)
- [endpoints.md](endpoints.md)

## Control-flow diagrams


This document maps runtime control flow for the current codebase from ingress to domain execution, including admin subdomain SSR, auth gates, and operational controls.

## 1) System Control Topology

```mermaid
flowchart LR
  C[Client Browser / API Consumer] --> N[nginx reverse proxy nginx/proxy.conf]
  N --> A[Express App server/src/app.js]

  A --> M[Core Middleware Chain helmet • cors • request context • metrics • morgan]
  A --> S[Session Layer express-session + RedisStore]
  A --> VH[vhost Router admin.localhost / admin.*]

  VH --> AD[Admin Sub-App SSR routes + EJS views]
  A --> API[Main API Router /api/v1/*]

  API --> D1[Identity]
  API --> D2[Catalog]
  API --> D3[Ordering/Payments]
  API --> D4[Vendor]
  API --> D5[Wishlist/Platform]
  API --> D6[Admin API /api/v1/admin/*]

  D1 --> DB[(PostgreSQL)]
  D2 --> DB
  D3 --> DB
  D4 --> DB
  D5 --> DB
  D6 --> DB

  S --> R[(Redis)]
  A --> O[Observability /health* + /metrics]
```

## 2) Request Control Path (API)

```mermaid
flowchart TD
  RQ[Incoming HTTP Request] --> SEC[Security Middleware helmet policies]
  SEC --> CORS[CORS evaluation allowed origin/credentials]
  CORS --> CTX[Correlation + timing context]
  CTX --> MET[Metrics middleware request counters & latency]
  MET --> BODY[Body parsing / cookies]

  BODY --> AUTHN{Auth present? JWT or session}
  AUTHN -->|No| ROUTE[Route handler (public path)]
  AUTHN -->|Yes| USER[req.user attached]

  USER --> AUTHZ{Route requires auth/role/permission?}
  AUTHZ -->|No| ROUTE
  AUTHZ -->|Yes| ENFORCE[requireAuth / domain permission checks]

  ENFORCE --> CTRL[Controller]
  ROUTE --> CTRL
  CTRL --> SRV[Service / Domain policy]
  SRV --> REPO[Repository / SQL]
  REPO --> DB[(PostgreSQL)]
  DB --> RESP[HTTP Response]

  RESP --> OBS[Finish hook error count + duration histogram]
```

## 3) Admin Portal Control Flow (Subdomain + SSR)

```mermaid
sequenceDiagram
  participant U as Admin User
  participant N as nginx
  participant APP as Express app
  participant V as vhost(admin.localhost)
  participant ADM as adminApp routes
  participant SSR as /api/v1/admin/ssr/*
  participant AUTH as AdminAuthService
  participant DB as PostgreSQL

  U->>N: GET https://admin.<host>/dashboard
  N->>APP: Forward request with Host header
  APP->>V: Host match (admin.localhost/admin.*)
  V->>ADM: Route to admin sub-app
  ADM->>AUTH: validate auth + permission
  AUTH->>DB: role/permission lookup
  DB-->>AUTH: access result

  alt Authorized
    ADM-->>U: SSR HTML (EJS admin view)
    U->>SSR: GET /api/v1/admin/ssr/ui-config
    SSR->>AUTH: employee permission resolution
    AUTH->>DB: fetch permission graph
    DB-->>SSR: permission set
    SSR-->>U: hydration/config JSON
  else Unauthorized
    ADM-->>U: 401/403 (deny)
  end
```

## 4) Operational Control Loop (Jobs, Health, Metrics)

```mermaid
flowchart LR
  OP[Operator / SRE] --> J[/api/v1/admin/jobs/*]
  J --> RA[requireAuth + role gate\nroot/super_admin]
  RA --> JS[JobScheduler / Job Controllers]
  JS --> EXT[External providers\n(e.g., exchange rates)]
  JS --> DB[(PostgreSQL)]

  APP[Express runtime] --> H[/health /health/ready /health/live]
  APP --> MX[/metrics]
  MX --> MON[Prometheus/Grafana or monitor]

  DB --> HEALTH[Health checks & readiness signals]
  RED[(Redis)] --> HEALTH
```

## Source Anchors

- Entry and middleware orchestration: `server/src/app.js`
- Server bootstrap: `server/src/index.js`
- Admin vhost SSR router: `server/api/routes/admin/index.js`
- Admin SSR API routes: `server/api/routes/v1/admin/ssr.js`
- Admin SSR control logic: `server/api/controllers/v1/admin/ssr.js`
- Session control: `server/config/session.js`
- Security + CORS policy: `server/config/security.js`
- Auth middleware behavior: `server/api/middleware/auth.js`
- Metrics middleware and endpoint: `server/api/middleware/metrics.js`
- Reverse proxy ingress: `nginx/proxy.conf`
