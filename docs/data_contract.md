# Data Contract: Fixed-Width User File and MySQL

This document records both sides of the current user-import contract. Keep the text-file layout and database schema separate; they serve different purposes.

## TypeScript interface

From `src/user/user.ts`:

```ts
export interface User {
  id: string
  username: string
  email?: string
  phone?: string
  status?: boolean
  createdDate?: string
}
```

## Fixed-width metadata

The same file defines `userModel: FixedLengthAttributes`:

| Order | Property      | Width | Required | Extra metadata         |
| ----: | ------------- | ----: | -------- | ---------------------- |
|     1 | `id`          |    11 | Yes      | `key: true`            |
|     2 | `username`    |    10 | Yes      | —                      |
|     3 | `email`       |    31 | Yes      | —                      |
|     4 | `phone`       |    20 | No       | —                      |
|     5 | `status`      |     5 | No       | No explicit model type |
|     6 | `createdDate` |    10 | No       | `type: "date"`         |

The declared widths total 87 characters. If `FixedLengthTransformer` consumes fields in declaration order, the implied offsets are:

| Property      | Implied 1-based positions |
| ------------- | ------------------------: |
| `id`          |                      1-11 |
| `username`    |                     12-21 |
| `email`       |                     22-52 |
| `phone`       |                     53-72 |
| `status`      |                     73-77 |
| `createdDate` |                     78-87 |

These positions are derived from the `userModel` declaration. Confirm that the installed `import-service` version honors property insertion order before treating offsets as an externally guaranteed file specification. The repository does not define delimiters, character encoding, padding rules, whitespace handling, or malformed-row behavior.

### Requiredness distinction

`email` has `?` in the TypeScript interface, but `userModel.email.required` is `true`. The SQL column is also `not null`. The validator is configured from `userModel`, not from TypeScript optional syntax. Preserve the model's required flag unless a data-contract change is requested.

## Database schema supplied with the project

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

The writer is configured as follows:

```ts
export class UserWriter extends MySQLWriter<User> {
  constructor(pool: Pool) {
    super(pool, "userimport", userModel, true)
  }
}
```

The repository does not contain the `MySQLWriter` implementation or explicit field mapping.

## Differences that require deliberate decisions

| Concern       | Import model                                     | Database               | What to verify before changing                                                             |
| ------------- | ------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------ |
| `id`          | 11 input characters                              | `varchar(45)`          | Whether the import format intentionally limits identifiers to 11 characters                |
| `username`    | 10 input characters                              | `varchar(45)`          | Whether the file format or the business rule imposes the shorter limit                     |
| `email`       | 31 input characters; required in model           | `varchar(45) not null` | Which length is the authoritative business constraint                                      |
| `phone`       | 20 input characters                              | `varchar(45)`          | Whether longer file values should be accepted in a future format                           |
| `status`      | TypeScript `boolean`; width 5; no model `type`   | `varchar(45)`          | Accepted source tokens, boolean conversion, and stored string values                       |
| `createdDate` | TypeScript `string`; width 10; model type `date` | `createddate datetime` | Date parsing format, time-zone policy, and datetime time component                         |
| Column naming | `createdDate`                                    | `createddate`          | Whether the installed writer resolves the property to this column without explicit mapping |

The SQL varchar limits are all 45, while the fixed-width input slots are shorter. The input widths should not be copied into SQL migrations, nor should SQL capacities be used to change the text layout without an agreed file-format revision.

## Components consuming the model

`userModel` is shared by:

- `UserTransformer`, via `new FixedLengthTransformer<User>(userModel)`.
- `UserValidator`, via `new Validator<User>(userModel, true)`.
- `UserWriter`, via `new MySQLWriter<User>(pool, "userimport", userModel, true)`.

A field change can therefore affect parsing, validation, and persistence together. Review all three paths when modifying the model.

## Decisions not specified by the source

Do not infer any of the following from the current code alone:

- Exact accepted values or conversion rules for `status`.
- Whether empty strings become `null`, `undefined`, or remain empty strings.
- Date parser format or datetime default time.
- Whether duplicate primary keys fail, update existing rows, or are ignored.
- Whether writes use a transaction or are atomic per record, file, or whole directory.
- Whether malformed rows are skipped, retried, or written to an error file in a particular format.

Resolve these by inspecting the installed dependency source/type declarations, consulting authoritative package documentation, or adding integration tests against the intended MySQL version.
