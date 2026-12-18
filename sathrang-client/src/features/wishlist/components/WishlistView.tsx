'use client';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useWishlist } from '../hooks/useWishlist';
import { useWishlistMutations } from '../hooks/useWishlistMutations';
import { wishlistErrorMessage } from '../wishlist-state';
import { WishlistCard } from './WishlistCard';

/** The saved products as a grid, with Add to cart and Remove. */
export function WishlistView() {
  const { entries, isLoading, error, refetch } = useWishlist();
  const { remove } = useWishlistMutations();
  // The product being removed right now, so only its card is busy.
  const removingId = remove.isPending ? remove.variables : null;

  return (
    <div className="space-y-6">
      <h1 className="text-4xl">Your wishlist</h1>

      {isLoading && (
        <p role="status" className="text-muted">
          Loading your wishlist…
        </p>
      )}

      {Boolean(error) && entries.length === 0 && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-danger">{wishlistErrorMessage(error)}</p>
          <Button type="button" onClick={refetch}>
            Try again
          </Button>
        </div>
      )}

      {remove.error && (
        <p role="alert" className="text-danger">
          {wishlistErrorMessage(remove.error)}
        </p>
      )}

      {!isLoading && !error && entries.length === 0 && (
        <EmptyState
          title="Your wishlist is empty"
          description="Save the products you like with the heart on their page, and find them here."
          action={{ href: '/', label: 'Start shopping' }}
        />
      )}

      {entries.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
          {entries.map((product) => (
            <WishlistCard
              key={product.id}
              product={product}
              removing={removingId === product.id}
              onRemove={() => remove.mutate(product.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
