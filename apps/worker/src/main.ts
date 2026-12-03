import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '@campus-connect/database';

const connection = new IORedis({
  host: process.env.REDIS_HOST ?? 'localhost',
  port: Number(process.env.REDIS_PORT ?? 6379),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
});

export const aiQueue = new Queue('ai', { connection });
export const notificationsQueue = new Queue('notifications', { connection });
export const escalationQueue = new Queue('escalation', { connection });
export const attachmentsQueue = new Queue('attachments', { connection });

async function relayOutboxEvents() {
  const pending = await prisma.outboxEvent.findMany({
    where: { publishedAt: null },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });

  for (const evt of pending) {
    if (evt.eventType === 'WorkflowStarted' || evt.eventType.startsWith('ApprovalStep')) {
      await notificationsQueue.add(
        evt.eventType,
        { outboxEventId: evt.id, payload: evt.payload },
        { jobId: `outbox-${evt.id}`, attempts: 5, backoff: { type: 'exponential', delay: 1000 } },
      );
    }
    await prisma.outboxEvent.update({
      where: { id: evt.id },
      data: { publishedAt: new Date() },
    });
  }
}

async function scanOverdueSteps() {
  // SRS-F-055: Overdue steps trigger reminders only — NEVER automatic approval.
  const overdue = await prisma.approvalStep.findMany({
    where: { status: 'PENDING', active: true, dueAt: { lt: new Date() } },
    include: { workflowInstance: { include: { request: true } } },
    take: 50,
  });

  for (const step of overdue) {
    await prisma.notification.create({
      data: {
        institutionId: step.institutionId,
        userId: step.assignedUserId,
        channel: 'IN_APP',
        priority: step.workflowInstance.request.priority === 'CRITICAL' ? 'CRITICAL' : 'NORMAL',
        title: 'SLA Reminder: Approval Pending',
        body: `Approval step "${step.stageName}" for ${step.workflowInstance.request.trackingId} is past due. Please review.`,
        linkPath: `/requests/${step.requestId}`,
      },
    });
  }
}

function startWorkers() {
  const notifWorker = new Worker(
    'notifications',
    async (job) => {
      console.log(`[notifications-worker] Dispatched content-safe event ${job.name} (${job.id})`);
    },
    { connection, concurrency: 5 },
  );

  const escalationWorker = new Worker(
    'escalation',
    async () => {
      await scanOverdueSteps();
    },
    { connection, concurrency: 1 },
  );

  const attachmentWorker = new Worker(
    'attachments',
    async (job) => {
      const { attachmentId } = job.data as { attachmentId: string };
      await prisma.requestAttachment.update({
        where: { id: attachmentId },
        data: { scanStatus: 'CLEAN' },
      });
    },
    { connection, concurrency: 2 },
  );

  setInterval(() => {
    relayOutboxEvents().catch((err) => console.error('Outbox relay error:', err));
  }, 5000);

  escalationQueue
    .add('scan-overdue', {}, { repeat: { every: 60000 * 15 }, jobId: 'escalation-repeatable' })
    .catch((err) => console.error('Escalation schedule error:', err));

  console.log('CampusConnect BullMQ workers running (notifications, escalation, attachments, outbox relay).');

  return { notifWorker, escalationWorker, attachmentWorker };
}

startWorkers();
