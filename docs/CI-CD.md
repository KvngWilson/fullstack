# Continuous integration

- [ci.yaml](../.github/workflows/ci.yaml): backend dependency install, canonical test database preparation inside the coverage command, all Jest test categories, coverage artifact and gateway/server Docker builds.
- [frontend-ci.yml](../.github/workflows/frontend-ci.yml): source checks, frontend install, critical dependency audit, lint, coverage policy, build, bundle budget, Cypress critical tests, axe accessibility, Lighthouse, quality artifacts and client Docker build.

Both use Node 22. Backend CI runs for configured paths on main/develop; frontend and source gates run on pull requests and pushes to main/develop, and can be triggered manually. Update branch protection to replace retired workflow check names. A passing local syntax check does not establish production readiness.
