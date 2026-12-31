# Application builder source

Tricia owns and maintains this application builder. The initial source snapshot
is [SMRT packages/app-shell at 2b0f48137c7e32ddaf2f134a7671b8650a42dcf1](https://github.com/happyvertical/smrt/tree/2b0f48137c7e32ddaf2f134a7671b8650a42dcf1/packages/app-shell).
The optimizer helper `tools/ascii-js.mjs` came from `scripts/ascii-js.mjs` in the
same commit. The [upstream MIT license](LICENSE) applies to the imported code.

The private package name preserves the persisted SMRT model namespace, manifest
keys, and runtime compatibility identifiers. Tricia builds from this directory
and does not install the published App Shell package. Desktop assembles the
adapter, worker, and their runtime metadata under `build/builder`.
