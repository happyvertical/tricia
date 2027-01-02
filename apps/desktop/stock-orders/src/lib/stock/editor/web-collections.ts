import { isFrameworkBaseClass } from '@happyvertical/smrt-core';
import {
  type ApiMethodExposure,
  CRUD_OPERATIONS,
  createManifestClassNamePredicate,
  isCrudOperation,
  resolveApiMethodExposure,
  type WireabilityOptions,
} from '@happyvertical/smrt-core/generators/custom-action';
import { modelReplacements } from '@happyvertical/smrt-core/manifest';
import type {
  FieldDefinition,
  FieldUIHints,
  MethodDefinition,
  SmartObjectDefinition,
  SmartObjectManifest,
} from '@happyvertical/smrt-core/scanner/types';
import {
  enumValueLabelMessageKey,
  fieldDescriptionMessageKey,
  fieldLabelMessageKey,
  isFieldUIFormat,
  isFieldUIWidget,
  isRelationshipRole,
} from '@happyvertical/smrt-core/ui-metadata';
import { apiWritableAllowlist, isProtectedField } from './field-write-policy.js';

/**
 * Check if an object definition represents a SmrtCollection class.
 * Collection classes share route paths with their item class (via inherited `collection` field),
 * so generating routes for both would cause file collisions.
 */
function isCollectionClass(objectDef: SmartObjectDefinition): boolean {
  return objectDef.extends === 'SmrtCollection' || !!objectDef.extendsTypeArg;
}

/**
 * Resolve the list of standard CRUD actions exposed by the API for a given
 * apiConfig. Single source of truth for both the route generator and the
 * cli↔api coherence lint.
 */
export function resolveStandardCrudActions(apiConfig: unknown): string[] {
  if (apiConfig === false) return [];
  if (apiConfig === true || apiConfig === undefined) {
    return [...CRUD_OPERATIONS];
  }
  if (typeof apiConfig !== 'object' || apiConfig === null) {
    return [...CRUD_OPERATIONS];
  }

  const config = apiConfig as { include?: string[]; exclude?: string[] };
  let crud: string[] = Array.isArray(config.include)
    ? config.include.filter((a) => isCrudOperation(a))
    : [...CRUD_OPERATIONS];
  if (Array.isArray(config.exclude)) {
    const exclude = config.exclude;
    crud = crud.filter((a) => !exclude.includes(a));
  }
  return crud;
}

/**
 * Partition an object's custom (non-CRUD) methods into the ones the API
 * exposes and the ones it withholds, with a reason for each rejection.
 *
 * The ONE place route generation, `resolveApiActionSet`, and the knowledge
 * artifact's API projection agree, by all three reading
 * {@link resolveApiMethodExposure}. Before #2686 each re-derived a subset and
 * could disagree — most damagingly, a gate applied only to the coherence
 * resolver would report a method unreachable while the emitter next door still
 * wrote its route file.
 */
export function resolveApiCustomActions(
  objectDef: SmartObjectDefinition,
  manifest: SmartObjectManifest | undefined,
  objectIsCollectionClass: boolean,
  wireability: WireabilityOptions = {},
): {
  exposed: Array<[string, MethodDefinition]>;
  rejected: Array<[string, ApiMethodExposure]>;
} {
  if (
    objectIsCollectionClass &&
    manifest &&
    resolveCollectionItemObject(manifest, objectDef)?.decoratorConfig?.abstract === true
  ) {
    return { exposed: [], rejected: [] };
  }
  const apiConfig = objectDef.decoratorConfig?.api;
  const isModelClassName =
    wireability.isModelClassName ?? createManifestClassNamePredicate(manifest);
  const exposed: Array<[string, MethodDefinition]> = [];
  const rejected: Array<[string, ApiMethodExposure]> = [];

  for (const [name, method] of Object.entries(objectDef.methods || {})) {
    const decision = resolveApiMethodExposure({
      actionName: name,
      method,
      apiConfig,
      isCollectionClass: objectIsCollectionClass,
      ...(isModelClassName ? { isModelClassName } : {}),
    });
    if (decision.exposed) {
      exposed.push([name, method]);
      continue;
    }
    // CRUD reservation and non-public methods are not "rejections" worth
    // reporting: neither was ever a candidate custom action, and listing every
    // private helper would bury the rejections a developer can act on.
    if (decision.code === 'crud-reserved' || decision.code === 'not-public') {
      continue;
    }
    rejected.push([name, decision]);
  }

  return { exposed, rejected };
}

/**
 * Compute the set of action names (standard CRUD + custom methods) that the
 * API exposes for a given object definition. This is the same resolution used
 * to drive route generation, exposed so coherence checks (e.g. CLI vs API)
 * can ask "what does the API expose?" without re-implementing the logic.
 *
 * Pass a class inventory: without one the wire-ability heuristic cannot tell a
 * model class from an options interface and therefore accepts both, so the
 * caller silently disagrees with the emitters on the LARGEST group of withheld
 * methods (see `WireabilityOptions.isModelClassName`). Supply either
 * `manifest`, or `wireability.isModelClassName` when the caller's inventory is
 * the live registry rather than a manifest — `@happyvertical/smrt-users`' CLI
 * resource listing is the second kind. Both stay optional only because this is
 * public API.
 */
export function resolveApiActionSet(
  objectDef: SmartObjectDefinition,
  manifest?: SmartObjectManifest,
  wireability: WireabilityOptions = {},
  replacements?: ReadonlyMap<string, string>,
): Set<string> {
  const apiConfig = objectDef.decoratorConfig?.api;
  if (apiConfig === false || (manifest && isReplacedModel(manifest, objectDef, replacements)))
    return new Set();

  const objectIsCollectionClass = manifest
    ? isCollectionManifestClass(manifest, objectDef)
    : isCollectionClass(objectDef);
  const actions = objectIsCollectionClass
    ? new Set<string>()
    : new Set<string>(resolveStandardCrudActions(apiConfig));

  for (const [name] of resolveApiCustomActions(
    objectDef,
    manifest,
    objectIsCollectionClass,
    wireability,
  ).exposed) {
    actions.add(name);
  }

  return actions;
}

/**
 * Field types that are relationship pseudo-columns rather than persisted
 * public-DTO columns — they never appear on the wire as scalar values.
 */
const RELATIONSHIP_FIELD_TYPES: ReadonlySet<FieldDefinition['type']> = new Set([
  'oneToMany',
  'manyToMany',
]);

/**
 * Field types that describe a relationship to another model. A superset of
 * {@link RELATIONSHIP_FIELD_TYPES}: `foreignKey`/`crossPackageRef` are persisted
 * scalar id columns (they DO appear on the wire), while `oneToMany`/`manyToMany`
 * are pseudo-columns — but all four carry a `related` edge to a sibling model.
 */
const RELATIONSHIP_EDGE_TYPES: ReadonlySet<FieldDefinition['type']> = new Set([
  'foreignKey',
  'crossPackageRef',
  'oneToMany',
  'manyToMany',
]);

/**
 * The field types that actually reach an emitted web collection definition:
 * everything {@link buildWebFieldDefinitions} does not skip. Relationship
 * pseudo-columns (`oneToMany`/`manyToMany`) and STI `meta` internals never
 * appear on the wire, so they are excluded from the union — keeping the
 * declared type honest about what a client can observe. Co-managed with the
 * `SmrtWebFieldType` unions in the ambient `@happyvertical/smrt-virt-web`
 * d.ts, the physical `@smrt/web` d.ts, and the hand-written
 * `@happyvertical/smrt-web` mirror.
 */
export type WebFieldType = Exclude<FieldDefinition['type'], 'meta' | 'oneToMany' | 'manyToMany'>;

/** Informational per-column metadata carried by a collection definition. */
export interface WebFieldDefinition {
  /** Link edited by this virtual input; omitted when selecting a different existing record. */
  writeThrough?: string;
  type: WebFieldType;
  required?: boolean;
  /** The server refuses writes to it; edit forms and write schemas omit it. */
  readonly?: boolean;
  /** Whether the public field contract explicitly permits `null`. */
  nullable?: boolean;
  default?: unknown;
  /** The closed set of values a text or number field may hold (#3957). */
  enum?: Array<string | number>;
  /**
   * The developer-authored `@field({ description })` (#2046) — the same text
   * that feeds OpenAPI and MCP schemas, now available to browser UIs as the
   * seed for end-user field help. Sensitive/transient fields are excluded
   * from emission entirely, so their descriptions never ship to the client.
   */
  description?: string;
  /** Supplied literal labels remain authoritative over generated defaults. */
  label?: string;
  /** Code-owned interface keys; policy overrides remain supplied content. */
  descriptionKey?: string | null;
  labelKey?: string | null;
  /** Presentation only; canonical enum values and control roles are unchanged. */
  enumLabelKeys?: Readonly<Record<string, string | null>>;
  enumLabels?: Readonly<Record<string, string>>;
  /** Static `@field({ ui })` hints (#2046) — the field-policy rail seed. */
  ui?: FieldUIHints;
}

/** The relationship kinds a web collection edge can describe. */
export type WebRelationshipKind = 'foreignKey' | 'crossPackageRef' | 'oneToMany' | 'manyToMany';

/**
 * One manifest-derived relationship edge from a collection to a sibling REST
 * collection. Consumed by the browser client-data runtime to invalidate
 * dependent collection caches when this collection is mutated (#1761) — the
 * cache-invalidation graph is derived entirely from these edges, never
 * hand-wired. SMRT-owned data: no client-engine type appears here.
 */
export interface WebRelationship {
  /** The declaring field carrying the relationship (e.g. `groupId`, `items`). */
  field: string;
  /** The relationship kind, mirroring the manifest field type. */
  kind: WebRelationshipKind;
  /** REST collection name the edge resolves to (e.g. `ad_groups`). */
  relatedCollection: string;
  /**
   * `items`: the declaring model is the line items of the target
   * (`@foreignKey(Order, { role: 'items' })`, #3718). Absent otherwise, so
   * edges without a role stay byte-stable.
   */
  role?: 'items';
}

/** One selected REST collection and the model that owns its definition. */
export interface WebCollectionEntry {
  /** REST collection name (pluralized), e.g. `products`. */
  collection: string;
  /** The manifest object that owns this collection's definition. */
  obj: SmartObjectDefinition;
  /** Sorted set of exposed CRUD + custom actions. */
  actions: string[];
}

/**
 * Deterministic string comparator shared by every manifest-derived ordering
 * in this module and by consumers that need to sort manifest objects the
 * same way generated declarations do (#2749).
 */
export function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/**
 * Deterministic manifest iteration order shared by every consumer that must
 * visit manifest objects the same way (#2749, #2754): the manifest index,
 * generated route emission, and the client-declaration mirror of emitted
 * CRUD surfaces. Sorting by qualified identity (falling back to the manifest
 * key) resolves shared-endpoint last-writer-wins ties identically regardless
 * of manifest scan/insertion order; unique manifest keys make the secondary
 * key compare a total tie-break.
 */
export function orderedManifestObjectEntries(
  manifest: SmartObjectManifest,
): Array<[string, SmartObjectDefinition]> {
  const replacements = modelReplacements(manifest);
  return Object.entries(manifest.objects)
    .filter(([, obj]) => !isReplacedModel(manifest, obj, replacements))
    .sort(
      ([leftKey, left], [rightKey, right]) =>
        compareText(left.qualifiedName || leftKey, right.qualifiedName || rightKey) ||
        compareText(leftKey, rightKey),
    );
}

function manifestObjectPackage(
  manifestKey: string | undefined,
  obj: SmartObjectDefinition,
): string | undefined {
  if (obj.packageName) return obj.packageName;
  const qualifiedName = obj.qualifiedName || manifestKey;
  const separator = qualifiedName?.lastIndexOf(':') ?? -1;
  return separator > 0 ? qualifiedName?.slice(0, separator) : undefined;
}

interface ManifestObjectIndex {
  byExactName: Map<string, SmartObjectDefinition>;
  byPackageAndClass: Map<string, SmartObjectDefinition>;
  bySimpleName: Map<string, SmartObjectDefinition>;
  packageByObject: WeakMap<SmartObjectDefinition, string>;
  objectRefByObject: WeakMap<SmartObjectDefinition, string>;
}

const manifestObjectIndexes = new WeakMap<SmartObjectManifest['objects'], ManifestObjectIndex>();

function packageAndClassKey(packageName: string, className: string): string {
  return `${packageName}\0${className}`;
}

function getManifestObjectIndex(manifest: SmartObjectManifest): ManifestObjectIndex {
  const cached = manifestObjectIndexes.get(manifest.objects);
  if (cached) return cached;

  const entries = orderedManifestObjectEntries(manifest);
  const index: ManifestObjectIndex = {
    byExactName: new Map(),
    byPackageAndClass: new Map(),
    bySimpleName: new Map(),
    packageByObject: new WeakMap(),
    objectRefByObject: new WeakMap(),
  };

  for (const [manifestKey, candidate] of entries) {
    if (!index.byExactName.has(manifestKey)) {
      index.byExactName.set(manifestKey, candidate);
    }
    if (candidate.qualifiedName && !index.byExactName.has(candidate.qualifiedName)) {
      index.byExactName.set(candidate.qualifiedName, candidate);
    }
    if (!index.bySimpleName.has(candidate.className)) {
      index.bySimpleName.set(candidate.className, candidate);
    }

    const packageName = manifestObjectPackage(manifestKey, candidate);
    if (packageName) {
      if (!index.packageByObject.has(candidate)) {
        index.packageByObject.set(candidate, packageName);
      }
      const packageKey = packageAndClassKey(packageName, candidate.className);
      if (!index.byPackageAndClass.has(packageKey)) {
        index.byPackageAndClass.set(packageKey, candidate);
      }
    }

    // New manifests carry `qualifiedName` on each object. Legacy aggregated
    // manifests can omit it from the object body while retaining a qualified
    // manifest key, so retain that equally canonical identity for browser
    // definitions rather than falling back to an ambiguous simple class name.
    const objectRef = candidate.qualifiedName?.includes(':')
      ? candidate.qualifiedName
      : manifestKey.includes(':')
        ? manifestKey
        : packageName
          ? `${packageName}:${candidate.className}`
          : undefined;
    if (objectRef && !index.objectRefByObject.has(candidate)) {
      index.objectRefByObject.set(candidate, objectRef);
    }
  }

  manifestObjectIndexes.set(manifest.objects, index);
  return index;
}

function indexedManifestObjectPackage(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
): string | undefined {
  const index = getManifestObjectIndex(manifest);
  return index.packageByObject.get(obj) || manifestObjectPackage(undefined, obj);
}

/**
 * Return the canonical qualified model identity carried by a web collection.
 * Field-policy APIs require this `@package/name:ClassName` reference; a simple
 * class name is ambiguous in aggregated manifests and must never reach a
 * browser definition.
 */
function webCollectionObjectRef(manifest: SmartObjectManifest, obj: SmartObjectDefinition): string {
  const objectRef = getManifestObjectIndex(manifest).objectRefByObject.get(obj);
  if (objectRef) return objectRef;

  throw new Error(
    `[smrt] Cannot emit web collection definition for ${obj.className}: ` +
      'a qualifiedName, qualified manifest key, or packageName is required',
  );
}

/**
 * Resolve a manifest object deterministically across aggregated packages.
 *
 * Qualified references win exactly. Simple references prefer the referencing
 * object's package, then fall back to a stable qualified/key identity. This is
 * important because aggregated manifests can contain duplicate class names and
 * their object insertion order reflects package discovery order.
 */
export function findManifestObjectByName(
  manifest: SmartObjectManifest,
  name: string,
  owner?: SmartObjectDefinition,
): SmartObjectDefinition | undefined {
  const index = getManifestObjectIndex(manifest);
  const exact = name.includes(':') ? index.byExactName.get(name) : undefined;
  if (exact) return exact;

  const ownerPackage = owner ? indexedManifestObjectPackage(manifest, owner) : undefined;
  const packageLocal = ownerPackage
    ? index.byPackageAndClass.get(packageAndClassKey(ownerPackage, name))
    : undefined;

  return packageLocal || index.bySimpleName.get(name);
}

/**
 * Normalize a relationship field's `related` value to a resolvable class name.
 *
 * Thunk forward-ref decorators — `@foreignKey(() => Scene)`, used heavily in
 * video/voice for models that reference a class declared later — used to
 * serialize as the RAW arrow-function source string `"() => Scene"` in the
 * manifest, which neither `className` nor `qualifiedName` matches. The scanner
 * now unwraps the thunk itself (#2379), so this only has to cover manifests
 * generated before that fix. Extract the target class name from the thunk so
 * the edge resolves. Plain (`"Scene"`) and qualified
 * (`"@happyvertical/smrt-assets:Asset"`) forms contain no `=>` and pass through
 * untouched — the qualified `:` separator is preserved.
 *
 * Kept local to the relationship-edge path on purpose: extends-chain resolution
 * never sees a thunk, so `findManifestObjectByName` and the scanner stay
 * unchanged.
 */
function normalizeRelatedName(related: string): string {
  const thunk = related.match(/=>\s*([A-Za-z_$][\w$]*)/);
  return thunk ? thunk[1] : related.trim();
}

/**
 * True when `obj` is (transitively) a SmrtCollection subclass. Collection
 * classes describe access, not row shapes, so they never become web
 * collection definitions.
 *
 * NOTE: deliberately stronger than the legacy no-inventory
 * `isCollectionClass`, which only inspects the direct base / a type argument.
 * A deeper subclass (`SpecialWidgetCollection extends WidgetCollection`)
 * carries no type argument of its own; without walking the extends chain it
 * would be mistaken for a model and claim its base model's REST collection.
 */
export function isCollectionManifestClass(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
  seen: Set<string> = new Set(),
): boolean {
  // Truthy check (not `!== undefined`) mirrors the scanner's own
  // manifest-generator: a scanner that emits `extendsTypeArg: null` for a
  // non-generic base must not be misread as a collection.
  if (obj.extends === 'SmrtCollection' || obj.extendsTypeArg) {
    return true;
  }
  const parentName = obj.extendsQualified || obj.extends;
  if (!parentName || seen.has(parentName)) return false;
  seen.add(parentName);
  const parent = findManifestObjectByName(manifest, parentName, obj);
  return parent ? isCollectionManifestClass(manifest, parent, seen) : false;
}

/**
 * Resolve the row model carried by a collection class.
 *
 * An explicit generic on any ancestor is authoritative. Conventional
 * `FooCollection` → `Foo` lookup is only a fallback after the full ancestry
 * has been checked, so an unrelated `SpecialFoo` cannot override an inherited
 * `FooCollection<Foo>` contract.
 */
function collectionAncestry(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
): SmartObjectDefinition[] {
  const ancestry: SmartObjectDefinition[] = [];
  const seen = new Set<string>();
  let candidate: SmartObjectDefinition | undefined = obj;

  while (candidate) {
    ancestry.push(candidate);
    const parentName = candidate.extendsQualified || candidate.extends;
    if (!parentName || seen.has(parentName)) break;
    seen.add(parentName);
    candidate = findManifestObjectByName(manifest, parentName, candidate);
  }
  return ancestry;
}

/**
 * Resolve the authoritative collection item type name even when a partial
 * manifest omits the item definition itself.
 */
interface CollectionItemReference {
  name: string;
  owner: SmartObjectDefinition;
  object?: SmartObjectDefinition;
}

function resolveCollectionItemCandidate(
  manifest: SmartObjectManifest,
  name: string,
  owner: SmartObjectDefinition,
): CollectionItemReference {
  const object = findManifestObjectByName(manifest, name, owner);
  const ownerPackage = indexedManifestObjectPackage(manifest, owner);

  if (!name.includes(':') && ownerPackage) {
    const objectPackage = object ? indexedManifestObjectPackage(manifest, object) : undefined;
    if (objectPackage !== ownerPackage) {
      return {
        name: `${ownerPackage}:${name}`,
        owner,
      };
    }
  }

  return { name, owner, object };
}

function resolveCollectionItemReference(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
): CollectionItemReference | undefined {
  const ancestry = collectionAncestry(manifest, obj);
  for (const collectionClass of ancestry) {
    if (collectionClass.extendsTypeArg) {
      return resolveCollectionItemCandidate(
        manifest,
        collectionClass.extendsTypeArg,
        collectionClass,
      );
    }
  }

  let fallback: CollectionItemReference | undefined;
  for (const collectionClass of ancestry) {
    if (!collectionClass.className.endsWith('Collection')) continue;
    const conventionalName = collectionClass.className.slice(0, -'Collection'.length);
    const candidate = resolveCollectionItemCandidate(manifest, conventionalName, collectionClass);
    if (candidate.object) return candidate;
    fallback ??= candidate;
  }

  return fallback;
}

export function resolveCollectionItemTypeName(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
): string | undefined {
  return resolveCollectionItemReference(manifest, obj)?.name;
}

export function resolveCollectionItemObject(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
): SmartObjectDefinition | undefined {
  return resolveCollectionItemReference(manifest, obj)?.object;
}

/**
 * True when some ancestor model maps to the SAME REST collection (a shared STI
 * table). The STI base model owns the shared table's single definition.
 */
export function isStiChildModel(
  manifest: SmartObjectManifest,
  obj: SmartObjectDefinition,
): boolean {
  const seen = new Set<string>();
  let child = obj;
  let parentName = child.extendsQualified || child.extends;
  while (parentName && !seen.has(parentName)) {
    seen.add(parentName);
    // Ancestry retains replaced provider declarations; the public index selects
    // effective I/O models and intentionally omits those declarations.
    const parent =
      manifest.objects[parentName] ?? findManifestObjectByName(manifest, parentName, child);
    if (!parent) return false;
    if (parent.collection === obj.collection) return true;
    child = parent;
    parentName = parent.extendsQualified || parent.extends;
  }
  return false;
}

/**
 * Select one entry per REST collection whose exposed action set satisfies
 * `qualifies` — STI children folding into their base model, collection classes
 * excluded. Uses the canonical {@link resolveApiActionSet} so the exposed-action
 * set matches exactly what the REST/SvelteKit generators actually emit. Shared
 * by {@link selectWebCollectionEntries} (list-qualified — materializable
 * collections) and {@link selectWebEtagSaltEntries} (get-OR-list — every model
 * with a read route the ETag salt must cover).
 */
function selectEntriesQualifiedBy(
  manifest: SmartObjectManifest,
  qualifies: (actions: ReadonlySet<string>) => boolean,
): WebCollectionEntry[] {
  const byCollection = new Map<string, WebCollectionEntry & { isStiChild: boolean }>();

  // Manifest key order follows scan/discovery order, which is not stable
  // across runs (#2749). STI base-vs-child precedence below is independent
  // of that order, but two candidates of EQUAL isStiChild status sharing one
  // `collection` (e.g. two unrelated models, or two STI children whose base
  // is absent/not qualified) are not — the map keeps whichever arrives
  // first. Pre-sort the iteration source so that tie is resolved by
  // qualified name instead of scan order. Unlike
  // {@link selectWebMcpToolEntries}'s sort, this falls back to the manifest
  // key rather than the strict {@link webCollectionObjectRef} (which throws
  // without a qualifiedName/packageName): every candidate must be ordered
  // here, including ones that never reach {@link buildWebCollectionDefinition}
  // and so never need a resolvable object ref.
  const replacements = modelReplacements(manifest);
  const sortedEntries = Object.entries(manifest.objects)
    .filter(
      ([, obj]) =>
        !isFrameworkBaseClass(obj.className, obj.packageName) &&
        !isReplacedModel(manifest, obj, replacements),
    )
    .sort(
      ([leftKey, left], [rightKey, right]) =>
        compareText(left.qualifiedName || leftKey, right.qualifiedName || rightKey) ||
        compareText(leftKey, rightKey),
    );

  for (const [, obj] of sortedEntries) {
    if (isCollectionManifestClass(manifest, obj)) continue;

    // Pass the manifest: without it the wire-ability heuristic cannot tell a
    // model class from an options interface, and this selector would qualify a
    // collection on an action the route emitters withhold (#2686).
    const exposedActions = resolveApiActionSet(obj, manifest, {}, replacements);
    if (!qualifies(exposedActions)) continue;

    const isStiChild = isStiChildModel(manifest, obj);
    const existing = byCollection.get(obj.collection);
    // One definition per REST collection. The STI BASE model owns it: a child
    // only wins while no base has been recorded yet. Between two candidates
    // of equal status, the pre-sort above makes the winner deterministic.
    if (existing && !(existing.isStiChild && !isStiChild)) continue;

    byCollection.set(obj.collection, {
      collection: obj.collection,
      obj,
      actions: [...exposedActions].sort(),
      isStiChild,
    });
  }

  // The winner for each collection is now independent of scan order (above);
  // sort the final list by collection name so the emitted declarations are
  // too.
  return [...byCollection.values()]
    .sort((left, right) => compareText(left.collection, right.collection))
    .map(({ collection, obj, actions }) => ({
      collection,
      obj,
      actions,
    }));
}

/**
 * Select the manifest entries that become web collection definitions: one per
 * REST collection, STI children folding into their base model, collection
 * classes excluded, and only models that expose `list` (a read surface is
 * required to MATERIALIZE a client collection — that is what persists).
 */
export function selectWebCollectionEntries(manifest: SmartObjectManifest): WebCollectionEntry[] {
  return selectEntriesQualifiedBy(manifest, (actions) => actions.has('list'));
}

/**
 * Build the per-collection web-collection definition literal — the SINGLE
 * source of truth for the shape emitted by {@link generateWebModule} and hashed
 * by {@link computeWebManifestHash}. Building it in ONE place is a
 * cache-coherency requirement: if the emitted shape and the hashed shape were
 * built independently, adding a field to one and not the other would let the
 * hash silently UNDER-cover a shape change, so persisted caches would not drop
 * and stale rows would hydrate into new code.
 */
export function buildWebCollectionDefinition(
  entry: WebCollectionEntry,
  manifest: SmartObjectManifest,
): {
  name: string;
  objectRef: string;
  replacedQualifiedNames?: string[];
  className: string;
  endpoint: string;
  idField: string;
  actions: string[];
  fields: Record<string, WebFieldDefinition>;
  relationships: WebRelationship[];
  listFields?: string[];
  displayLabelField?: string;
  displayLabelProjection?: SmartObjectDefinition['displayLabelProjection'];
} {
  const objectRef = webCollectionObjectRef(manifest, entry.obj);
  const replacedQualifiedNames = [...modelReplacements(manifest)]
    .filter(([, target]) => target === objectRef)
    .map(([source]) => source)
    .sort(compareText);
  return {
    name: entry.collection,
    objectRef,
    ...(replacedQualifiedNames.length ? { replacedQualifiedNames } : {}),
    className: entry.obj.className,
    endpoint: `/${entry.collection}`,
    idField: 'id',
    ...(entry.obj.displayLabelField ? { displayLabelField: entry.obj.displayLabelField } : {}),
    ...(entry.obj.displayLabelProjection
      ? { displayLabelProjection: entry.obj.displayLabelProjection }
      : {}),
    ...(Array.isArray(entry.obj.decoratorConfig?.display?.list)
      ? { listFields: entry.obj.decoratorConfig.display.list }
      : {}),
    actions: entry.actions,
    fields: buildWebFieldDefinitionsWithHelpOwner(entry.obj, objectRef),
    relationships: buildWebRelationships(entry.obj, manifest),
  };
}

/**
 * Build the informational per-field metadata for a web collection definition:
 * the persisted public-DTO columns only. Relationship pseudo-fields, STI meta
 * internals, transient (unpersisted) and sensitive (wire-stripped) fields are
 * excluded — they are not columns a client reads back over the REST surface.
 */
export function buildWebFieldDefinitions(
  obj: SmartObjectDefinition,
): Record<string, WebFieldDefinition> {
  return buildWebFieldDefinitionsWithHelpOwner(obj, obj.qualifiedName);
}

function buildWebFieldDefinitionsWithHelpOwner(
  obj: SmartObjectDefinition,
  helpOwner: string | undefined,
): Record<string, WebFieldDefinition> {
  const fields: Record<string, WebFieldDefinition> = {};
  const allowlist = apiWritableAllowlist(obj.decoratorConfig?.api);
  const allowlists = allowlist ? [allowlist] : [];
  for (const [name, field] of Object.entries(obj.writeThroughFields ?? {})) {
    fields[name] = {
      type: field.type as WebFieldType,
      ...(isProtectedField(name, allowlists, undefined) ? { readonly: true } : {}),
      writeThrough: Object.entries(obj.decoratorConfig?.writeThrough ?? {}).find(
        ([, link]) => link.fields.includes(name) || Object.hasOwn(link.virtualFields ?? {}, name),
      )?.[0],
      required: false,
      description: readFieldDescription(field),
      ...readFieldPresentationKeys(field, obj.qualifiedName, name, helpOwner),
      ui: sanitizeFieldUIHints(field._meta?.ui),
    };
  }
  for (const [fieldName, field] of Object.entries(obj.fields ?? {})) {
    if (RELATIONSHIP_FIELD_TYPES.has(field.type)) continue;
    if (field.type === 'meta') continue;
    if (field.transient) continue;
    if (field.sensitive) continue;
    const ui = sanitizeFieldUIHints(field._meta?.ui);
    // Scanner manifests expose `description` top-level; runtime-registry
    // manifests (computeRuntimeWebManifestHash → registeredFieldsToManifest)
    // keep it under `_meta` only. Read both so the build-time and runtime
    // shape digests agree — otherwise every described field would latch a
    // false `updateAvailable.contract` signal on APIGenerator SSE connects.
    const description = readFieldDescription(field);
    fields[fieldName] = {
      // Safe: the three skips above are exactly the types WebFieldType excludes.
      type: field.type as WebFieldType,
      ...(field.required !== undefined ? { required: field.required } : {}),
      // The server refuses these keys, so no form may offer or send them.
      ...(field.generated !== undefined ||
      (field._meta?.generated && field._meta.generated !== true) ||
      isProtectedField(fieldName, allowlists, field)
        ? { readonly: true }
        : {}),
      ...(field._meta?.nullable === true ? { nullable: true } : {}),
      ...(field.default !== undefined ? { default: field.default } : {}),
      ...readChoices(field),
      ...(description !== undefined ? { description } : {}),
      ...readFieldPresentationKeys(field, obj.qualifiedName, fieldName, helpOwner),
      ...(ui ? { ui } : {}),
    };
  }
  if (obj.displayLabelProjection) {
    fields.displayLabel = { type: 'text', readonly: true, ui: { basic: true } };
  }
  return fields;
}

/** A field's choices in its own type, from build-time or runtime metadata. */
function readChoices(field: FieldDefinition): Pick<WebFieldDefinition, 'enum'> {
  const literal =
    field.type === 'text'
      ? 'string'
      : field.type === 'integer' || field.type === 'decimal'
        ? 'number'
        : undefined;
  const values = readFieldEnum(field);
  return values?.every((value) => typeof value === literal) ? { enum: [...values] } : {};
}

/** Preserve explicit metadata; create only guarded qualified schema-default hints. */
function readFieldPresentationKeys(
  field: FieldDefinition,
  objectRef: string | undefined,
  name: string,
  helpOwner: string | undefined,
): Pick<
  WebFieldDefinition,
  'descriptionKey' | 'labelKey' | 'label' | 'enumLabelKeys' | 'enumLabels'
> {
  const result: Pick<
    WebFieldDefinition,
    'descriptionKey' | 'labelKey' | 'label' | 'enumLabelKeys' | 'enumLabels'
  > = {};
  const literalLabel =
    'label' in field && typeof field.label === 'string'
      ? field.label
      : typeof field._meta?.label === 'string'
        ? field._meta.label
        : undefined;
  if (literalLabel !== undefined) result.label = literalLabel;
  for (const key of ['descriptionKey', 'labelKey'] as const) {
    const value = field[key] !== undefined ? field[key] : field._meta?.[key];
    if (value === null || (typeof value === 'string' && value.trim())) result[key] = value;
  }
  const labelHint = field.labelKey !== undefined ? field.labelKey : field._meta?.labelKey;
  if (labelHint === undefined && literalLabel === undefined && objectRef && name) {
    const key = fieldLabelMessageKey(objectRef, name);
    if (key) result.labelKey = key;
  }
  const helpHint =
    field.descriptionKey !== undefined ? field.descriptionKey : field._meta?.descriptionKey;
  if (helpHint === undefined && readFieldDescription(field) && helpOwner && name) {
    const key = fieldDescriptionMessageKey(helpOwner, name);
    if (key) result.descriptionKey = key;
  }
  const values = readFieldEnum(field);
  if (values) {
    const hints =
      'enumLabelKeys' in field && field.enumLabelKeys !== undefined
        ? field.enumLabelKeys
        : field._meta?.enumLabelKeys;
    const literals =
      'enumLabels' in field && field.enumLabels !== undefined
        ? field.enumLabels
        : field._meta?.enumLabels;
    const hintMap = hints && typeof hints === 'object' && !Array.isArray(hints) ? hints : undefined;
    const literalMap =
      literals && typeof literals === 'object' && !Array.isArray(literals) ? literals : undefined;
    const keys = new Map<string, string | null>();
    const labels = new Map<string, string>();
    for (const value of values) {
      if (typeof value !== 'string' || !value) continue;
      if (literalMap && Object.hasOwn(literalMap, value)) {
        const literal = Reflect.get(literalMap, value);
        if (typeof literal === 'string') labels.set(value, literal);
      }
      if (hintMap && Object.hasOwn(hintMap, value)) {
        const hint = Reflect.get(hintMap, value);
        if (hint === null || typeof hint === 'string') keys.set(value, hint);
        continue;
      }
      if (labels.has(value) || !objectRef || !name) continue;
      const key = enumValueLabelMessageKey(objectRef, name, value);
      if (key) keys.set(value, key);
    }
    if (keys.size) result.enumLabelKeys = Object.fromEntries(keys);
    if (labels.size) result.enumLabels = Object.fromEntries(labels);
  }
  return result;
}

/** Top-level `description` with `_meta.description` fallback (see call site). */
function readFieldDescription(field: FieldDefinition): string | undefined {
  if (typeof field.description === 'string' && field.description !== '') {
    return field.description;
  }
  const metaDescription = field._meta?.description;
  if (typeof metaDescription === 'string' && metaDescription !== '') {
    return metaDescription;
  }
  return undefined;
}

/**
 * Narrow a manifest `_meta.ui` bag to the known {@link FieldUIHints} keys with
 * per-key type guards. `_meta` is an open bag, so authored junk (wrong-typed
 * values, arbitrary extra keys) must not reach the emitted client module — the
 * emitted value also feeds the #1764 shape digest, so unknown unstable keys
 * would churn the hash. Returns undefined when nothing valid remains, so
 * hint-less fields emit no `ui` key at all (existing shapes stay byte-stable).
 */
function sanitizeFieldUIHints(value: unknown): FieldUIHints | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const ui: FieldUIHints = {
    ...(typeof raw.basic === 'boolean' ? { basic: raw.basic } : {}),
    ...(typeof raw.group === 'string' && raw.group !== '' ? { group: raw.group } : {}),
    ...(typeof raw.order === 'number' && Number.isFinite(raw.order) ? { order: raw.order } : {}),
    ...(typeof raw.locked === 'boolean' ? { locked: raw.locked } : {}),
    ...(typeof raw.hidden === 'boolean' ? { hidden: raw.hidden } : {}),
    ...(isFieldUIWidget(raw.widget) ? { widget: raw.widget } : {}),
    ...(isFieldUIFormat(raw.format) ? { format: raw.format } : {}),
  };
  return Object.keys(ui).length > 0 ? ui : undefined;
}

/**
 * Build the manifest-derived relationship edges for a web collection
 * definition (#1761): one entry per relationship field (`foreignKey`,
 * `crossPackageRef`, `oneToMany`, `manyToMany`) whose `related` target resolves
 * to another API-exposed REST collection.
 *
 * These edges drive relationship-derived cache invalidation in the browser
 * client-data runtime: mutating this collection invalidates the caches of the
 * collections named here. The invalidation graph is thus derived entirely from
 * the manifest — no hand-wired cache keys.
 *
 * An edge is SKIPPED (not emitted) when:
 *  - `related` is missing, or
 *  - `related` cannot be resolved to a manifest object (e.g. a cross-package
 *    target not present in this package's manifest), or
 *  - the resolved target is not itself an API-exposed web collection (no read
 *    surface to invalidate — it never appears in {@link selectWebCollectionEntries}).
 *
 * Self-referential edges (a collection related to itself) are kept: the runtime
 * always invalidates the mutated collection anyway, so a self edge is harmless
 * and keeping it avoids a special case.
 */
export function buildWebRelationships(
  obj: SmartObjectDefinition,
  manifest: SmartObjectManifest,
): WebRelationship[] {
  const replacements = modelReplacements(manifest);
  // The set of REST collections that are actually materialized as web
  // collections. An edge to a model outside this set has no client cache to
  // invalidate, so it is dropped.
  const exposedCollections = new Set(
    selectWebCollectionEntries(manifest).map((entry) => entry.collection),
  );

  const relationships: WebRelationship[] = [];
  const seen = new Set<string>();
  for (const [fieldName, field] of Object.entries(obj.fields ?? {})) {
    if (!RELATIONSHIP_EDGE_TYPES.has(field.type)) continue;
    if (!field.related) continue;

    // Normalize first: `@foreignKey(() => Scene)` thunks serialize as the raw
    // "() => Scene" source, which findManifestObjectByName cannot match on its
    // own.
    const related = normalizeRelatedName(field.related);
    const target = findManifestObjectByName(manifest, replacements.get(related) ?? related, obj);
    if (!target) continue;
    if (!exposedCollections.has(target.collection)) continue;

    // De-dupe on (field, relatedCollection): a model never declares the same
    // field twice, but guard anyway so the emitted edge list is stable.
    const dedupeKey = `${fieldName}:${target.collection}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const role = (field._meta as { role?: unknown } | undefined)?.role;
    relationships.push({
      field: fieldName,
      kind: field.type as WebRelationshipKind,
      relatedCollection: target.collection,
      ...(isRelationshipRole(role) ? { role } : {}),
    });
  }
  return relationships;
}

export function isReplacedModel(
  manifest: SmartObjectManifest,
  object: SmartObjectDefinition,
  replacements: ReadonlyMap<string, string> = modelReplacements(manifest),
): boolean {
  const key =
    object.qualifiedName ??
    (object.packageName ? `${object.packageName}:${object.className}` : undefined);
  return !!key && replacements.has(key);
}
export function readFieldEnum(
  field: FieldDefinition | undefined,
): ReadonlyArray<string | number> | undefined {
  const value = field?.enum ?? field?._meta?.enum;
  return Array.isArray(value) && value.length > 0
    ? (value as ReadonlyArray<string | number>)
    : undefined;
}
