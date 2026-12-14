import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import {
  assertAdjustment,
  MANUAL_TYPES,
  MAX_STOCK,
  outOfRangeMessage,
} from './inventory-rules';

function field(run: () => void): string | undefined {
  try {
    run();
  } catch (error) {
    const response = (error as FieldValidationException).getResponse() as {
      details: { field: string }[];
    };
    return response.details[0]?.field;
  }
  return undefined;
}

describe('assertAdjustment', () => {
  it('lets staff write only ADJUSTMENT, PURCHASE and RETURN', () => {
    expect([...MANUAL_TYPES].sort()).toEqual([
      'ADJUSTMENT',
      'PURCHASE',
      'RETURN',
    ]);
  });

  it('refuses a change of 0', () => {
    expect(field(() => assertAdjustment('PURCHASE', 0, null))).toBe('quantity');
    expect(field(() => assertAdjustment('ADJUSTMENT', 0, 'x'))).toBe(
      'quantity',
    );
  });

  it('refuses to remove stock with PURCHASE or RETURN', () => {
    expect(field(() => assertAdjustment('PURCHASE', -1, null))).toBe(
      'quantity',
    );
    expect(field(() => assertAdjustment('RETURN', -1, null))).toBe('quantity');
  });

  it('allows an ADJUSTMENT in both directions when it has a note', () => {
    expect(
      field(() => assertAdjustment('ADJUSTMENT', -3, 'Damaged')),
    ).toBeUndefined();
    expect(
      field(() => assertAdjustment('ADJUSTMENT', 3, 'Found')),
    ).toBeUndefined();
  });

  it('needs a note for an ADJUSTMENT, but not for the others', () => {
    expect(field(() => assertAdjustment('ADJUSTMENT', 3, undefined))).toBe(
      'note',
    );
    expect(field(() => assertAdjustment('ADJUSTMENT', 3, null))).toBe('note');
    expect(field(() => assertAdjustment('ADJUSTMENT', 3, ''))).toBe('note');
    expect(field(() => assertAdjustment('PURCHASE', 10, null))).toBeUndefined();
    expect(
      field(() => assertAdjustment('RETURN', 1, undefined)),
    ).toBeUndefined();
  });
});

describe('outOfRangeMessage', () => {
  it('explains a removal that is too big', () => {
    expect(outOfRangeMessage(-5, 3)).toBe(
      'Only 3 in stock, so 5 cannot be removed',
    );
  });

  it('explains an addition that is too big', () => {
    expect(outOfRangeMessage(10, MAX_STOCK - 2)).toContain(`${MAX_STOCK}`);
  });
});
