import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@campus-connect/database';
import {
  AppointmentStatus,
  CommentVisibility,
  RequestStatus,
} from '@campus-connect/shared-types';
import {
  ProposeAppointmentSchema,
  UpdateAppointmentStatusSchema,
} from '@campus-connect/validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { AuditService } from '../audit/audit.module';

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listForUser(user: AuthenticatedUser) {
    return this.prisma.appointment.findMany({
      where: {
        institutionId: user.institutionId,
        OR: [{ studentId: user.userId }, { authorityId: user.userId }],
      },
      include: {
        request: { select: { id: true, trackingId: true, title: true, priority: true } },
        authority: { select: { id: true, fullName: true, email: true } },
        student: { select: { id: true, fullName: true, registrationNumber: true } },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  async propose(
    user: AuthenticatedUser,
    input: { requestId: string; authorityId: string; slotId: string; notes?: string },
  ) {
    const reqRecord = await this.prisma.request.findFirst({
      where: { id: input.requestId, institutionId: user.institutionId },
    });
    if (!reqRecord) throw new NotFoundException('Request not found');

    // Appointment gating check (SRS-F-063)
    const eligibleStatuses = new Set<string>([
      RequestStatus.APPOINTMENT_PENDING,
      RequestStatus.APPOINTMENT_SCHEDULED,
      RequestStatus.IN_PROGRESS,
    ]);
    if (!eligibleStatuses.has(reqRecord.status)) {
      throw new ConflictException(
        `Appointments can only be scheduled after approval completion (current status: ${reqRecord.status})`,
      );
    }

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const slot = await tx.availabilitySlot.findFirst({
        where: {
          id: input.slotId,
          institutionId: user.institutionId,
          authorityId: input.authorityId,
        },
      });
      if (!slot) throw new NotFoundException('Availability slot not found');

      // Double-booking prevention via atomic optimistic lock (SRS-F-061)
      const locked = await tx.availabilitySlot.updateMany({
        where: { id: slot.id, isBooked: false, version: slot.version },
        data: { isBooked: true, version: { increment: 1 } },
      });
      if (locked.count !== 1) {
        throw new ConflictException('Slot is already booked');
      }

      const appointment = await tx.appointment.create({
        data: {
          institutionId: user.institutionId,
          requestId: reqRecord.id,
          authorityId: input.authorityId,
          studentId: reqRecord.studentId,
          slotId: slot.id,
          startTime: slot.startTime,
          endTime: slot.endTime,
          meetingType: slot.meetingType,
          locationOrLink: slot.locationOrLink,
          status:
            user.userId === input.authorityId
              ? AppointmentStatus.CONFIRMED
              : AppointmentStatus.PROPOSED,
          notes: input.notes ?? null,
        },
        include: {
          authority: { select: { id: true, fullName: true } },
          student: { select: { id: true, fullName: true } },
        },
      });

      await tx.request.update({
        where: { id: reqRecord.id },
        data: { status: RequestStatus.APPOINTMENT_SCHEDULED },
      });

      await tx.requestTimelineEvent.create({
        data: {
          institutionId: user.institutionId,
          requestId: reqRecord.id,
          eventType: 'APPOINTMENT_PROPOSED',
          title: 'Appointment Scheduled',
          description: `Appointment ${appointment.status.toLowerCase()} for ${slot.startTime.toISOString()}.`,
          actorId: user.userId,
          actorName: user.fullName,
          visibility: CommentVisibility.STUDENT_VISIBLE,
        },
      });

      const notifyUserId =
        user.userId === reqRecord.studentId ? input.authorityId : reqRecord.studentId;
      await tx.notification.create({
        data: {
          institutionId: user.institutionId,
          userId: notifyUserId,
          channel: 'IN_APP',
          priority: 'NORMAL',
          title: 'Appointment Update',
          body: `An appointment for ${reqRecord.trackingId} has been ${appointment.status.toLowerCase()}.`,
          linkPath: `/appointments`,
        },
      });

      await this.auditService.append(
        {
          institutionId: user.institutionId,
          actorId: user.userId,
          entityType: 'APPOINTMENT',
          entityId: appointment.id,
          action: 'APPOINTMENT_PROPOSED',
          newValue: { slotId: slot.id, status: appointment.status },
        },
        tx,
      );

      return appointment;
    });
  }

  async updateStatus(
    user: AuthenticatedUser,
    appointmentId: string,
    input: { status: AppointmentStatus; newSlotId?: string; notes?: string },
  ) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, institutionId: user.institutionId },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (appt.studentId !== user.userId && appt.authorityId !== user.userId) {
      throw new ForbiddenException('Not a participant in this appointment');
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.status === AppointmentStatus.CANCELLED && appt.slotId) {
        await tx.availabilitySlot.update({
          where: { id: appt.slotId },
          data: { isBooked: false },
        });
      }

      if (input.status === AppointmentStatus.RESCHEDULED) {
        if (!input.newSlotId) {
          throw new BadRequestException('newSlotId is required to reschedule');
        }
        if (appt.slotId) {
          await tx.availabilitySlot.update({
            where: { id: appt.slotId },
            data: { isBooked: false },
          });
        }
        const nextSlot = await tx.availabilitySlot.findFirst({
          where: { id: input.newSlotId, authorityId: appt.authorityId },
        });
        if (!nextSlot) throw new NotFoundException('New slot not found');
        const locked = await tx.availabilitySlot.updateMany({
          where: { id: nextSlot.id, isBooked: false, version: nextSlot.version },
          data: { isBooked: true, version: { increment: 1 } },
        });
        if (locked.count !== 1) throw new ConflictException('New slot already booked');

        return tx.appointment.update({
          where: { id: appt.id },
          data: {
            slotId: nextSlot.id,
            startTime: nextSlot.startTime,
            endTime: nextSlot.endTime,
            locationOrLink: nextSlot.locationOrLink,
            meetingType: nextSlot.meetingType,
            status: AppointmentStatus.RESCHEDULED,
            notes: input.notes ?? appt.notes,
          },
        });
      }

      const updated = await tx.appointment.update({
        where: { id: appt.id },
        data: { status: input.status, notes: input.notes ?? appt.notes },
      });

      if (input.status === AppointmentStatus.COMPLETED) {
        await tx.request.update({
          where: { id: appt.requestId },
          data: { status: RequestStatus.RESOLVED, resolvedAt: new Date() },
        });
      }

      return updated;
    });
  }
}

@ApiTags('Appointments')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.appointmentsService.listForUser(user);
  }

  @Post('propose')
  propose(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ProposeAppointmentSchema)) body: any,
  ) {
    return this.appointmentsService.propose(user, body);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateAppointmentStatusSchema)) body: any,
  ) {
    return this.appointmentsService.updateStatus(user, id, body);
  }
}

@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
