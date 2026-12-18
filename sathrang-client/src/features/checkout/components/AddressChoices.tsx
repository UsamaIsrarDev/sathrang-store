import type { Address } from '@/features/addresses/types';
import { addressLines, NEW_ADDRESS } from '../checkout-state';
import { ChoiceCard } from './ChoiceCard';

type Props = {
  /** The radio group: the delivery and the billing list must not share it. */
  name: string;
  addresses: Address[];
  selected: string;
  onSelect: (value: string) => void;
};

/** The saved addresses of a customer as cards, and "Use a new address" after them. */
export function AddressChoices({ name, addresses, selected, onSelect }: Props) {
  return (
    <>
      {addresses.map((address) => (
        <ChoiceCard
          key={address.id}
          name={name}
          value={address.id}
          checked={selected === address.id}
          onSelect={onSelect}
        >
          {addressLines(address).map((line, index) => (
            <span key={index} className={index === 0 ? 'block font-medium' : 'block text-sm'}>
              {line}
            </span>
          ))}
        </ChoiceCard>
      ))}
      <ChoiceCard name={name} value={NEW_ADDRESS} checked={selected === NEW_ADDRESS} onSelect={onSelect}>
        <span className="font-medium">Use a new address</span>
      </ChoiceCard>
    </>
  );
}
