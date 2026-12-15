import { jobIdOf } from './mail-jobs';

describe('jobIdOf', () => {
  it('is the same for the same email, so adding it twice keeps one job', () => {
    expect(jobIdOf({ type: 'order-paid', orderId: 'o1' })).toBe(
      jobIdOf({ type: 'order-paid', orderId: 'o1' }),
    );
  });

  it('differs by email type and by order', () => {
    const ids = [
      jobIdOf({ type: 'order-paid', orderId: 'o1' }),
      jobIdOf({ type: 'order-shipped', orderId: 'o1' }),
      jobIdOf({ type: 'order-paid', orderId: 'o2' }),
    ];
    expect(new Set(ids).size).toBe(3);
  });

  it('gives each tracking correction its own id', () => {
    const first = jobIdOf({
      type: 'tracking-corrected',
      orderId: 'o1',
      changeId: 'c1',
    });
    const second = jobIdOf({
      type: 'tracking-corrected',
      orderId: 'o1',
      changeId: 'c2',
    });
    expect(first).not.toBe(second);
  });

  it('never has a colon, which BullMQ refuses in an id', () => {
    for (const job of [
      { type: 'order-paid', orderId: 'a-b' },
      { type: 'tracking-corrected', orderId: 'a', changeId: 'b' },
    ] as const) {
      expect(jobIdOf(job)).not.toContain(':');
    }
  });
});
