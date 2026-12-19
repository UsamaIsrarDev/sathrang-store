'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ORDERS_PATH } from '../list-params';
import { useTrackOrder } from '../hooks/useTrackOrder';
import { TrackedOrderResult } from './TrackedOrderResult';

/** For a visitor who bought without an account: type the number and the email, see the order. */
export function TrackOrderView() {
  const { form, onSubmit, order } = useTrackOrder();
  const { errors, isSubmitting } = form.formState;

  return (
    <>
      <p className="text-muted">
        Enter the order number and the email address you used at checkout. Both are in your confirmation email.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-6 max-w-sm space-y-4">
        {errors.root && (
          <p role="alert" className="text-danger">
            {errors.root.message}
          </p>
        )}
        <Input
          label="Order number"
          inputMode="numeric"
          autoComplete="off"
          error={errors.number?.message}
          {...form.register('number')}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          Track order
        </Button>
        <p className="text-sm">
          Have an account?{' '}
          <Link href={ORDERS_PATH} className="text-primary underline">
            See all your orders
          </Link>
        </p>
      </form>

      {order && <TrackedOrderResult key={order.number} order={order} />}
    </>
  );
}
