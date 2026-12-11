# Coding Conventions Observed in This Repository

These conventions are derived from the supplied source and `.prettierrc.json` / `tsconfig.json`. Follow them when adding code.

## Formatting

The checked-in Prettier configuration specifies:

- `printWidth: 160`
- `tabWidth: 2`
- `trailingComma: "all"`
- `semi: false`
- `singleQuote: false`

Use two spaces, double-quoted strings, no statement-ending semicolons, and trailing commas where Prettier applies them.

## Naming

- Classes and interfaces: `PascalCase` (`UserImportService`, `UserValidator`, `User`).
- Variables, functions, fields, and properties: `camelCase` (`importDirectory`, `createdDate`, `errorHandler`).
- Model metadata constants: lower camel case (`userModel`).
- Source filenames: lower case, with one responsibility per file (`transformer.ts`, `validator.ts`, `writer.ts`).
- No `I` prefix is used for interfaces in the supplied source.

## TypeScript

The compiler configuration uses:

- `strict: true`
- `target: "es6"`
- `module` and `moduleResolution`: `node16`
- `esModuleInterop: true`
- `skipLibCheck: true`
- `forceConsistentCasingInFileNames: true`
- `experimentalDecorators: true`
- `emitDecoratorMetadata: true`

Keep types explicit at module boundaries. Preserve optional property markers and Promise/AsyncIterable return types where appropriate.

## Imports and exports

- Use ES module `import` / `export` syntax.
- External package imports appear before local project imports in the existing files.
- Use relative imports for project modules.
- `src/user/index.ts` is the barrel for the service, user model, validator, and writer. It currently does not re-export `port.ts` or `transformer.ts`; `app.ts` imports `UserTransformer` directly from `./user/transformer`.

## Class design

The user module follows a thin-adapter pattern:

- `UserTransformer` extends `FixedLengthTransformer<User>` and passes `userModel` to `super`.
- `UserValidator` extends `Validator<User>` and passes `userModel` plus `true` to `super`.
- `UserWriter` extends `MySQLWriter<User>` and passes the pool, table name, model, and `true` to `super`.
- `UserImportService` extends `ImportService<User, string>` and forwards its constructor dependencies to `super`.

Prefer this pattern over duplicating generic package functionality. Do not change positional constructor arguments or boolean flags without verifying the exact dependency version's API.

## Separation of concerns

Keep the existing responsibilities clear:

- `user.ts`: domain interface and fixed-width metadata.
- `transformer.ts`: record-to-object transformation adapter.
- `validator.ts`: validation adapter.
- `writer.ts`: MySQL writer adapter.
- `service.ts`: import service adapter.
- `port.ts`: local interfaces describing service roles.
- `app.ts`: configuration, dependency construction, and orchestration.

## Asynchronous flow and logging

- Use `async` / `await` for I/O operations as the current orchestration does.
- The current directory import loop processes files sequentially. Do not introduce concurrency casually.
- Use `logger.info` for progress and successful import summaries, and `logger.error` for caught failures.
- Avoid logging credentials or unnecessary personal data from user records.
