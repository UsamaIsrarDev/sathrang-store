import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with argon2id and verifies the right password', async () => {
    const hash = await service.hash('Str0ng!Passw0rd');

    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(service.verify(hash, 'Str0ng!Passw0rd')).resolves.toBe(true);
  });

  it('gives a different hash each time (random salt)', async () => {
    const [a, b] = await Promise.all([
      service.hash('Str0ng!Passw0rd'),
      service.hash('Str0ng!Passw0rd'),
    ]);

    expect(a).not.toBe(b);
  });

  it('rejects a wrong password', async () => {
    const hash = await service.hash('Str0ng!Passw0rd');

    await expect(service.verify(hash, 'Str0ng!Passw0rd ')).resolves.toBe(false);
  });

  it('treats a malformed stored hash as a failed check', async () => {
    await expect(service.verify('not-a-hash', 'whatever')).resolves.toBe(false);
  });

  it('always fails the dummy check, and reuses one dummy hash', async () => {
    await expect(service.verifyDummy('anything')).resolves.toBe(false);
    await expect(service.verifyDummy('anything')).resolves.toBe(false);
  });
});
