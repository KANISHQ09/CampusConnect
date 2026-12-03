import { ConfidentialityLevel, PriorityLevel, UserRole } from '@campus-connect/shared-types';

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  [PriorityLevel.LOW]: 1,
  [PriorityLevel.MEDIUM]: 2,
  [PriorityLevel.HIGH]: 3,
  [PriorityLevel.CRITICAL]: 4,
};

export function maxPriority(a: PriorityLevel, b: PriorityLevel): PriorityLevel {
  return PRIORITY_RANK[a] >= PRIORITY_RANK[b] ? a : b;
}

/**
 * Minimises PII before sending student text to an external LLM (SRS Section 6 & 12).
 */
export function redactSensitiveText(raw: string): string {
  return raw
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ID]')
    .replace(/\b(?:password|token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, '[REDACTED_SECRET]');
}

/**
 * Wraps untrusted student input in explicit delimiters to defend against prompt injection.
 */
export function delimitUntrustedInput(redactedText: string): string {
  const sanitized = redactedText.replace(/<\/?UNTRUSTED_STUDENT_TEXT>/gi, '');
  return `<UNTRUSTED_STUDENT_TEXT>\n${sanitized}\n</UNTRUSTED_STUDENT_TEXT>`;
}

export interface DeterministicRiskResult {
  priorityFloor: PriorityLevel;
  confidentialityFloor: ConfidentialityLevel;
  riskFlags: string[];
  suggestedCategorySlug?: string;
  criticalSecurityIncident: boolean;
}

export function evaluateDeterministicRiskRules(text: string): DeterministicRiskResult {
  const lower = text.toLowerCase();
  const riskFlags: string[] = [];
  let priorityFloor = PriorityLevel.LOW;
  let confidentialityFloor = ConfidentialityLevel.PUBLIC;
  let suggestedCategorySlug: string | undefined;
  let criticalSecurityIncident = false;

  const securityKeywords = [
    'vulnerability',
    'data exposure',
    'data leak',
    'sql injection',
    'xss',
    'unauthorized access',
    'password leak',
    'erp breach',
    'breach',
    'exposed database',
    'credential',
  ];
  if (securityKeywords.some((kw) => lower.includes(kw))) {
    riskFlags.push('SECURITY_VULNERABILITY');
    priorityFloor = maxPriority(priorityFloor, PriorityLevel.CRITICAL);
    confidentialityFloor = ConfidentialityLevel.CONFIDENTIAL;
    suggestedCategorySlug = 'cybersecurity';
    criticalSecurityIncident = true;
  }

  const safetyKeywords = ['harassment', 'ragging', 'threat', 'assault', 'stalking', 'discrimination'];
  if (safetyKeywords.some((kw) => lower.includes(kw))) {
    riskFlags.push('WELFARE_SAFETY_CONCERN');
    priorityFloor = maxPriority(priorityFloor, PriorityLevel.HIGH);
    confidentialityFloor = ConfidentialityLevel.CONFIDENTIAL;
    suggestedCategorySlug = suggestedCategorySlug ?? 'grievance';
  }

  const examKeywords = ['exam', 'hall ticket', 're-evaluation', 'marks', 'grading', 'paper leak'];
  if (examKeywords.some((kw) => lower.includes(kw))) {
    riskFlags.push('EXAM_TIME_SENSITIVE');
    priorityFloor = maxPriority(priorityFloor, PriorityLevel.HIGH);
    suggestedCategorySlug = suggestedCategorySlug ?? 'examination';
  }

  const attendanceKeywords = ['attendance', 'condonation', 'medical leave', 'bonafide', 'course'];
  if (!suggestedCategorySlug && attendanceKeywords.some((kw) => lower.includes(kw))) {
    priorityFloor = maxPriority(priorityFloor, PriorityLevel.MEDIUM);
    suggestedCategorySlug = 'academic';
  }

  return {
    priorityFloor,
    confidentialityFloor,
    riskFlags,
    suggestedCategorySlug,
    criticalSecurityIncident,
  };
}

export function mapCategoryToDefaultAuthority(categorySlug: string): UserRole {
  switch (categorySlug) {
    case 'cybersecurity':
      return UserRole.IT_SECURITY_HEAD;
    case 'grievance':
      return UserRole.GRIEVANCE_OFFICER;
    case 'examination':
      return UserRole.EXAM_CONTROLLER;
    case 'executive-appointment':
      return UserRole.VICE_CHAIRMAN;
    default:
      return UserRole.TG;
  }
}
