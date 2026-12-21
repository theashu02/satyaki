# Plugins loading

Measured against the uncommitted Plugins implementation on top of
`9daa66697fc73ea6a6d76e3a8c449afdc2eb8ac5` using the installed Next.js 16.3.8
production build. These are bundle measurements, not browser load timings.

| Change                                              |     Baseline |       Result | Verdict                                        |
| --------------------------------------------------- | -----------: | -----------: | ---------------------------------------------- |
| Load directory setup, Manage, and dialogs on demand | 23,076 bytes | 14,889 bytes | Keep: 35.5% less additional initial JavaScript |
| Load detail setup on demand                         | 21,953 bytes | 16,997 bytes | Keep: 22.6% less additional initial JavaScript |

Sizes sum the gzip sizes of unique JavaScript chunks required by each route's
client module, excluding chunks already required by `workspaceShell` and
`workspaceProviders`. Files come from the production client-reference manifests;
gzip uses Node's `gzipSync` defaults for both measurements. Chunk sizes are
deterministic for a given build, independent of network and browser cache state.
The result also includes the loading/error UI and OAuth correctness changes.
This comparison therefore measures the combined change, not isolated savings
for each deferred component.

Neither route's complete initial required chunk list contains the setup form or
create/upload dialog implementation after the change. Optional chunks remain
available when opened. Dialogs unmount on close, releasing selected files and
draft form state. Shared skeletons cover route navigation, data loading, and
deferred panels.

Validation: web tests, root lint and type checks, and the production build pass.
Controller regression tests cover partial cached data, catalog failures/retry,
background failures with cached data, overlapping authorization, failed creation,
and cancellation. No live OAuth provider, browser timing, or heap profiling was
performed. Connector API pagination remains a separate scaling consideration;
this change does not alter the existing list endpoint contract.
