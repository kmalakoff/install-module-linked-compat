# Changelog

All notable changes to install-module-linked-compat are documented here.

## [1.0.7] - 2026-12-30

No consumer-visible changes: options reach the synchronous install path without being listed one by one.

## [1.0.6] - 2026-12-30

### Added

- The `exact` option and the `resolveSpecifier` export are available through this package. Requires install-module-linked 2.2.0.

## [1.0.5] - 2026-12-29

### Changed

- Documentation: on Node 6 and earlier (including 0.x), installs need a newer Node (7 or later) on `PATH`. This has been required since 1.0.4.

## [1.0.4] - 2026-12-29

### Fixed

- On Node 4 and 6, installing packages such as @types/estree now works; their npm could not unpack them, so installs now run on a newer Node.

## [1.0.3] - 2026-12-29

### Fixed

- Importing the ES module build from node -e, node -p or a script piped to Node no longer resolves files and dependencies from the current directory (or crashes); it now behaves as it does from a script file.

## [1.0.2] - 2026-12-28

### Changed

- Requires install-module-linked 2.1.2 or later, which keeps its cache in a versioned folder and recovers from interrupted installs.

## [1.0.0] - 2026-10-11

Same API and behaviour as 0.2.4.

## [0.2.4] - 2026-10-11

### Added

- Install strings may name a semver range or a dist-tag, on every supported Node from 0.8. Each
  resolves to the version npm would install and is cached under that exact version
  (install-module-linked 2.1.0).
