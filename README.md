# import-sample

A TypeScript batch importer that reads fixed-width text files and writes user records to a MySQL table named `userimport`.

The application-specific implementation is intentionally small. It composes reusable functionality from `import-service`, `mysql2-core`, `validation-core`, `logger-core`, and `config-plus`, while defining the user record contract in `src/user/user.ts`.

## What the application does

At startup, `src/app.ts` loads `.env`, merges application and environment configuration, creates file-based log writers and a MySQL connection pool, and constructs the user validator, transformer, and writer.

It then scans the configured directory for files accepted by an `import-service` `NameChecker`. Each accepted file is processed sequentially:

1. Open the file with `createReader`.
2. Create a `UserImportService` for that file.
3. Pass records through the fixed-width transformer and validator.
4. Use the writer to persist records to `userimport`.
5. Log the import totals, successes, and failures.

A file-level exception is logged and the application proceeds to the next selected file. The directory-level routine closes the MySQL pool in its `finally` block. The top-level promise closes both log writers after the routine settles.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the code-level flow and [docs/DATA_CONTRACT.md](docs/DATA_CONTRACT.md) for the file/database contract.

## Project structure

```text
src/
  app.ts                 Application bootstrap and directory/file orchestration
  config.ts              Default configuration and named environment overrides
  user/
    index.ts             Public barrel exports for the user module
    port.ts              User-related interfaces
    service.ts           UserImportService adapter over ImportService
    transformer.ts       FixedLengthTransformer configured with userModel
    user.ts              User type and fixed-width field metadata
    validator.ts         Validator configured with userModel
    writer.ts            MySQLWriter configured for userimport
```

Other project files:

- `package.json`: runtime dependencies and npm scripts.
- `tsconfig.json`: strict TypeScript compiler configuration.
- `.prettierrc.json`: formatting preferences.
- `webpack.config.js`: Node-targeted Webpack build.

## Data formats

### Fixed-width input record

`src/user/user.ts` declares fields in this order:

| Field         | TypeScript type               | Input width | Required     | Additional model metadata |
| ------------- | ----------------------------- | ----------: | ------------ | ------------------------- |
| `id`          | `string`                      |          11 | Yes          | `key: true`               |
| `username`    | `string`                      |          10 | Yes          | —                         |
| `email`       | `string` (optional property)  |          31 | Yes in model | —                         |
| `phone`       | `string` (optional property)  |          20 | No           | —                         |
| `status`      | `boolean` (optional property) |           5 | No           | No explicit `type` is set |
| `createdDate` | `string` (optional property)  |          10 | No           | `type: "date"`            |

The widths add up to 87 characters. They describe the fixed-width model used by `FixedLengthTransformer`; they are **not** the database column lengths. The exact parsing details (including padding, trimming, encoding, and handling malformed rows) are supplied by the external `import-service` implementation and are not present in this repository.

Note that `email` is optional in the TypeScript interface (`email?: string`) but required in `userModel`. The model is passed to both the transformer and validator, so do not assume the TypeScript optional marker determines validation behavior.

### MySQL table

The database design supplied for this project is:

```sql
create table if not exists userimport (
    id varchar(45) not null,
    username varchar(45) not null,
    email varchar(45) not null,
    phone varchar(45),
    status varchar(45),
    createddate datetime,
    primary key (id)
);
```

`UserWriter` passes the table name `userimport` and `userModel` to `MySQLWriter`. The source does not define explicit per-column mapping or conversion rules.

Important contract differences to resolve or preserve deliberately:

- Input widths (`11`, `10`, `31`, `20`, `5`, `10`) differ from the SQL character capacities (`45` for the varchar columns).
- `status` is typed as `boolean` in TypeScript, but its SQL column is `varchar(45)`. The fixed-width metadata does not declare a `type` for it. The accepted text values and database representation are not specified in this repository.
- `createdDate` is a 10-character date field in the import model, while `createddate` is a SQL `datetime`. The source does not specify how a date-only value is converted to a datetime or what time component is stored.
- The TypeScript property uses camel case (`createdDate`) while the SQL column is lowercase (`createddate`). No explicit mapping is shown; verify the actual `mysql2-core` behavior before changing this name.

Do not silently change the file widths, requiredness, field order, status representation, date conversion, or database schema as part of an unrelated feature.

## Configuration

Defaults are declared in `src/config.ts`:

| Setting                   | Default              |
| ------------------------- | -------------------- |
| Service name              | `import-user`        |
| Input directory           | `./scan_dir/`        |
| Input filename prefix     | `user_`              |
| MySQL host / port         | `127.0.0.1` / `3306` |
| MySQL database            | `masterdata`         |
| Log directory             | `./log/`             |
| Error log prefix / suffix | `error_` / `.txt`    |
| Info log prefix / suffix  | `log_` / `.txt`      |

The default configuration also contains a database username and password. Treat credentials as deployment secrets: do not copy real credentials into source control or documentation. Supply environment-specific values through the deployment environment and the project's configuration mechanism.

`src/app.ts` calls `dotenv.config()` and passes `config`, `process.env`, `environments`, and `process.env.ENV` to `merge` from `config-plus`. The `sit` and `prd` objects in `src/config.ts` change logging to `INFO` and set `log.db` to `false`. Exact merge precedence and environment-selection semantics are defined by the external `config-plus` package, not by this repository; verify them before relying on a precedence rule.

The configured input path includes a trailing slash, and the application constructs a filename using string concatenation (`directory + file`). Preserve the trailing separator or change the implementation to use `path.join` as a deliberate compatibility change.

## Development commands

The scripts defined in `package.json` are:

```bash
npm run dev      # nodemon + ts-node-dev, running src/app
npm start        # same command as dev
npm run build    # Webpack build using webpack.config.js
npm run prod     # execute dist/app (Node resolves the .js output)
npm test         # currently a placeholder that exits with an error
npm run lint     # references .eslintrc.js
```

The supplied archive does not contain `.eslintrc.js`, and the `test` script is explicitly a placeholder. There are no test files in the supplied source tree. Do not report tests or lint as passing unless the missing configuration and actual checks have been supplied and run.

## Documentation for contributors and AI agents

- [AGENTS.md](AGENTS.md): repository-level instructions for AI coding agents.
- [docs/architecture.md](docs/architecture.md): runtime flow and module responsibilities.
- [docs/data_contract.md](docs/data_contract.md): fixed-width and SQL contracts, including known mismatches.
- [docs/conventions.md](docs/coding-conventions.md): observed style and TypeScript conventions.
- [docs/development.md](docs/feature-development.md): safe steps for adding or changing importer features.

## Known limitations of the supplied source

- The implementations of the imported third-party packages are not included, so their internal algorithms and boolean/positional constructor argument meanings cannot be established from this repository alone.
- There is no automated test suite or test data in the archive.
- There is no migration or schema-management code; the SQL definition above is supplied as the database contract.
- The source does not document file encoding, line-ending policy, duplicate handling, transaction scope, retry policy, or whether writes are inserts, updates, or upserts. Confirm these with the dependency implementation and the target database before depending on them.

## License

MIT

# import-sample

A complete example demonstrating how to build a **fixed-length file import application** using the **import-service** framework and the **core-ts** ecosystem.

This sample imports fixed-length text files, transforms each record into a TypeScript object, validates the data, and stores it in a MySQL database using a clean, streaming import pipeline.

Unlike CSV-based examples, this project demonstrates how **import-service** can process enterprise data formats commonly used in banking, insurance, telecommunications, and legacy systems.

---

# Architecture

```text
 Fixed-Length File
        │
        ▼
     Reader
        │
        ▼
FixedLengthTransformer
        │
        ▼
    Validator
        │
        ▼
      Writer
        │
        ▼
      MySQL
```

The application processes one record at a time, making it suitable for importing very large files.

---

# Features

- Streaming fixed-length file import
- Automatic field mapping
- Schema-driven parsing
- Validation before persistence
- MySQL integration
- Configurable logging
- Error handling
- Large file support
- Clean separation of responsibilities

---

# Technologies

This sample demonstrates how the following libraries work together.

| Library         | Purpose                    |
| --------------- | -------------------------- |
| import-service  | Streaming import framework |
| validation-core | Data validation            |
| sql-core        | SQL abstraction            |
| mysql2-core     | MySQL implementation       |
| config-plus     | Configuration management   |
| mysql2          | MySQL driver               |

---

# Import Pipeline

The application follows the import pipeline provided by **import-service**.

```text
  Reader
    │
    ▼
Transformer
    │
    ▼
 Validator
    │
    ▼
  Writer
```

Each stage has a single responsibility.

---

# Project Structure

```text
src/
├── config.ts
├── app.ts
├── user/
│   ├── user.ts
│   ├── port.ts
│   ├── transformer.ts
│   ├── validator.ts
│   ├── writer.ts
│   ├── service.ts
│   └── index.ts
└── ...
```

---

# How It Works

1. Read a fixed-length file.
2. Split each record into fields according to the schema.
3. Convert fields into a TypeScript object.
4. Validate the object.
5. Insert valid records into MySQL.
6. Log validation errors and exceptions.
7. Continue until the file is completely processed.

---

# Running the Sample

Install dependencies.

```bash
npm install
```

Configure the database.

```bash
npm run build
npm start
```

---

# Fixed-Length Schema

Each field is described by its type and length.

```typescript
const attributes: FixedLengthAttributes = {
  id: {
    key: true,
    length: 11,
    type: "number",
  },
  username: {
    length: 10,
    required: true,
  },
  email: {
    length: 31,
    required: true,
  },
  phone: {
    length: 20,
  },
  status: {
    length: 5,
  },
  createdDate: {
    length: 10,
    type: "date",
  },
}
```

The framework automatically extracts and converts each field into the appropriate TypeScript type.

---

# Sample Input

```
00000000001 abraham59             rory30@example.com        975-283-2267 true2019-02-20
00000000002jerde.tito           qpacocha@example.com  (738)952-6078x1634 true1995-06-13
```

After transformation:

```typescript
{
    id: 1,
    username: "abraham59",
    email: "rory30@example.com",
    phone: "975-283-2267",
    status: true,
    createdDate: new Date("2019-02-20)
}
```

---

# Validation

Validation occurs after transformation and before writing.

```text
 Record
    │
    ▼
Transformer
    │
    ▼
Validator
    │
    ▼
  Writer
```

Invalid records are logged and skipped without interrupting the import process.

---

# Error Handling

The sample separates validation failures from runtime exceptions.

## Validation Errors

Business rule violations.

Examples:

- Required field missing
- Invalid email
- Invalid value
- Invalid date

## Exceptions

Unexpected runtime failures.

Examples:

- Database connection errors
- File I/O errors
- Unexpected exceptions

Each type of error is handled independently.

---

# Streaming

The application processes records using `AsyncIterable`.

```text
Record 1
   │
   ▼
Record 2
   │
   ▼
Record 3
   │
   ▼
  ...
```

This allows importing very large files with minimal memory consumption.

---

# Why Fixed-Length Files?

Although CSV files are common, many enterprise systems still exchange data using fixed-length records because they are:

- Fast to parse
- Compact
- Easy to validate
- Widely used by legacy systems
- Common in banking and financial institutions

This sample demonstrates how **import-service** supports these formats with the same import pipeline used for CSV files.

---

# Learning Objectives

This sample demonstrates how to:

- Read fixed-length files
- Define field lengths
- Map records to TypeScript objects
- Validate imported data
- Store data in MySQL
- Handle validation errors
- Handle runtime exceptions
- Build a reusable streaming import pipeline

---

# Related Projects

- **config-plus** – Configuration library
- **logger-core** – Logging library

- **import-service** – Streaming import framework
- **validation-core** – Validation framework
- **mysql2-core** – MySQL implementation
- **sql-core** – SQL abstraction

---

# License

MIT License.

# import-csv-sample

A complete CSV import application built with the **core-ts** ecosystem.

This project demonstrates how to build a high-performance, enterprise-grade CSV import application using **import-service**, **validation-core**, **mysql2-core**, and related libraries.

Instead of focusing on CSV parsing alone, the sample shows how to implement a complete import pipeline, including data transformation, validation, persistence, logging, and progress reporting.

---

# Features

- CSV file import
- Streaming processing using `AsyncIterable`
- Automatic type conversion
- Data validation
- MySQL persistence
- Error handling
- Exception handling
- Progress reporting
- Buffered logging
- Configuration management
- Enterprise architecture

---

# Architecture

The application is built as a processing pipeline.

```text
                CSV File
                    │
                    ▼
               CSV Reader
                    │
                    ▼
              AsyncIterable
                    │
                    ▼
             CSVTransformer
                    │
                    ▼
               Validator
                    │
                    ▼
               MySQLWriter
                    │
                    ▼
               MySQL Database
```

Each stage has a single responsibility and can be replaced independently.

---

# Project Structure

```text
src
├── config
│   └── configuration.ts
│
├── model
│   ├── user.ts
│   └── user-model.ts
│
├── reader
│   └── csv-reader.ts
│
├── service
│   ├── mysql-writer.ts
│   ├── validator.ts
│   ├── error-handler.ts
│   └── exception-handler.ts
│
├── app.ts
└── index.ts
```

---

# Libraries

This sample demonstrates how multiple libraries work together.

| Library         | Purpose           |
| --------------- | ----------------- |
| import-service  | Import pipeline   |
| validation-core | Object validation |
| mysql2-core     | Database access   |
| config-plus     | Configuration     |
| logger-core     | Logging           |
| csv-parse       | CSV parsing       |

---

# Processing Flow

The application performs the following steps.

```text
Read Configuration

↓

Locate CSV Files

↓

Create CSV Reader

↓

Transform Records

↓

Validate Objects

↓

Write to MySQL

↓

Log Results
```

---

# Domain Model

The sample imports users.

```text
CSV

↓

User

↓

Validation

↓

Database
```

The same metadata is reused for:

- CSV transformation
- Validation
- SQL mapping

This minimizes duplication and keeps the application consistent.

---

# CSV Reader

The reader converts a CSV file into an `AsyncIterable`.

```text
CSV File

↓

CSV Reader

↓

AsyncIterable<string[]>
```

The import pipeline is independent of the CSV parser implementation.

Any reader that produces an `AsyncIterable` can be used.

---

# Import Pipeline

The application uses `ImportService`.

```text
Reader

↓

Transformer

↓

Validator

↓

Writer
```

Each component is injected into the importer.

This makes the application easy to test and extend.

---

# Validation

Before data is written to the database, every record is validated.

Validation failures are sent to an error handler.

```text
Transformer

↓

Validator

↓

ErrorHandler
```

Invalid records do not stop the import.

---

# Writing Data

Valid records are written to MySQL through a dedicated writer.

```text
Customer

↓

MySQLWriter

↓

Database
```

The import pipeline has no knowledge of SQL.

Persistence is isolated inside the writer.

---

# Error Handling

Business validation failures are handled independently from runtime exceptions.

Validation

```text
Record

↓

Validator

↓

ErrorHandler
```

Runtime Exceptions

```text
Reader

↓

Writer

↓

ExceptionHandler
```

This allows invalid records to be processed separately from unexpected failures.

---

# Progress Reporting

The importer reports progress while processing large files.

Example:

```text
Importing users.csv...

Processed 10,000 records...
Processed 20,000 records...
Processed 30,000 records...

Import completed.
```

Progress reporting is configurable through `ImportService`.

---

# Logging

The sample demonstrates two kinds of logging.

- Information log
- Error log

Separating operational logs from error logs makes production troubleshooting easier.

---

# Configuration

Application settings are loaded using **config-plus**.

Typical configuration includes:

- Database connection
- Import directory
- Archive directory
- Log directory
- Progress interval

No configuration values are hard-coded.

---

# Running the Application

Install dependencies.

```bash
npm install
```

Run the application.

```bash
npm start
```

The application will:

1. Load configuration.
2. Find CSV files.
3. Import each file.
4. Validate every record.
5. Save valid records.
6. Record validation failures.
7. Log progress.
8. Report the final result.

---

# Why This Sample?

Most CSV examples demonstrate only how to parse a file.

This project demonstrates how to build a complete import application.

It includes:

- Streaming file processing
- Object transformation
- Validation
- Database persistence
- Error handling
- Logging
- Progress reporting

The same architecture can easily be adapted to import data into:

- PostgreSQL
- SQL Server
- Oracle
- MongoDB
- REST APIs
- Message queues
- Cloud services

Simply replace the writer while keeping the rest of the pipeline unchanged.

---

# Related Projects

- **import-service** — Streaming data import framework
- **validation-core** — High-performance validation framework
- **mysql2-core** — MySQL execution layer
- **query-mappers** — Object mapping
- **sql-core** — SQL execution framework

Together, these libraries provide a modular foundation for building enterprise data processing applications.

---

# License

MIT
