export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Не найдено') => new ApiError(404, 'NOT_FOUND', what);
export const forbidden = (msg = 'Нет доступа') => new ApiError(403, 'FORBIDDEN', msg);
export const badRequest = (code: string, msg: string, details?: unknown) =>
  new ApiError(400, code, msg, details);
export const conflict = (code: string, msg: string) => new ApiError(409, code, msg);
