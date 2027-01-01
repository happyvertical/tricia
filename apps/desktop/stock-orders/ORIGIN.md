# Stock and orders compatibility

This directory keeps existing Tricia installations editable after SMRT retired
its runtime-composed Cookbook host. The launcher selects it only for an existing
Stock and orders profile. Keep the `@tricia/cookbook` package identity, the
`stock-market` native profile, the user's `cookbook-runtime` database and
its model change journal intact. Fresh installations use the [builder](../builder/ORIGIN.md).

The starting point was [SMRT v0.81.7](https://github.com/happyvertical/smrt/tree/2bedd31c44577a47ed12016af88b01975d6486d7/packages)
under the [upstream MIT license](../builder/LICENSE).

- The SvelteKit app and assets came from the published
  `@happyvertical/smrt-cli@0.81.7` template in `dist/templates/cookbook`.
- `src/lib/stock` adapts `packages/template-sveltekit/host` for Tricia.
  The files in `editor` came from `packages/core/src`, mainly its Cookbook
  editor, model change journal, field permissions and model projections.
- `admitted-models.json` records the model identities exposed by the previous
  build. Review any changes to it against existing permissions. Installing a
  new provider must never automatically publish routes for its models.

[The desktop build](../build.mjs) stages this source with the frozen desktop
dependencies and the Stock and orders recipe. Generation runs in a temporary
directory. The packaged server uses its compiled composition, without a
runtime recipe file or a checkout of SMRT. See the [desktop guide](../README.md)
for the upgrade rehearsal.
