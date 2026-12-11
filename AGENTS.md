# Instructions for AI Coding Agents

## Mission

Make changes that fit this repository's existing TypeScript importer architecture and coding style. Prefer small, local changes that reuse the existing import pipeline and external libraries. Do not redesign the application or invent dependency behavior without evidence.

## Required reading

Before changing code, read:

1. `README.md` for the project overview, commands, and operational limits.
2. `docs/architecture.md` for the runtime flow and module responsibilities.
3. `docs/data_contract.md` before changing record fields, fixed widths, validation, or SQL writes.
4. `docs/coding-conventions.md` for the observed coding style.
5. `docs/feature-development.md` for the recommended implementation and review sequence.

## Ground rules

- Treat the actual TypeScript source and the supplied SQL design as the authoritative project-specific evidence.
- Keep the fixed-width text format distinct from the MySQL schema. Model `length` values are input-record widths, not SQL `varchar` capacities.
- Preserve the existing field order, widths, required flags, and conversions unless the task explicitly requests a data-contract change.
- Preserve the current pipeline: reader -> transformer -> validator/import service -> error handling -> writer, unless the requested feature requires a documented architectural change.
- Use the existing external packages for import, validation, logging, configuration, and MySQL writing when their existing APIs meet the requirement.
- Do not guess what positional or boolean constructor arguments in external packages mean. Inspect the installed package types/documentation or obtain authoritative dependency documentation before changing them.
- Do not claim transactionality, retry guarantees, atomic file processing, deduplication, upsert behavior, or a particular error-row policy unless verified in the dependency implementation or tests.
- Do not introduce a new framework, ORM, validation framework, or logging abstraction for a small feature without a concrete requirement.
- Never put deployment credentials in source code, examples, or generated docs. The checked-in default config currently contains a database password placeholder/value; do not reproduce it.

## Implementation conventions

- Use TypeScript and retain `strict: true` compatibility.
- Follow the repository's formatting: two spaces, double quotes, no semicolons, trailing commas, and the configured 160-character print width.
- Use `PascalCase` for classes and interfaces, `camelCase` for variables/properties/functions, and lower camel case for model constants such as `userModel`.
- Prefer the existing thin-adapter style: extend the relevant package class and pass the project model/configuration to `super(...)` rather than duplicating library behavior.
- Keep each concern in its existing module: record/type metadata in `user.ts`, transformation in `transformer.ts`, validation in `validator.ts`, persistence in `writer.ts`, orchestration in `service.ts`, and application wiring in `app.ts`.
- Update the `src/user/index.ts` barrel when adding a user-module export intended to be consumed through `./user`.
- Use the existing async APIs and declared Promise/AsyncIterable types. Do not convert the sequential import loop to concurrency without reviewing database capacity, ordering requirements, error handling, and the external service's safety.
- Keep logging consistent with existing `logger.info` and `logger.error` usage. Do not log secrets or full sensitive user records.

## Data-contract safety checks

The current model and supplied SQL schema are not identical:

- Input widths: `id` 11, `username` 10, `email` 31, `phone` 20, `status` 5, `createdDate` 10.
- SQL varchar capacities: `id`, `username`, `email`, `phone`, and `status` are 45 characters.
- `status` is `boolean` in the TypeScript interface but has no explicit model `type` and is stored in SQL `varchar(45)`.
- `createdDate` is represented as a 10-character `date` in the input model but SQL uses `datetime`.
- `email` is optional in the TypeScript interface but required in `userModel` and SQL.

Before changing these, state the intended record format and database representation, update all affected layers, and add tests or an explicit verification plan. Do not silently normalize one side to match the other.

## Before finishing a change

1. Review the diff for unrelated changes and accidental credential exposure.
2. Check TypeScript types and imports. The project has strict compiler settings.
3. Add or update tests where a test harness is available. The current `npm test` is only a failing placeholder, so do not use it as evidence of correctness.
4. Run the build/lint checks only when dependencies and required configuration are available. `npm run lint` references `.eslintrc.js`, which is absent from the supplied archive.
5. Report exactly what was changed, which checks actually ran, their results, and any unresolved dependency or data-contract assumptions.
