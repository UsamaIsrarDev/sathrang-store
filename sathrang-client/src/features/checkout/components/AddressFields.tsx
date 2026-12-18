import type { UseFormRegisterReturn } from 'react-hook-form';
import { CountrySelect } from '@/components/ui/CountrySelect';
import { Input } from '@/components/ui/Input';
import type { AddressValues } from '@/features/addresses/schemas';

export type AddressFieldName = keyof AddressValues | 'email';

type Props = {
  /** Registers one field of the form. The delivery and the billing address use the same fields. */
  field: (name: keyof AddressValues) => UseFormRegisterReturn;
  errors: Partial<Record<AddressFieldName, { message?: string }>>;
  /** A guest also gives an email, for the confirmation and the tracking page. */
  email?: UseFormRegisterReturn;
  /** Tells the browser which address it is filling in. */
  section?: 'shipping' | 'billing';
};

export function AddressFields({ field, errors, email, section = 'shipping' }: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {email && (
        <div className="sm:col-span-2">
          <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...email} />
        </div>
      )}
      <div className="sm:col-span-2">
        <Input label="Full name" autoComplete={`${section} name`} error={errors.fullName?.message} {...field('fullName')} />
      </div>
      <div className="sm:col-span-2">
        <Input label="Address" autoComplete={`${section} address-line1`} error={errors.line1?.message} {...field('line1')} />
      </div>
      <div className="sm:col-span-2">
        <Input label="Apartment, suite (optional)" autoComplete={`${section} address-line2`} error={errors.line2?.message} {...field('line2')} />
      </div>
      <Input label="City" autoComplete={`${section} address-level2`} error={errors.city?.message} {...field('city')} />
      <Input label="Region or state (optional)" autoComplete={`${section} address-level1`} error={errors.region?.message} {...field('region')} />
      <Input label="Postal code" autoComplete={`${section} postal-code`} error={errors.postalCode?.message} {...field('postalCode')} />
      <CountrySelect label="Country" placeholder="Select a country" autoComplete={`${section} country`} error={errors.country?.message} {...field('country')} />
      <div className="sm:col-span-2">
        <Input label="Phone (optional)" type="tel" autoComplete={`${section} tel`} error={errors.phone?.message} {...field('phone')} />
      </div>
    </div>
  );
}
