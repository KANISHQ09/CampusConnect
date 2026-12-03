import { Body, Controller, Get, Injectable, Module, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campus-connect/shared-types';
import { CreateAvailabilitySlotSchema } from '@campus-connect/validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  createSlot(
    user: AuthenticatedUser,
    input: { startTime: string; endTime: string; meetingType: string; locationOrLink: string },
  ): Promise<unknown> {
    return this.prisma.availabilitySlot.create({
      data: {
        institutionId: user.institutionId,
        authorityId: user.userId,
        startTime: new Date(input.startTime),
        endTime: new Date(input.endTime),
        meetingType: input.meetingType,
        locationOrLink: input.locationOrLink,
      },
    });
  }

  listForAuthority(institutionId: string, authorityId: string) {
    return this.prisma.availabilitySlot.findMany({
      where: {
        institutionId,
        authorityId,
        isBooked: false,
        startTime: { gte: new Date() },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  listAllAvailable(institutionId: string) {
    return this.prisma.availabilitySlot.findMany({
      where: { institutionId, isBooked: false, startTime: { gte: new Date() } },
      include: { authority: { select: { id: true, fullName: true, email: true } } },
      orderBy: { startTime: 'asc' },
    });
  }
}

@ApiTags('Availability')
@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Post('slots')
  @Roles(
    UserRole.FACULTY,
    UserRole.TG,
    UserRole.HOD,
    UserRole.IT_SECURITY_HEAD,
    UserRole.GRIEVANCE_OFFICER,
    UserRole.EXAM_CONTROLLER,
    UserRole.VICE_CHAIRMAN,
    UserRole.CHAIRMAN,
  )
  createSlot(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateAvailabilitySlotSchema)) body: any,
  ): Promise<unknown> {
    return this.availabilityService.createSlot(user, body);
  }

  @Get()
  listAll(@CurrentUser() user: AuthenticatedUser) {
    return this.availabilityService.listAllAvailable(user.institutionId);
  }

  @Get(':authorityId')
  listForAuthority(
    @CurrentUser() user: AuthenticatedUser,
    @Param('authorityId') authorityId: string,
  ) {
    return this.availabilityService.listForAuthority(user.institutionId, authorityId);
  }
}

@Module({
  controllers: [AvailabilityController],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
