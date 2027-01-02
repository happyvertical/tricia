import type { EngineCatalog } from '@happyvertical/smrt-core/cookbook/engine';

export { buildNav, navItemId } from '@happyvertical/smrt-core/cookbook/engine';

const QUALIFIED = /^@[^/]+\/(?:smrt-)?([^:]+):(.+)$/;
export function modelParts(
  catalog: EngineCatalog,
  qualified: string,
): { packageId: string; name: string } {
  const known = catalog.models.find((m) => m.id === qualified);
  if (known) return { packageId: known.packageId, name: known.name };
  const match = QUALIFIED.exec(qualified);
  return match
    ? { packageId: match[1], name: match[2] }
    : { packageId: 'unknown', name: qualified };
}
export const humanize = (name: string): string =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
