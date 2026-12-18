'use client';

import { Button } from '@/components/ui/Button';
import { useProfile } from '../hooks/useProfile';
import { profileErrorMessage } from '../profile-form';
import { DevicesSection } from './DevicesSection';
import { PasswordForm } from './PasswordForm';
import { ProfileDetailsForm } from './ProfileDetailsForm';

/** The profile page: the details, the password and the devices. */
export function ProfileView() {
  const { profile, isLoading, error, refetch } = useProfile();

  return (
    <div className="space-y-10">
      <h1 className="text-4xl">Your profile</h1>

      {isLoading && (
        <p role="status" className="text-muted">
          Loading your profile…
        </p>
      )}

      {Boolean(error) && !profile && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-danger">{profileErrorMessage(error)}</p>
          <Button type="button" onClick={refetch}>
            Try again
          </Button>
        </div>
      )}

      {/* The password and the devices do not need the profile, so they work even if it failed to load. */}
      {profile && <ProfileDetailsForm profile={profile} />}
      {!isLoading && <PasswordForm />}
      {!isLoading && <DevicesSection />}
    </div>
  );
}
