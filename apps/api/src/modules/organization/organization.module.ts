import { Body, Controller, Get, Injectable, Module, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campus-connect/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../../common/decorators/auth.decorators';

@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  listInstitutions() {
    return this.prisma.institution.findMany({ where: { active: true } });
  }

  listCampuses(institutionId: string) {
    return this.prisma.campus.findMany({ where: { institutionId } });
  }

  createCampus(institutionId: string, body: { code: string; name: string; address?: string }): Promise<unknown> {
    return this.prisma.campus.create({ data: { institutionId, ...body } });
  }

  listDepartments(institutionId: string) {
    return this.prisma.department.findMany({ where: { institutionId }, include: { campus: true } });
  }

  createDepartment(institutionId: string, body: { campusId: string; code: string; name: string }): Promise<unknown> {
    return this.prisma.department.create({ data: { institutionId, ...body } });
  }

  listCategories(institutionId: string) {
    return this.prisma.requestCategory.findMany({ where: { institutionId, active: true } });
  }

  upsertCategory(
    institutionId: string,
    body: {
      slug: string;
      name: string;
      description?: string;
      icon?: string;
      defaultPriority?: string;
      defaultConfidential?: boolean;
      specialistRole?: string | null;
    },
  ): Promise<unknown> {
    return this.prisma.requestCategory.upsert({
      where: { institutionId_slug: { institutionId, slug: body.slug } },
      update: body,
      create: { institutionId, ...body },
    });
  }
}

@ApiTags('Organization')
@Controller('organizations')
export class OrganizationController {
  constructor(private readonly orgService: OrganizationService) {}

  @Public()
  @Get()
  listInstitutions() {
    return this.orgService.listInstitutions();
  }

  @Get('campuses')
  listCampuses(@CurrentUser() user: AuthenticatedUser) {
    return this.orgService.listCampuses(user.institutionId);
  }

  @Post('campuses')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  createCampus(@CurrentUser() user: AuthenticatedUser, @Body() body: any): Promise<unknown> {
    return this.orgService.createCampus(user.institutionId, body);
  }

  @Get('departments')
  listDepartments(@CurrentUser() user: AuthenticatedUser) {
    return this.orgService.listDepartments(user.institutionId);
  }

  @Post('departments')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  createDepartment(@CurrentUser() user: AuthenticatedUser, @Body() body: any): Promise<unknown> {
    return this.orgService.createDepartment(user.institutionId, body);
  }

  @Get('categories')
  listCategories(@CurrentUser() user: AuthenticatedUser) {
    return this.orgService.listCategories(user.institutionId);
  }

  @Post('categories')
  @Roles(UserRole.IT_ADMIN, UserRole.SUPER_ADMIN)
  upsertCategory(@CurrentUser() user: AuthenticatedUser, @Body() body: any): Promise<unknown> {
    return this.orgService.upsertCategory(user.institutionId, body);
  }
}

@Module({
  controllers: [OrganizationController],
  providers: [OrganizationService],
  exports: [OrganizationService],
})
export class OrganizationModule {}
