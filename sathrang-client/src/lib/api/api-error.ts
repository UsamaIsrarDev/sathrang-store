export type ApiErrorDetail = { field: string; message: string };

/** Every failed request becomes this. `statusCode` 0 means the API was not reached. */
export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly error: string,
    message: string,
    readonly details: ApiErrorDetail[] = [],
    readonly requestId?: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static async from(response: Response): Promise<ApiError> {
    const body = (await response.json().catch(() => null)) as Partial<ApiError> | null;
    return new ApiError(
      response.status,
      body?.error ?? 'UNKNOWN_ERROR',
      body?.message ?? 'Something went wrong',
      body?.details,
      body?.requestId,
      Number(response.headers.get('Retry-After')) || undefined,
    );
  }
}
