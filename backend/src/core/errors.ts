// Domain errors carry an HTTP status so routes can map them directly.

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string) => new AppError(400, 'BAD_REQUEST', msg);
export const unauthorized = (msg = 'Login required') => new AppError(401, 'UNAUTHORIZED', msg);
export const forbidden = (msg = 'Your role cannot do this') => new AppError(403, 'FORBIDDEN', msg);
export const notFound = (msg: string) => new AppError(404, 'NOT_FOUND', msg);
export const conflict = (code: string, msg: string) => new AppError(409, code, msg);
export const unprocessable = (msg: string) => new AppError(422, 'INVALID_CLEARANCE', msg);
