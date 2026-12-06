## Summary

<!-- What changes and why. -->

## Closes

<!-- Use a closing keyword, for example: closes #123 -->

## Validation

Run from the repository root:

- [ ] `pnpm install --frozen-lockfile`
- [ ] `pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts`
- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm build`
- [ ] `pnpm --dir apps/desktop build`
- [ ] `release-preflight.mjs` (see [CONTRIBUTING.md](../CONTRIBUTING.md))
- [ ] smrt pins still match if any were touched (see [AGENTS.md](../AGENTS.md))
- [ ] Docs updated if behavior or commands changed

## Drive-by fixes

<!-- Incidental fixes of ten lines or fewer, one per line. Write "None" if there are none. -->
