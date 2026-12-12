import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { randomBytes } from 'node:crypto';

/**
 * Password hashing with argon2id and the library defaults (the same as the
 * seed script, and the OWASP minimum parameters).
 */
@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      // A malformed stored hash is a failed login, not a server crash.
      return false;
    }
  }

  /**
   * Does the same work as a real check against a hash nobody can match. Login
   * calls it for an unknown email, so the response time does not reveal whether
   * an account exists.
   */
  async verifyDummy(password: string): Promise<false> {
    this.dummyHash ??= hash(randomBytes(32).toString('hex'));
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
