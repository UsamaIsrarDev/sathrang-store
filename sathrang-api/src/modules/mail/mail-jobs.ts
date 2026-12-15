/**
 * The emails that go through the queue. A job holds ids only: the worker reads
 * the order when it runs, so the email shows what is true then, and no address
 * or name is kept in Redis.
 */
export type MailJob =
  | { type: 'order-paid'; orderId: string }
  | { type: 'order-shipped'; orderId: string }
  /** `changeId` is the history row of the correction, one email per correction. */
  | { type: 'tracking-corrected'; orderId: string; changeId: string };

/**
 * The job id makes adding the same email twice harmless: BullMQ keeps one job
 * per id. (No colons: BullMQ does not allow them in an id.)
 */
export function jobIdOf(job: MailJob): string {
  switch (job.type) {
    case 'order-paid':
    case 'order-shipped':
      return `${job.type}-${job.orderId}`;
    case 'tracking-corrected':
      return `${job.type}-${job.changeId}`;
  }
}
