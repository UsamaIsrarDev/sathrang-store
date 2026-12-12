import { SetMetadata } from '@nestjs/common';

export const RAW_RESPONSE_KEY = 'rawResponse';

/**
 * Sends the handler's return value as it is, without the `{ data }` wrapper.
 * Use it only for endpoints whose contract is not the standard envelope, such
 * as the health check that uptime monitors read.
 */
export const RawResponse = () => SetMetadata(RAW_RESPONSE_KEY, true);
