import { TRUST_POINTS } from '@/config/site';

/** Why shop here. The words are fixed copy in `config/site.ts`, not API data. */
export function TrustPoints() {
  return (
    <section aria-labelledby="home-trust" className="rounded-lg bg-surface px-6 py-10">
      <h2 id="home-trust" className="text-3xl">
        Why shop with us
      </h2>
      <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {TRUST_POINTS.map((point) => (
          <li key={point.title}>
            <h3 className="text-xl">{point.title}</h3>
            <p className="mt-2 text-sm text-muted">{point.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
