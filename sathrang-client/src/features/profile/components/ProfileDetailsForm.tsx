'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { CountrySelect } from '@/components/ui/CountrySelect';
import { Input } from '@/components/ui/Input';
import { ApiError } from '@/lib/api/api-error';
import { useUpdateProfile } from '../hooks/useProfile';
import { profileErrorMessage, toProfilePatch, valuesFromProfile } from '../profile-form';
import { profileSchema, type ProfileValues } from '../schemas';
import type { Profile } from '../types';

const FIELDS = ['firstName', 'lastName', 'phone', 'country'];

/** The name, phone and country. The email is shown but cannot be changed yet. */
export function ProfileDetailsForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  const [notice, setNotice] = useState<string | null>(null);
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema) as unknown as Resolver<ProfileValues>,
    defaultValues: valuesFromProfile(profile),
  });
  const { register, formState } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setNotice(null);
    const patch = toProfilePatch(values, profile);
    if (!patch) {
      setNotice('There is nothing to save.');
      return;
    }
    try {
      const saved = await update.mutateAsync(patch);
      // The form shows what was saved, so the next save compares with it.
      form.reset(valuesFromProfile(saved));
      setNotice('Your details are saved.');
    } catch (failure) {
      if (!(failure instanceof ApiError)) throw failure;
      const fields = failure.details.filter((detail) => FIELDS.includes(detail.field));
      fields.forEach((d) => form.setError(d.field as Path<ProfileValues>, { message: d.message }));
      if (fields.length === 0) form.setError('root', { message: profileErrorMessage(failure) });
    }
  });

  return (
    <section aria-labelledby="details-heading" className="space-y-4">
      <h2 id="details-heading" className="text-2xl">
        Your details
      </h2>
      <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-4">
        {errors.root && (
          <p role="alert" className="text-danger">
            {errors.root.message}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" autoComplete="given-name" error={errors.firstName?.message} {...register('firstName')} />
          <Input label="Last name" autoComplete="family-name" error={errors.lastName?.message} {...register('lastName')} />
        </div>
        <div>
          <Input label="Email" type="email" value={profile.email} readOnly autoComplete="email" />
          <p className="mt-1 text-sm text-muted">Your email cannot be changed yet.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Phone (optional)"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <CountrySelect
            label="Country (optional)"
            placeholder="No country"
            autoComplete="country"
            error={errors.country?.message}
            {...register('country')}
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={isSubmitting}>
            Save details
          </Button>
          {notice && (
            <p role="status" className="text-sm text-muted">
              {notice}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
