'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { ProductImage } from '../types';

type Props = { images: ProductImage[]; title: string };

export function ProductGallery({ images, title }: Props) {
  const [index, setIndex] = useState(0);
  const current = images[index] ?? images[0];

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-md bg-surface">
        {current && (
          <Image
            src={current.url}
            alt={current.alt ?? title}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            loading="eager"
            fetchPriority="high"
            className="object-cover"
          />
        )}
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {images.map((image, i) => (
            <li key={image.url}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                aria-pressed={image === current}
                className={`relative block size-20 overflow-hidden rounded-md border-2 ${
                  image === current ? 'border-primary' : 'border-transparent'
                }`}
              >
                <Image src={image.url} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
