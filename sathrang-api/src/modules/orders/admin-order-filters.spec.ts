import { buildOrderWhere } from './admin-order-filters';

describe('buildOrderWhere', () => {
  it('has no conditions without filters', () => {
    expect(buildOrderWhere({})).toEqual({});
  });

  it('filters by status', () => {
    expect(buildOrderWhere({ status: 'PAID' })).toEqual({ status: 'PAID' });
  });

  it('includes the whole last day', () => {
    expect(buildOrderWhere({ from: '2026-12-01', to: '2026-12-15' })).toEqual({
      placedAt: {
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lt: new Date('2026-12-16T00:00:00.000Z'),
      },
    });
  });

  it('takes one side of the range alone', () => {
    expect(buildOrderWhere({ from: '2026-12-01' })).toEqual({
      placedAt: { gte: new Date('2026-12-01T00:00:00.000Z') },
    });
    expect(buildOrderWhere({ to: '2026-12-31' })).toEqual({
      placedAt: { lt: new Date('2027-01-01T00:00:00.000Z') },
    });
  });

  it('allows one single day', () => {
    expect(
      buildOrderWhere({ from: '2026-12-15', to: '2026-12-15' }),
    ).toHaveProperty('placedAt.lt', new Date('2026-12-16T00:00:00.000Z'));
  });

  it('refuses a range that ends before it starts', () => {
    expect(() =>
      buildOrderWhere({ from: '2026-12-15', to: '2026-12-01' }),
    ).toThrow('Validation failed');
  });

  it('searches a number as an order number and as part of an email', () => {
    expect(buildOrderWhere({ search: ' #1042 ' })).toEqual({
      OR: [
        { email: { contains: '1042', mode: 'insensitive' } },
        { number: 1042 },
      ],
    });
  });

  it('searches text only in the email', () => {
    expect(buildOrderWhere({ search: 'Anna@' })).toEqual({
      OR: [{ email: { contains: 'Anna@', mode: 'insensitive' } }],
    });
  });

  it('does not treat a number too large for the column as an order number', () => {
    const where = buildOrderWhere({ search: '12345678901' });
    expect(where.OR).toHaveLength(1);
  });

  it('ignores a search that is only spaces', () => {
    expect(buildOrderWhere({ search: '   ' })).toEqual({});
  });
});
