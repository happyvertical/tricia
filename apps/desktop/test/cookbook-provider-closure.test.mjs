import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { includeCookbookProviders, resolveCookbookManifests } from '../src/build-config.js';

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

test('the generated cookbook host registers every MVP recipe and its model providers', async (t) => {
  const { dependencies } = readJson(new URL('../package.json', import.meta.url));
  const exported = resolveCookbookManifests(desktop, import.meta.resolve);
  const scaffold = {
    dependencies: {
      '@happyvertical/smrt-commerce': dependencies['@happyvertical/smrt-commerce'],
      '@happyvertical/sql': dependencies['@happyvertical/sql'],
    },
  };
  const generated = includeCookbookProviders(scaffold, desktop, exported);
  assert.equal(
    generated.dependencies['@happyvertical/sql'],
    scaffold.dependencies['@happyvertical/sql'],
  );
  assert.throws(
    () =>
      includeCookbookProviders(
        scaffold,
        desktop,
        exported.filter((file) => readJson(file).packageName !== '@happyvertical/smrt-places'),
      ),
    /provider @happyvertical\/smrt-places must have a public manifest/,
  );
  const project = mkdtempSync(join(realpathSync(tmpdir()), 'tricia-cookbook-catalog-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  symlinkSync(join(desktop, 'node_modules'), join(project, 'node_modules'), 'junction');
  writeFileSync(join(project, 'package.json'), JSON.stringify(scaffold));
  const { readInstalledManifests } = await import('@happyvertical/smrt-svelte/cookbook/server');
  const baseline = await readInstalledManifests(project);
  assert.equal(
    baseline.some((manifest) => manifest.packageName === '@happyvertical/smrt-events'),
    false,
  );
  writeFileSync(join(project, 'package.json'), JSON.stringify(generated));
  const manifests = await readInstalledManifests(project);
  const byPackage = new Map(manifests.map((manifest) => [manifest.packageName, manifest]));
  const byRecipe = new Map(
    manifests.flatMap((manifest) =>
      (manifest.recipes ?? []).map((recipe) => [recipe.id, { manifest, recipe }]),
    ),
  );
  const requiredPackages = new Set();
  const recipes = new Set(mvpRecipes);
  const objects = new Set(manifests.flatMap((manifest) => Object.keys(manifest.objects ?? {})));
  const admitted = new Set(
    readJson(join(desktop, 'stock-orders/src/lib/stock/admitted-models.json')),
  );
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
    for (const ref of recipe.keeps ?? []) {
      assert.ok(objects.has(ref), `Missing kept model ${ref} for ${id}`);
      assert.ok(admitted.has(ref), `Stock and orders cannot mount kept model ${ref} for ${id}`);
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
    assert.equal(
      generated.dependencies[name],
      dependencies['@happyvertical/smrt-desktop'],
      `${name} registered cohort`,
    );
    assert.equal(manifest.packageVersion, dependencies[name], `${name} installed version`);
    for (const dependency of manifest.smrtDependencies ?? []) requiredPackages.add(dependency);
  }
});
