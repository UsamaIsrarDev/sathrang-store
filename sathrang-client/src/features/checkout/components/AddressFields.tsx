import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Input } from '@/components/ui/Input';
import type { AddressStepValues } from '../schemas';

type Props = {
  register: UseFormRegister<AddressStepValues>;
  errors: FieldErrors<AddressStepValues>;
  /** A guest also gives an email, for the confirmation and the tracking page. */
  withEmail: boolean;
};

export function AddressFields({ register, errors, withEmail }: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {withEmail && (
        <div className="sm:col-span-2">
          <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        </div>
      )}
      <div className="sm:col-span-2">
        <Input label="Full name" autoComplete="shipping name" error={errors.fullName?.message} {...register('fullName')} />
      </div>
      <div className="sm:col-span-2">
        <Input label="Address" autoComplete="shipping address-line1" error={errors.line1?.message} {...register('line1')} />
      </div>
      <div className="sm:col-span-2">
        <Input label="Apartment, suite (optional)" autoComplete="shipping address-line2" error={errors.line2?.message} {...register('line2')} />
      </div>
      <Input label="City" autoComplete="shipping address-level2" error={errors.city?.message} {...register('city')} />
      <Input label="Region or state (optional)" autoComplete="shipping address-level1" error={errors.region?.message} {...register('region')} />
      <Input label="Postal code" autoComplete="shipping postal-code" error={errors.postalCode?.message} {...register('postalCode')} />
      <Input label="Country code (for example IT)" autoComplete="shipping country" maxLength={2} error={errors.country?.message} {...register('country')} />
      <div className="sm:col-span-2">
        <Input label="Phone (optional)" type="tel" autoComplete="shipping tel" error={errors.phone?.message} {...register('phone')} />
      </div>
    </div>
  );
}
