import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveCookbookManifests } from '../src/build-config.js';

const desktop = fileURLToPath(new URL('../', import.meta.url));
const readJson = (source) => JSON.parse(readFileSync(source, 'utf8'));

// All recipes used by the supported Planner library and Stock and orders.
// Fresh needs no recipes. Follow manifest dependencies as the SMRT CLI does,
// including providers such as Places that contribute no selected recipe.
const mvpRecipes = [
  'commerce.agreements',
  'commerce.customers',
  'commerce.estimates',
  'commerce.historical-sales',
  'commerce.invoicing',
  'commerce.leases',
  'commerce.market-stock',
  'commerce.purchase-stock',
  'commerce.purchases',
  'commerce.sales',
  'commerce.vendors',
  'commerce.wholesale',
  'events.calendar',
  'expenses.tracking',
  'inventory.stock',
  'ledgers.bookkeeping',
  'products.ingredients',
  'products.simple',
  'profiles.identity',
  'projects.tracker',
  'reports.runtime',
  'timesheets.time-entries',
];

test('the frozen desktop package exposes every MVP recipe and its model providers', () => {
  const { dependencies } = readJson(new URL('../package.json', import.meta.url));
  const manifests = resolveCookbookManifests(desktop, import.meta.resolve).map(readJson);
  const byPackage = new Map(manifests.map((manifest) => [manifest.packageName, manifest]));
  const byRecipe = new Map(
    manifests.flatMap((manifest) =>
      (manifest.recipes ?? []).map((recipe) => [recipe.id, { manifest, recipe }]),
    ),
  );
  const requiredPackages = new Set();
  const recipes = new Set(mvpRecipes);
  const objects = new Set(manifests.flatMap((manifest) => Object.keys(manifest.objects ?? {})));
  for (const id of recipes) {
    const entry = byRecipe.get(id);
    assert.ok(entry, `Missing packaged recipe ${id}`);
    const { manifest, recipe } = entry;
    requiredPackages.add(manifest.packageName);
    for (const required of [...(recipe.requires ?? []), ...(recipe.requiresAny ?? []).flat()]) {
      recipes.add(required);
    }
    for (const ref of recipe.models ?? []) {
      assert.ok(objects.has(ref), `Missing model ${ref} for ${id}`);
    }
  }
  for (const ref of [
    '@happyvertical/smrt-commerce:ProductionOrder',
    '@happyvertical/smrt-products:Sku',
  ]) {
    assert.ok(objects.has(ref), `Missing packaged cookbook feature ${ref}`);
  }
  for (const name of requiredPackages) {
    const manifest = byPackage.get(name);
    assert.ok(manifest, `Missing public manifest for provider ${name}`);
    assert.equal(dependencies[name], dependencies['@happyvertical/smrt-desktop'], `${name} cohort`);
    assert.equal(manifest.packageVersion, dependencies[name], `${name} installed version`);
    for (const dependency of manifest.smrtDependencies ?? []) requiredPackages.add(dependency);
  }
});
