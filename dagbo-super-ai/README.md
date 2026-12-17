# DAGBO SUPER AI

This folder is reserved for the separate DAGBO SUPER AI project. It is intentionally isolated from the existing DAGBO SIGNAL application in the repository root.

## Integration status

- [ ] Import the complete DAGBO SUPER AI source tree.
- [ ] Apply and review the focused Gemini request/error-handling improvements.
- [ ] Verify all referenced API routes and components exist.
- [ ] Run TypeScript checks, production build, and runtime tests.
- [ ] Review persistence and hosting compatibility before deployment.

## Important

The focused improvement patch currently contains replacement files for `src/App.tsx` and `server.ts`, plus its own README. It is not a complete standalone app and must not be deployed by itself. Do not copy its files over the DAGBO SIGNAL app at the repository root.

Keep API keys and other secrets out of Git. Configure them through the deployment platform's environment-variable settings.


## Source import status

The available AI Studio source files have been committed under this isolated folder. DAGBO SIGNAL's repository-root files were not modified.

Imported files include the React entry points and types under `src/`, the supplied comparison panel, `server.ts`, `server-projects.ts`, package/TypeScript configuration, Vite HTML entry, lockfile, metadata, and environment-variable documentation.

The supplied file set does not include every module referenced by the project. In particular, the following imports are still absent from the supplied files:
- `src/data/strongCodeTemplates.ts`
- `src/data/fullStackTemplates.ts`
- `src/components/ErrorBoundary.tsx`

Therefore this commit transfers the available source into GitHub, but this folder is not yet a verified runnable build. Do not deploy this subfolder until those source modules are added and the build is checked. Keep `GEMINI_API_KEY` in the hosting environment only; never commit secrets.
