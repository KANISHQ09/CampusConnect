import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

async function main() {
  console.log('Seeding CampusConnect database...');

  const institution = await prisma.institution.upsert({
    where: { code: 'CC-TECH' },
    update: {},
    create: {
      code: 'CC-TECH',
      name: 'CampusConnect Institute of Technology',
      domain: 'campusconnect.edu.in',
      timezone: 'Asia/Kolkata',
    },
  });

  const campus = await prisma.campus.upsert({
    where: { institutionId_code: { institutionId: institution.id, code: 'MAIN' } },
    update: {},
    create: {
      institutionId: institution.id,
      code: 'MAIN',
      name: 'Main Campus (Mumbai)',
      address: 'Academic Block A, Powai, Mumbai 400076',
    },
  });

  const cseDept = await prisma.department.upsert({
    where: { institutionId_code: { institutionId: institution.id, code: 'CSE' } },
    update: {},
    create: {
      institutionId: institution.id,
      campusId: campus.id,
      code: 'CSE',
      name: 'Computer Science & Engineering',
    },
  });

  const itDept = await prisma.department.upsert({
    where: { institutionId_code: { institutionId: institution.id, code: 'IT' } },
    update: {},
    create: {
      institutionId: institution.id,
      campusId: campus.id,
      code: 'IT',
      name: 'Information Technology & Security',
    },
  });

  const roleDefs = [
    {
      code: 'STUDENT',
      name: 'Student',
      isPrivileged: false,
      permissions: ['request.create', 'request.read.own', 'request.update.own', 'appointment.book'],
    },
    {
      code: 'FACULTY',
      name: 'Faculty',
      isPrivileged: false,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage'],
    },
    {
      code: 'TG',
      name: 'Teacher Guardian',
      isPrivileged: false,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage'],
    },
    {
      code: 'HOD',
      name: 'Head of Department',
      isPrivileged: true,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage', 'analytics.department'],
    },
    {
      code: 'IT_SECURITY_HEAD',
      name: 'IT Security Head',
      isPrivileged: true,
      permissions: ['approval.read', 'approval.decide', 'security.respond', 'availability.manage', 'appointment.manage'],
    },
    {
      code: 'GRIEVANCE_OFFICER',
      name: 'Grievance Officer',
      isPrivileged: true,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage'],
    },
    {
      code: 'EXAM_CONTROLLER',
      name: 'Exam Controller',
      isPrivileged: true,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage'],
    },
    {
      code: 'VICE_CHAIRMAN',
      name: 'Vice Chairman',
      isPrivileged: true,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage', 'analytics.executive'],
    },
    {
      code: 'CHAIRMAN',
      name: 'Chairman',
      isPrivileged: true,
      permissions: ['approval.read', 'approval.decide', 'availability.manage', 'appointment.manage', 'analytics.executive'],
    },
    {
      code: 'IT_ADMIN',
      name: 'IT Administrator',
      isPrivileged: true,
      permissions: ['admin.users', 'admin.hierarchy', 'admin.workflows', 'admin.policies', 'audit.read'],
    },
    {
      code: 'SUPER_ADMIN',
      name: 'Super Administrator',
      isPrivileged: true,
      permissions: ['admin.users', 'admin.hierarchy', 'admin.workflows', 'admin.policies', 'audit.read', 'admin.tenant'],
    },
  ];

  const roleMap = new Map<string, string>();
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, isPrivileged: r.isPrivileged },
      create: { code: r.code, name: r.name, isPrivileged: r.isPrivileged },
    });
    roleMap.set(r.code, role.id);
    for (const perm of r.permissions) {
      await prisma.rolePermission.upsert({
        where: { roleId_permission: { roleId: role.id, permission: perm } },
        update: {},
        create: { roleId: role.id, permission: perm },
      });
    }
  }

  const defaultPassHash = await argon2.hash('Campus@2026!');

  const usersToSeed = [
    {
      email: 'aarav.sharma@campusconnect.edu.in',
      fullName: 'Aarav Sharma',
      regNo: 'BT24CSE042',
      deptId: cseDept.id,
      roles: ['STUDENT'],
    },
    {
      email: 'priya.nair@campusconnect.edu.in',
      fullName: 'Priya Nair',
      regNo: 'BT24CSE019',
      deptId: cseDept.id,
      roles: ['STUDENT'],
    },
    {
      email: 'dr.meera@campusconnect.edu.in',
      fullName: 'Dr. Meera Kulkarni',
      regNo: 'FAC-CSE-104',
      deptId: cseDept.id,
      roles: ['FACULTY', 'TG'],
    },
    {
      email: 'prof.rao@campusconnect.edu.in',
      fullName: 'Prof. Arvind Rao',
      regNo: 'HOD-CSE-001',
      deptId: cseDept.id,
      roles: ['HOD', 'FACULTY'],
    },
    {
      email: 'vikram.sec@campusconnect.edu.in',
      fullName: 'Vikram Menon (IT Security)',
      regNo: 'SEC-001',
      deptId: itDept.id,
      roles: ['IT_SECURITY_HEAD'],
    },
    {
      email: 'ananya.grievance@campusconnect.edu.in',
      fullName: 'Ananya Verma (Grievance)',
      regNo: 'GRV-001',
      deptId: itDept.id,
      roles: ['GRIEVANCE_OFFICER'],
    },
    {
      email: 'vc@campusconnect.edu.in',
      fullName: 'Dr. S. Deshmukh (Vice Chairman)',
      regNo: 'EXEC-VC-01',
      deptId: null,
      roles: ['VICE_CHAIRMAN'],
    },
    {
      email: 'chairman@campusconnect.edu.in',
      fullName: 'Shri R. Malhotra (Chairman)',
      regNo: 'EXEC-CH-01',
      deptId: null,
      roles: ['CHAIRMAN'],
    },
    {
      email: 'nisha.admin@campusconnect.edu.in',
      fullName: 'Nisha Patel (IT Admin)',
      regNo: 'ADM-001',
      deptId: itDept.id,
      roles: ['IT_ADMIN'],
    },
  ];

  const userMap = new Map<string, string>();
  for (const u of usersToSeed) {
    const user = await prisma.user.upsert({
      where: { institutionId_email: { institutionId: institution.id, email: u.email } },
      update: {},
      create: {
        institutionId: institution.id,
        campusId: campus.id,
        departmentId: u.deptId,
        email: u.email,
        passwordHash: defaultPassHash,
        fullName: u.fullName,
        registrationNumber: u.regNo,
        emailVerified: true,
        mfaEnabled: false,
      },
    });
    userMap.set(u.email, user.id);

    for (const rc of u.roles) {
      const roleId = roleMap.get(rc)!;
      const existing = await prisma.userRoleAssignment.findFirst({
        where: { userId: user.id, roleId },
      });
      if (!existing) {
        await prisma.userRoleAssignment.create({
          data: {
            institutionId: institution.id,
            userId: user.id,
            roleId,
            scopeType: u.deptId ? 'DEPARTMENT' : 'INSTITUTION',
            scopeId: u.deptId ?? institution.id,
          },
        });
      }
    }
  }

  const aaravId = userMap.get('aarav.sharma@campusconnect.edu.in')!;
  const meeraId = userMap.get('dr.meera@campusconnect.edu.in')!;
  const raoId = userMap.get('prof.rao@campusconnect.edu.in')!;
  const vcId = userMap.get('vc@campusconnect.edu.in')!;
  const chairmanId = userMap.get('chairman@campusconnect.edu.in')!;

  // Reporting Hierarchy: Aarav -> Dr. Meera (TG) -> Prof. Rao (HOD) -> Dr. Deshmukh (VC) -> Chairman
  await prisma.studentMentor.deleteMany({ where: { institutionId: institution.id, studentId: aaravId } });
  await prisma.studentMentor.create({
    data: {
      institutionId: institution.id,
      studentId: aaravId,
      mentorId: meeraId,
    },
  });

  await prisma.reportingRelationship.deleteMany({ where: { institutionId: institution.id } });
  await prisma.reportingRelationship.createMany({
    data: [
      {
        institutionId: institution.id,
        subordinateId: aaravId,
        supervisorId: meeraId,
        relationshipType: 'STUDENT_TO_TG',
      },
      {
        institutionId: institution.id,
        subordinateId: meeraId,
        supervisorId: raoId,
        relationshipType: 'TG_TO_HOD',
      },
      {
        institutionId: institution.id,
        subordinateId: raoId,
        supervisorId: vcId,
        relationshipType: 'HOD_TO_VC',
      },
      {
        institutionId: institution.id,
        subordinateId: vcId,
        supervisorId: chairmanId,
        relationshipType: 'VC_TO_CHAIRMAN',
      },
    ],
  });

  // Categories
  const categories = [
    {
      slug: 'cybersecurity',
      name: 'Cybersecurity & Data Exposure',
      description: 'ERP vulnerabilities, credential leaks, unauthorized data access',
      icon: 'ShieldAlert',
      defaultPriority: 'CRITICAL',
      defaultConfidential: true,
      specialistRole: 'IT_SECURITY_HEAD',
    },
    {
      slug: 'academic',
      name: 'Academic & Attendance',
      description: 'Course registration, attendance condonation, academic leave',
      icon: 'GraduationCap',
      defaultPriority: 'MEDIUM',
      defaultConfidential: false,
      specialistRole: null,
    },
    {
      slug: 'examination',
      name: 'Examination & Grading',
      description: 'Re-evaluation, hall ticket issues, exam schedule conflicts',
      icon: 'FileCheck2',
      defaultPriority: 'HIGH',
      defaultConfidential: false,
      specialistRole: 'EXAM_CONTROLLER',
    },
    {
      slug: 'grievance',
      name: 'Welfare & Grievance',
      description: 'Harassment, unfair treatment, campus safety, confidential complaints',
      icon: 'Scale',
      defaultPriority: 'HIGH',
      defaultConfidential: true,
      specialistRole: 'GRIEVANCE_OFFICER',
    },
    {
      slug: 'infrastructure',
      name: 'Campus & Hostel Infrastructure',
      description: 'Lab equipment, hostel facilities, Wi-Fi and classroom maintenance',
      icon: 'Building2',
      defaultPriority: 'LOW',
      defaultConfidential: false,
      specialistRole: null,
    },
    {
      slug: 'executive-appointment',
      name: 'Senior Management Appointment',
      description: 'Formal meeting request with Vice Chairman or Chairman',
      icon: 'CalendarClock',
      defaultPriority: 'MEDIUM',
      defaultConfidential: false,
      specialistRole: 'VICE_CHAIRMAN',
    },
  ];

  for (const cat of categories) {
    await prisma.requestCategory.upsert({
      where: { institutionId_slug: { institutionId: institution.id, slug: cat.slug } },
      update: cat,
      create: { institutionId: institution.id, ...cat },
    });
  }

  // Workflow Definitions
  const workflows = [
    {
      code: 'WF-CYBERSECURITY-V1',
      name: 'Cybersecurity & Data Exposure Escalation',
      categorySlug: 'cybersecurity',
      stagesJson: [
        {
          stageOrder: 1,
          name: 'IT Security Triage & Verification',
          mode: 'SEQUENTIAL',
          targetRole: 'IT_SECURITY_HEAD',
          slaHours: 1,
          allowAppointmentAfter: false,
        },
        {
          stageOrder: 2,
          name: 'Executive Security Review (VC)',
          mode: 'SEQUENTIAL',
          targetRole: 'VICE_CHAIRMAN',
          slaHours: 12,
          allowAppointmentAfter: true,
        },
      ],
    },
    {
      code: 'WF-ACADEMIC-V1',
      name: 'Standard Academic Hierarchy (TG → HOD)',
      categorySlug: 'academic',
      stagesJson: [
        {
          stageOrder: 1,
          name: 'Teacher Guardian Review',
          mode: 'SEQUENTIAL',
          targetRole: 'TG',
          slaHours: 24,
          allowAppointmentAfter: false,
        },
        {
          stageOrder: 2,
          name: 'Department HOD Approval',
          mode: 'SEQUENTIAL',
          targetRole: 'HOD',
          slaHours: 48,
          allowAppointmentAfter: true,
        },
      ],
    },
    {
      code: 'WF-GRIEVANCE-V1',
      name: 'Protected Grievance & COI-Safe Escalation',
      categorySlug: 'grievance',
      stagesJson: [
        {
          stageOrder: 1,
          name: 'Grievance Officer Assessment',
          mode: 'SEQUENTIAL',
          targetRole: 'GRIEVANCE_OFFICER',
          slaHours: 12,
          allowAppointmentAfter: false,
        },
        {
          stageOrder: 2,
          name: 'Vice Chairman Resolution Review',
          mode: 'SEQUENTIAL',
          targetRole: 'VICE_CHAIRMAN',
          slaHours: 24,
          allowAppointmentAfter: true,
        },
      ],
    },
    {
      code: 'WF-EXEC-APPT-V1',
      name: 'Executive Appointment Screening (TG → HOD → VC)',
      categorySlug: 'executive-appointment',
      stagesJson: [
        {
          stageOrder: 1,
          name: 'Teacher Guardian Endorsement',
          mode: 'SEQUENTIAL',
          targetRole: 'TG',
          slaHours: 24,
          allowAppointmentAfter: false,
        },
        {
          stageOrder: 2,
          name: 'HOD Endorsement',
          mode: 'SEQUENTIAL',
          targetRole: 'HOD',
          slaHours: 24,
          allowAppointmentAfter: false,
        },
        {
          stageOrder: 3,
          name: 'Vice Chairman Approval',
          mode: 'SEQUENTIAL',
          targetRole: 'VICE_CHAIRMAN',
          slaHours: 48,
          allowAppointmentAfter: true,
        },
      ],
    },
  ];

  for (const wf of workflows) {
    await prisma.workflowDefinition.upsert({
      where: {
        institutionId_code_version: {
          institutionId: institution.id,
          code: wf.code,
          version: 1,
        },
      },
      update: { stagesJson: wf.stagesJson },
      create: {
        institutionId: institution.id,
        code: wf.code,
        name: wf.name,
        categorySlug: wf.categorySlug,
        stagesJson: wf.stagesJson,
        version: 1,
      },
    });
  }

  // Institution Policy
  const existingPolicy = await prisma.institutionPolicy.findFirst({
    where: { institutionId: institution.id, name: 'Default Institutional Routing Policy' },
  });
  if (!existingPolicy) {
    const policy = await prisma.institutionPolicy.create({
      data: {
        institutionId: institution.id,
        name: 'Default Institutional Routing Policy',
        description: 'Deterministic policy mapping categories, critical responders, and COI overrides',
      },
    });
    await prisma.policyVersion.create({
      data: {
        policyId: policy.id,
        version: 1,
        rulesJson: {
          categoryWorkflowMap: {
            cybersecurity: 'WF-CYBERSECURITY-V1',
            academic: 'WF-ACADEMIC-V1',
            examination: 'WF-ACADEMIC-V1',
            grievance: 'WF-GRIEVANCE-V1',
            infrastructure: 'WF-ACADEMIC-V1',
            'executive-appointment': 'WF-EXEC-APPT-V1',
          },
          criticalResponders: ['IT_SECURITY_HEAD', 'VICE_CHAIRMAN'],
          fallbackAdminRole: 'IT_ADMIN',
          enforceCoiBypass: true,
        },
      },
    });
  }

  // Availability Slots for Authorities
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  const existingSlots = await prisma.availabilitySlot.count({
    where: { institutionId: institution.id },
  });
  if (existingSlots === 0) {
    const slotDefs = [
      { authorityId: vcId, hourOffset: 0, type: 'IN_PERSON', loc: 'VC Chamber, Admin Block 3rd Floor' },
      { authorityId: vcId, hourOffset: 2, type: 'ONLINE', loc: 'https://meet.campusconnect.edu.in/vc-briefing' },
      { authorityId: raoId, hourOffset: 1, type: 'IN_PERSON', loc: 'CSE HOD Office, Block B-201' },
      { authorityId: meeraId, hourOffset: 3, type: 'IN_PERSON', loc: 'Faculty Cabin B-112' },
    ];
    for (const s of slotDefs) {
      const start = new Date(tomorrow.getTime() + s.hourOffset * 3600 * 1000);
      const end = new Date(start.getTime() + 30 * 60 * 1000);
      await prisma.availabilitySlot.create({
        data: {
          institutionId: institution.id,
          authorityId: s.authorityId,
          startTime: start,
          endTime: end,
          meetingType: s.type,
          locationOrLink: s.loc,
        },
      });
    }
  }

  // Genesis Audit Log entry
  const existingAudit = await prisma.auditLog.count({ where: { institutionId: institution.id } });
  if (existingAudit === 0) {
    const prevHash = '0'.repeat(64);
    const hash = sha256(`${prevHash}|SYSTEM|INSTITUTION_SEEDED|${institution.id}`);
    await prisma.auditLog.create({
      data: {
        institutionId: institution.id,
        actorRole: 'SYSTEM',
        entityType: 'INSTITUTION',
        entityId: institution.id,
        action: 'INSTITUTION_SEEDED',
        newValue: { code: institution.code },
        prevHash,
        hash,
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
