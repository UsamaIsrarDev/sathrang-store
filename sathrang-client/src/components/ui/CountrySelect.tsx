import type { ComponentProps } from 'react';
import { COUNTRIES } from '@/lib/countries';
import { Select } from './Select';

type Props = Omit<ComponentProps<typeof Select>, 'children'> & {
  /** The first option, which has no value: "Select a country" or "No country". */
  placeholder: string;
};

/**
 * Every country the API accepts, by name, with the code as the value. One component for
 * checkout, the addresses and the profile, so the forms cannot disagree.
 */
export function CountrySelect({ placeholder, ...props }: Props) {
  return (
    <Select {...props}>
      <option value="">{placeholder}</option>
      {COUNTRIES.map((country) => (
        <option key={country.code} value={country.code}>
          {country.name}
        </option>
      ))}
    </Select>
  );
}
