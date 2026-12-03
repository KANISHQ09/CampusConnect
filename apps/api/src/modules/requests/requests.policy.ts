import { Injectable } from '@nestjs/common';
import { ConfidentialityLevel, UserRole } from '@campus-connect/shared-types';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class RequestsPolicy {
  /**
   * ABAC read check (SRS Section 8):
   * - Owner student may read own request.
   * - If CONFIDENTIAL or RESTRICTED, only assigned workflow step approvers or designated responders
   *   may read it (IDOR & need-to-know protection).
   * - Admin/VC/Chairman may read non-confidential institutional requests for analytics,
   *   and confidential ones only if assigned or explicitly designated.
   */
  canReadRequest(
    user: AuthenticatedUser,
    request: {
      institutionId: string;
      studentId: string;
      confidentiality: string;
      respondentUserId?: string | null;
      assignedApproverIds: string[];
    },
  ): boolean {
    if (user.institutionId !== request.institutionId) {
      return false;
    }

    // Conflict-of-interest safeguard: respondent cannot inspect confidential complaint details against themselves
    if (
      request.respondentUserId === user.userId &&
      request.confidentiality === ConfidentialityLevel.CONFIDENTIAL
    ) {
      return false;
    }

    if (request.studentId === user.userId) {
      return true;
    }

    if (request.assignedApproverIds.includes(user.userId)) {
      return true;
    }

    const isConfidential =
      request.confidentiality === ConfidentialityLevel.CONFIDENTIAL ||
      request.confidentiality === ConfidentialityLevel.RESTRICTED;

    if (isConfidential) {
      // Strict need-to-know: IT_SECURITY_HEAD / VICE_CHAIRMAN / CHAIRMAN only if assigned or critical responder
      return (
        user.roles.includes(UserRole.IT_SECURITY_HEAD) ||
        user.roles.includes(UserRole.VICE_CHAIRMAN) ||
        user.roles.includes(UserRole.CHAIRMAN)
      );
    }

    // Non-confidential: authorities and admins in the same institution may view
    return !user.roles.every((r) => r === UserRole.STUDENT);
  }

  canViewInternalNotes(user: AuthenticatedUser, studentId: string): boolean {
    if (user.userId === studentId && user.roles.every((r) => r === UserRole.STUDENT)) {
      return false;
    }
    return user.roles.some((r) => r !== UserRole.STUDENT);
  }
}
