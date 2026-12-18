import { api } from '@/lib/api/client';
import type { Address, AddressInput, AddressPatch } from './types';

/** `['addresses', ownerId]`: logging out removes the cache, and each customer has their own. */
export const addressKeys = {
  all: ['addresses'] as const,
  of: (owner: string) => ['addresses', owner] as const,
};

export const fetchAddresses = () => api<Address[]>('/me/addresses');

export const createAddress = (body: AddressInput) =>
  api<Address>('/me/addresses', { method: 'POST', body });

/** Changes only the fields in `body`. Making an address the default takes the flag from the old one. */
export const updateAddress = (id: string, body: AddressPatch) =>
  api<Address>(`/me/addresses/${id}`, { method: 'PATCH', body });

export const deleteAddress = (id: string) => api<void>(`/me/addresses/${id}`, { method: 'DELETE' });
