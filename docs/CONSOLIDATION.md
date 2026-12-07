# Consolidation decisions

## Backend

The unmounted feature router and its legacy controllers used an absent auth middleware path. Their disconnected review, analytics, commission and vendor-onboarding services are retired; recover useful business rules from the pre-consolidation revision when implementing phases 14, 22 and 25. The review repository and analytics entity remain as future implementation candidates, not mounted features. The v1 vendor controller, `application/vendor/updateOnboarding.js`, validated onboarding policy and employee onboarding service remain active.

`infrastructure/cache/CacheManager.js`, `api/decorators/caching.js`, `ShippingCacheClient.js`, the active queue runtime and request-context/metrics middleware remain the canonical paths. Removed cache wrappers, obsolete queue initialization, traditional auth route, profiling middleware and repository barrel were not referenced by detected application/test imports. No new feature functionality is implied by their deletion.

Keep the EJS admin portal until React parity is demonstrated. Keep historical migrations unchanged. See the pre-consolidation Git revision for retired code; no external/manual use can be ruled out by static analysis.

## Database

Use `npm run migrate:initial` for fresh databases, `npm run migrate` for pending migrations and `npm run migrate:audit` for inventory. The incompatible standalone runner and independent test schemas are removed. Canonical test setup remains `npm run test:db:prepare`. Existing numbered and archived migrations remain unchanged. `data/seed.sql` is destructive and must only be used manually on disposable databases.

Development hash utility moved to `server/scripts/dev/generate-hash.js`; plaintext is required on stdin, not a default password or command argument.

## Frontend

Removed unreferenced types, hooks and generic helper modules. Focused utility folders named in the lint policy remain. Keep public service import paths stable for callers and Jest mocks; five forwarding facades now reference the canonical endpoint functions directly. Other facades retain explicit defaults or contracts pending a full frontend test run. Vendor page wrappers remain.

## Dependencies and styling

Removed the unused legacy `socket.io-redis` direct dependency and regenerated the backend lockfile using npm offline. Retained `@socket.io/redis-adapter`, which is active. Tailwind configuration and shared design tokens are retained until build and visual parity can be verified; deleting them without a complete production build is not justified.
