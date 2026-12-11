import { ExceptionHandler, ImportService, SimpleMap } from "import-service"
import { UserErrorHandler, UserTransformer, UserValidator, UserWriter } from "./port"
import { User } from "./user"

export class UserImportService extends ImportService<User, string> {
  constructor(
    filename: string,
    read: AsyncIterable<string>,
    transformer: UserTransformer,
    writer: UserWriter,
    exceptionHandler: ExceptionHandler<string>,
    logInfo: (msg: string, m?: SimpleMap) => void,
    progressSize: number = 1000,
    validator: UserValidator,
    errorHandler: UserErrorHandler,
  ) {
    super(1, filename, read, transformer, writer, exceptionHandler, logInfo, progressSize, validator, errorHandler)
  }
}
