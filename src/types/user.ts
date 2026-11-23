export type UserRole = 'user' | 'hospital' | 'admin';
export type AccountStatus = 'active' | 'suspended';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type BloodComponent =
  | 'Whole Blood'
  | 'Packed Red Blood Cells (PRBC)'
  | 'Platelets'
  | 'Fresh Frozen Plasma (FFP)'
  | 'Cryoprecipitate';
export type Gender = 'Male' | 'Female' | 'Other' | 'Prefer not to say';
export type FreshnessStatus = 'Recent' | 'Renewal Reminder' | 'Outdated';
export type HospitalReportVerificationStatus = 'Pending Hospital Review' | 'Approved' | 'Rejected';
export type HospitalVerificationStatus = 'Pending Verification' | 'Approved' | 'Rejected';
export type RequestPriority = 'Normal' | 'Moderate' | 'Urgent' | 'Critical' | 'Past Due';

export interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  location: string;
  role: UserRole;
  accountStatus: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface HospitalProfile {
  hospitalId: string;
  userId: string;
  hospitalName: string;
  registrationNumber: string;
  address: string;
  city: string;
  location: string;
  email: string;
  phone: string;
  representativeName: string;
  documentOriginalName: string;
  documentMimeType: string;
  documentFileSize: number;
  hasSupportingDocument: boolean;
  supportingDocumentOriginalName: string | null;
  supportingDocumentMimeType: string | null;
  supportingDocumentFileSize: number | null;
  verificationStatus: HospitalVerificationStatus;
  rejectionReason: string | null;
  verifiedBy: string | null;
  verificationDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestStatusHistoryEntry {
  historyId: string;
  requestId: string;
  previousStatus: string | null;
  newStatus: string;
  updatedBy: string;
  updatedByName: string;
  updatedByRole: string;
  remarks: string | null;
  timestamp: string;
}

export interface DonorProfile {
  donorId: string;
  userId: string;
  age: number;
  gender: Gender;
  bloodGroup: BloodGroup;
  location: string;
  address: string;
  contactNumber: string;
  lastDonationDate: string | null;
  availability: 'available' | 'unavailable';
  donorProfileStatus: 'active' | 'inactive';
  additionalInfo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BloodReport {
  reportId: string;
  donorId: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  bloodTestDate: string;
  uploadDate: string;
  reportAge: number;
  freshnessStatus: FreshnessStatus;
  noticeMessage: string | null;
  excludedFromMatchingByAge: boolean;
  hospitalVerificationStatus: HospitalReportVerificationStatus;
  reviewedBy: string | null;
  reviewDate: string | null;
  rejectionReason: string | null;
  isLatest: boolean;
}

export interface HospitalBloodReportItem extends BloodReport {
  donorName: string;
  donorEmail: string;
  donorContact: string;
  donorBloodGroup: BloodGroup;
  donorLocation: string;
  donorAvailability: 'available' | 'unavailable';
  donorLastDonationDate: string | null;
}

export interface DonorMeResponse {
  isDonor: boolean;
  donor: DonorProfile | null;
  latestReport: BloodReport | null;
  reports: BloodReport[];
  message?: string;
}

export interface VerifiedHospitalOption {
  hospitalId: string;
  hospitalName: string;
  location: string;
  address: string;
  phone?: string;
}

export type DonorResponseStatus = 'Notified' | 'Accepted' | 'Declined';

export interface DonorResponseSummary {
  responseId: string;
  requestId: string;
  donorId: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  donorLocation: string;
  donorContact: string;
  donorLastDonationDate: string | null;
  matchingScore: number;
  matchingReasons: string[];
  responseStatus: DonorResponseStatus;
  responseNote: string | null;
  notifiedAt: string;
  responseDate: string | null;
}

export interface RankedMatchedDonor {
  donorId: string;
  userId: string;
  donorName: string;
  donorEmail: string;
  bloodGroup: BloodGroup;
  isExactBloodGroup: boolean;
  location: string;
  address: string;
  contactNumber: string;
  age: number;
  gender: string;
  lastDonationDate: string | null;
  availability: 'available' | 'unavailable';
  latestReportId: string;
  latestReportTestDate: string;
  latestReportAge: number;
  latestReportFreshness: string;
  matchingScore: number;
  locationScore: number;
  availabilityScore: number;
  profileScore: number;
  locationTier: 'Same Area' | 'Nearby Area' | 'Same City / Regional';
  matchingReasons: string[];
  existingResponseStatus: DonorResponseStatus | null;
  existingResponseId: string | null;
  existingResponseNote: string | null;
}

export interface MatchingExclusionSummary {
  totalCompatibleDonors: number;
  excludedUnavailableOrInactive: number;
  excludedUnapprovedReport: number;
  excludedReportOlderThan14Days: number;
  excludedSelfRequester: number;
}

export interface DonorMatchingResponse {
  request: BloodRequest;
  compatibleBloodGroups: BloodGroup[];
  matchedDonors: RankedMatchedDonor[];
  existingResponses: DonorResponseSummary[];
  exclusionSummary: MatchingExclusionSummary;
}

export interface DonorInvitationItem {
  responseId: string;
  requestId: string;
  donorId: string;
  matchingScore: number;
  matchingReasons: string[];
  responseStatus: DonorResponseStatus;
  responseNote: string | null;
  notifiedAt: string;
  responseDate: string | null;
  hospitalPhone: string | null;
  hospitalAddress: string | null;
  request: BloodRequest;
}

export interface PortalNotification {
  notificationId: string;
  recipientId: string;
  title: string;
  message: string;
  notificationType: string;
  relatedRecordId: string | null;
  targetRoute: string;
  isRead: boolean;
  createdAt: string;
}

export type PaymentStatus = 'Pending' | 'Successful' | 'Failed';
export type DonationStatus = 'Completed' | 'Verified';

export interface PaymentRecord {
  paymentId: string;
  requestId: string;
  userId: string;
  amount: number;
  paymentMethod: string;
  transactionId: string;
  paymentStatus: PaymentStatus;
  failureReason: string | null;
  paymentDate: string;
  updatedAt: string;
}

export interface DonationHistoryItem {
  historyId: string;
  donorId: string;
  requestId: string | null;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
  unitsDonated: number;
  donationDate: string;
  donationStatus: DonationStatus;
  remarks: string | null;
  recordedBy: string;
  createdAt: string;
  donorName?: string;
  donorEmail?: string;
  donorContact?: string;
  patientReference?: string | null;
}

export interface AdminPaymentAuditItem extends PaymentRecord {
  requesterName: string;
  requesterEmail: string;
  hospitalName: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
}

export interface AdminAnalyticsResponse {
  generatedAt: string;
  summary: {
    totalUsers: number;
    totalDonors: number;
    availableDonors: number;
    approvedHospitals: number;
    pendingHospitals: number;
    rejectedHospitals: number;
    totalRequests: number;
    activeRequests: number;
    rareRequests: number;
    completedRequests: number;
    totalDonations: number;
    totalUnitsDonated: number;
    successfulPaymentsCount: number;
    pendingPaymentsCount: number;
    failedPaymentsCount: number;
    totalSandboxFeeCollected: number;
  };
  requestsByStatus: Array<{ label: string; count: number }>;
  requestsByPriority: Array<{ label: string; count: number }>;
  donorsByBloodGroup: Array<{ bloodGroup: BloodGroup; total: number; available: number }>;
  reportsByFreshness: Array<{ label: string; count: number }>;
  recentPayments: AdminPaymentAuditItem[];
  recentDonations: DonationHistoryItem[];
}

export interface BloodRequest {
  requestId: string;
  requesterId: string;
  hospitalId: string | null;
  hospitalName: string;
  hospitalLocation: string;
  isUnlistedHospital: boolean;
  patientReference: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
  unitsRequired: number;
  requiredDate: string;
  daysRemaining: number;
  location: string;
  contactNumber: string;
  additionalInfo: string | null;
  requestPriority: RequestPriority;
  requestStatus: string;
  isRareOrLimited: boolean;
  rareReason: string | null;
  coordinationFeeAmount: number;
  latestPayment: PaymentRecord | null;
  createdAt: string;
  updatedAt: string;
  statusHistory?: RequestStatusHistoryEntry[];
  donorMatchStats?: {
    notifiedCount: number;
    acceptedCount: number;
    declinedCount: number;
  };
  donorResponses?: DonorResponseSummary[];
}

export interface ExtendedBloodRequest extends BloodRequest {
  requesterName: string;
  requesterEmail: string;
}

export interface HospitalOnboardingLead {
  leadId: string;
  requestId: string | null;
  hospitalName: string;
  hospitalLocation: string;
  hospitalContact: string | null;
  status: string;
  submittedByName: string;
  submittedByEmail: string;
  createdAt: string;
}

export interface AdminOverviewMetrics {
  totalUsers: number;
  suspendedUsers: number;
  totalDonors: number;
  availableDonors: number;
  pendingHospitals: number;
  approvedHospitals: number;
  rejectedHospitals: number;
  totalRequests: number;
  awaitingVerificationRequests: number;
  verifiedRequests: number;
  pendingOnboardingRequests: number;
  criticalOrUrgentRequests: number;
  recentReports: number;
  reminderReports: number;
  outdatedReports: number;
  pendingReviewReports: number;
  pendingHospitalLeads: number;
  rareRequests?: number;
  completedRequests?: number;
  totalDonations?: number;
  successfulPaymentsCount?: number;
  totalSandboxFeeCollected?: number;
}

export interface AdminUserRecord extends UserProfile {
  isDonor: boolean;
  donor: DonorProfile | null;
  latestReport: BloodReport | null;
  requestCount: number;
}

export interface HospitalDashboardMetrics {
  totalAssignedRequests: number;
  awaitingVerification: number;
  verifiedCount: number;
  matchingCount?: number;
  donorAcceptedCount?: number;
  completedCount?: number;
  rejectedCount: number;
  criticalUrgentCount: number;
  pendingReportsCount: number;
  rareRequestsCount?: number;
  recordedDonationsCount?: number;
}

export interface BloodRequestPayload {
  patientReference: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
  unitsRequired: number;
  hospitalId: string | null;
  hospitalName: string;
  hospitalLocation: string;
  isUnlistedHospital: boolean;
  hospitalContact: string;
  requiredDate: string;
  location: string;
  contactNumber: string;
  additionalInfo: string;
}

export interface AccountSummary {
  profileCompleteness: number;
  accountStatus: AccountStatus;
  memberSince: string;
  lastUpdated: string;
  isDonor?: boolean;
  donorSummary?: {
    donor: DonorProfile;
    latestReport: BloodReport | null;
    pendingInvitationsCount?: number;
    donationsCount?: number;
  } | null;
  myRequestsCount?: number;
  activeRequestsCount?: number;
  adminOverview?: {
    totalRegisteredUsers: number;
    totalAdmins: number;
    totalDonors: number;
    totalBloodRequests: number;
    outdatedReports: number;
    pendingHospitalLeads: number;
    pendingHospitals?: number;
    approvedHospitals?: number;
    rejectedHospitals?: number;
  };
}

export interface AuthResponse {
  message: string;
  user: UserProfile;
  hospital?: HospitalProfile | null;
  token: string;
}

export interface ProfileResponse {
  user: UserProfile;
  summary: AccountSummary;
  message?: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  address: string;
  password: string;
  confirmPassword: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ProfileUpdatePayload {
  fullName: string;
  phone: string;
  location: string;
  address: string;
}

export interface PasswordChangePayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
