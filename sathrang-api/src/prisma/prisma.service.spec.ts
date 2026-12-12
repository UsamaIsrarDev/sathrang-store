import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service';

const DATABASE_URL =
  'postgresql://sathrang:sathrang_dev_password@localhost:5432/sathrang';

function createService(values: Record<string, string> = {}) {
  const config = new ConfigService({ DATABASE_URL, ...values });
  return new PrismaService(config);
}

describe('PrismaService', () => {
  it('exposes the Prisma client methods', () => {
    const service = createService();
    expect(typeof service.$queryRaw).toBe('function');
    expect(typeof service.$disconnect).toBe('function');
  });

  it('refuses to be created without DATABASE_URL', () => {
    const original = process.env['DATABASE_URL'];
    delete process.env['DATABASE_URL'];
    try {
      const config = new ConfigService({});
      expect(() => new PrismaService(config)).toThrow(/DATABASE_URL/);
    } finally {
      if (original !== undefined) {
        process.env['DATABASE_URL'] = original;
      }
    }
  });

  it('disconnects when the app shuts down', async () => {
    const service = createService();
    const disconnect = jest
      .spyOn(service, '$disconnect')
      .mockResolvedValue(undefined);

    await service.onModuleDestroy();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
