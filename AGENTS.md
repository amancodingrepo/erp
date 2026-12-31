# Campus ERP

The running product is `apps/erp` (Next.js 15, Prisma, Postgres, NextAuth). Staff, student, parent, and public apply flows live under `apps/erp/src/app`. Route handlers are in `apps/erp/src/app/api`. Shared server logic is in `apps/erp/src/lib`. The schema is `apps/erp/prisma/schema.prisma`.

`apps/school-world` is the Vite school UI. The ERP build copies it into `apps/erp/public/school-world`. Specs in `docs/` and `erp-spec/` are maps of the product. Field notes are in `DEVELOPER-NOTES.md`.

<!-- CODEGRAPH_START -->
## CodeGraph

This repository is indexed. A `.codegraph/` directory at the repo root is the index. It stays untracked. Do not add it to a commit.

Search code through CodeGraph before grep, find, or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops. Name a file or symbol in the query to read its current line-numbered source. If it is listed but deferred, load it by name via tool search. Pass `projectPath` as this repo root when the session has no default project.
- **Shell** (always works): from the repo root, `codegraph explore "<symbol names or question>"` prints the same output. `codegraph query "<name>"` searches symbols. `codegraph impact "<symbol>"` shows what a change touches.

After you create, edit, rename, or delete source, refresh the index before the next search:

```bash
codegraph sync
```

Run that from the repo root. A full rebuild is `codegraph index` and is only for a broken or empty index.
<!-- CODEGRAPH_END -->
