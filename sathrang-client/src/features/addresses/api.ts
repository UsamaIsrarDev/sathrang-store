import { api } from '@/lib/api/client';
import type { Address, AddressInput } from './types';

/** `['addresses', ownerId]`: logging out removes the cache, and each customer has their own. */
export const addressKeys = {
  all: ['addresses'] as const,
  of: (owner: string) => ['addresses', owner] as const,
};

export const fetchAddresses = () => api<Address[]>('/me/addresses');

export const createAddress = (body: AddressInput) =>
  api<Address>('/me/addresses', { method: 'POST', body });
