import { HERO } from '@/config/site';

/** The opening block of the home page. Plain text on the surface colour; banners come later. */
export function Hero() {
  return (
    <section className="rounded-lg bg-surface px-6 py-12 text-center md:py-20">
      <h1 className="text-4xl md:text-6xl">{HERO.title}</h1>
      <p className="mx-auto mt-4 max-w-xl text-muted">{HERO.text}</p>
      <a
        href={HERO.cta.href}
        className="mt-6 inline-flex min-h-11 items-center rounded-md bg-primary px-6 text-sm font-medium text-on-primary hover:bg-primary-hover"
      >
        {HERO.cta.label}
      </a>
    </section>
  );
}
