# Feature Development Guide for the User Importer

## General approach

Start with the data contract, identify the smallest affected module, and keep the existing pipeline and adapter structure. The project currently has one importer, for `User`, so use it as the local example rather than introducing a new architecture.

## Adding a field to the existing User record

1. **Confirm the contract first.** Establish whether the field belongs in the fixed-width file, the database table, or both. Specify its position, width, requiredness, type/conversion, null behavior, and SQL column name.
2. **Update `src/user/user.ts`.** Add or adjust the `User` property and the matching `userModel` attribute. Keep the declaration order aligned with the external fixed-width format. Set `length`, `required`, `key`, and `type` deliberately.
3. **Review downstream compatibility.** The same model is used by `UserTransformer`, `UserValidator`, and `UserWriter`, so verify parsing, validation, and database persistence together.
4. **Update the supplied database contract or migration.** No migration framework or migration files are present in this repository; do not imply that a schema migration has been applied.
5. **Add verification.** Create representative input records and tests/integration checks for valid, missing, invalid, boundary-length, and database-persistence cases. The current project has no test harness in the supplied archive, so describe any manual verification honestly.

A model-only field addition is not complete until the file layout and database mapping have been checked.

## Adding another entity importer

Follow the current user module pattern, changing names and types as required:

1. Create an entity module with its interface and fixed-width model metadata.
2. Add a transformer extending the appropriate transformer from `import-service`.
3. Add a validator extending `Validator<T>` from `validation-core`.
4. Add a writer extending `MySQLWriter<T>` from `mysql2-core`, configured for the intended table and model.
5. Add an import service extending `ImportService<T, string>` and forward the same kinds of dependencies used by `UserImportService`.
6. Export the intended public module members from that module's `index.ts`.
7. Wire the entity's dependencies and input file-selection rule in the application composition root (`src/app.ts`), or extract a reusable orchestration function only when a second use case demonstrates the need.
8. Add tests for the transformation, validation, and persistence contract.

Do not assume the constructor flag values in the existing adapters mean the same thing for another dependency version. Check the exact installed package declarations/documentation.

## Changing file selection or orchestration

The current application uses `NameChecker`, `getPrefix`, `getFiles`, `createReader`, and a sequential `for...of` loop. Before changing these:

- Confirm the intended filename/date convention with representative filenames.
- Preserve file-by-file error isolation unless the requirement explicitly changes it.
- Consider path joining: current code concatenates `directory` and `file`, so the configured directory must include its trailing separator.
- If adding concurrency, evaluate connection-pool limits, memory use, per-file ordering, duplicate records, and whether the import library is safe for concurrent imports.
- Preserve cleanup for the pool and both log writers across success and failure paths.

## Changing status or date behavior

These are existing contract ambiguities, not routine refactors:

- `status`: the interface says `boolean`, the input width is five, no fixed-width model type is specified, and the SQL column is `varchar(45)`. Decide and document accepted source values and the exact stored representation before changing code.
- `createdDate`: the input model declares `type: "date"` with width ten; the SQL column is `datetime`. Decide the accepted input format and the time/time-zone rule used to create the database value.

Do not implement assumptions such as `Y/N`, `true/false`, midnight, UTC, or local time unless the task owner confirms them or existing dependency behavior/tests establish them.

## Verification checklist

- [ ] `User` interface and `userModel` agree with the approved contract.
- [ ] Fixed-width field order and total record width are correct.
- [ ] Required and optional values behave as intended.
- [ ] `status` and date conversions have explicit expected values.
- [ ] SQL table/column names and database types match the intended mapping.
- [ ] A valid record is imported successfully.
- [ ] Invalid and malformed records produce the intended error handling.
- [ ] Duplicate-key behavior is verified, if relevant.
- [ ] Pool and log writers close on success and failure.
- [ ] Build/type checks and tests were run where available; missing checks are reported, not assumed.
