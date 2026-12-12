import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export type ServiceState = 'up' | 'down';

// A stopped or unreachable database must answer "down" quickly,
// not keep the health request hanging until the monitor gives up.
const DATABASE_TIMEOUT_MS = 2000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Asks PostgreSQL for `SELECT 1`. Never throws: any error or timeout is
   * reported as `down`, so the health endpoint can always answer.
   */
  async checkDatabase(): Promise<ServiceState> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Database check timed out')),
        DATABASE_TIMEOUT_MS,
      );
    });

    try {
      await Promise.race([this.prisma.$queryRaw`SELECT 1`, timeout]);
      return 'up';
    } catch (error) {
      // Only the error type and code are logged. Error messages can contain
      // connection details, and DATABASE_URL holds the password.
      const code = (error as { code?: unknown }).code;
      const name = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(
        `Database check failed (${name}${typeof code === 'string' ? `, ${code}` : ''})`,
      );
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
