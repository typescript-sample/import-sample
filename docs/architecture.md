# Architecture and Runtime Flow

## Overview

This repository is a single-process batch importer. The application bootstrap is `src/app.ts`; the only domain/import module in the supplied source is `src/user/`.

The project delegates most generic import mechanics to external packages. Its own code supplies the user data model and configures adapters around those packages.

## Runtime sequence

### 1. Bootstrap and configuration

`src/app.ts`:

- Calls `dotenv.config()`.
- Builds `cfg` with `merge(config, process.env, environments, process.env.ENV)` from `config-plus`.
- Creates separate error and info file writers with `createLogWriter`.
- Creates the application logger with `createFileLogger`.
- Creates one MySQL pool with `createPool(cfg.db)`.
- Creates a `NameChecker` using the configured file prefix, the current date, an offset argument of `-1`, and the `.txt` extension.
- Instantiates `ErrorHandler<User>`, `ExceptionHandler<string>`, `UserValidator`, `UserTransformer`, and `UserWriter`.

The exact config merge precedence and the detailed filename rule are external-library behavior; the application source shows the arguments but not their implementation.

### 2. Directory discovery

`importDirectory(directory, check)` logs the service start, calls `fs.readdirSync(directory)`, and passes the returned names to `getFiles(allFiles, check)`.

The function does not sort the list itself. Do not rely on a specific file ordering unless `getFiles` is inspected or explicit sorting is added.

### 3. Per-file import

For each returned filename, sequentially:

1. Build the full filename using `${directory}${file}`.
2. Open it with `await createReader(filename)`.
3. Construct `UserImportService` with the filename, async reader, transformer, writer, exception handler, progress logger, progress size `3`, validator, and record error handler.
4. Call `await importer.import()`.
5. Log `total`, `success`, and `total - success` as the failure count.

Each file has its own `try/catch`. An error caught for one file is logged and does not directly stop the loop from attempting later files.

### 4. Cleanup and process result

`importDirectory` has a `finally` block that awaits `pool.end()` and logs the service end. The top-level promise chain:

- Logs an error and sets `process.exitCode = 1` if `importDirectory` rejects.
- Ends the error and info log writers in its final `finally` callback.

Because file-level errors are caught inside the loop, a file failure by itself is not shown as a top-level rejection in this source. The exact process exit status for every possible failure depends on where it is thrown and whether the outer routine catches it.

## Module responsibilities

| Module                    | Responsibility                                                                 | Key implementation                                      |
| ------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `src/app.ts`              | Composition root, directory scan, per-file orchestration, lifecycle            | `importDirectory`                                       |
| `src/config.ts`           | Default config and `sit`/`prd` overrides                                       | `config`, `environments`                                |
| `src/user/user.ts`        | User interface and fixed-width metadata                                        | `User`, `userModel`                                     |
| `src/user/transformer.ts` | Fixed-width record transformer                                                 | `UserTransformer extends FixedLengthTransformer<User>`  |
| `src/user/validator.ts`   | User model validator                                                           | `UserValidator extends Validator<User>`                 |
| `src/user/writer.ts`      | MySQL persistence adapter                                                      | `UserWriter extends MySQLWriter<User>`                  |
| `src/user/service.ts`     | Import service adapter                                                         | `UserImportService extends ImportService<User, string>` |
| `src/user/port.ts`        | Local contracts for validator, transformer, writer, handler, and service roles | Interfaces                                              |
| `src/user/index.ts`       | Barrel exports                                                                 | Re-exports service, user, validator, writer             |

## Dependency boundaries

The repository imports, but does not include, the implementation of:

- `config-plus`: configuration merge.
- `import-service`: reader, filename selection, fixed-width transformer, import service, progress logging, and error handlers.
- `logger-core`: file logger construction.
- `mysql2` and `mysql2-core`: MySQL connection pool and generic writer.
- `onecore`: fixed-width metadata and error message types.
- `validation-core`: generic validation base class.

Use the observed public calls and signatures as evidence. For behavior not implemented in this repository (such as constructor flag meaning, trimming, retries, transactions, or SQL statement generation), inspect the matching installed package version and its type declarations/source before relying on it.

## Important implementation details

- Only one pool is created and shared by `UserWriter`.
- Files are processed with a `for...of` loop and awaited operations, so this application-level loop is sequential.
- The input filename is built by string concatenation. The default `cfg.file.path` ends with `/`; changing the configured path format can break resolution unless the code is changed to use `path.join`.
- The application creates the logger and database pool before starting `importDirectory`. A startup failure before the function is invoked may not pass through its pool cleanup block.
- The `progressSize` value passed by `app.ts` is `3`; `UserImportService` declares a default of `1000`, but that default is overridden by the application call. The meaning of the value belongs to `import-service` and is not established here.
