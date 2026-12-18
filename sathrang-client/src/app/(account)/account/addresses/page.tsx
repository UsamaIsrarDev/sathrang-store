import type { Metadata } from 'next';
import { AddressesView } from '@/features/addresses/components/AddressesView';

export const metadata: Metadata = { title: 'Your addresses' };

export default function AddressesPage() {
  return <AddressesView />;
}
