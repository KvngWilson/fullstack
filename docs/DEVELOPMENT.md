# Development and integration

See the [root README](../README.md), [Compose topology](COMPOSE.md), [backend architecture](BACKEND_ARCHITECTURE.md), [release controls](STABILIZATION-RELEASE.md) and [WebSocket architecture](WEBSOCKET_ARCHITECTURE.md). Use Node 22 and `npm ci` in both workspaces. Apply canonical migrations to disposable or backed-up databases.

Runtime bootstrap starts Redis, Bull, the event transport and Socket.IO. React global providers mount the authenticated socket client. Order domain events reach the order subscriber, which delivers browser updates and queues customer email. Verify Nginx upgrade headers, access-token cookies, server-side room authorization and subscriber registration when troubleshooting. Guest sockets are disabled.

Use the active v1 route composition and [OpenAPI specification](../server/swagger.yml) when integrating features. Reviews, full analytics, commission and provider-backed payouts require future implementation; do not mount retired feature routes.

Run `bash scripts/verify-source.sh`, then full backend tests and frontend lint/build/test with dependencies and test services installed. See [CI-CD.md](CI-CD.md).
