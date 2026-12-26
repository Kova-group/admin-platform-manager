/** Shapes returned by the Kova backend admin API (see docs/admin-revamp-audit.md). */

export interface Plan {
  id: string;
  name: string;
  type?: string;
  price?: string;
  currency?: string;
  billingInterval?: string;
  isActive?: boolean;
  [key: string]: unknown;
}

export interface Category {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface AdminUserListItem {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  username: string | null;
  profilePicture: string | null;
  role: string;
  accountStatus: 'active' | 'suspended' | 'blocked';
  createdAt: string;
  isVerified: boolean;
  subscription: { planId: string; planName: string; endDate: string | null } | null;
  category: { id: string; name: string } | null;
  rating: number | null;
  ratingCount: number;
  followerCount: number;
  dealsCount: number;
  reportsCount: number;
  listingsCount: number;
  activeListingsCount: number;
  transactionsCount: number;
  totalTxValue: string;
}

export interface AdminUserDetail {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  firstname: string | null;
  lastname: string | null;
  username: string | null;
  profilePicture: string | null;
  role: string;
  accountStatus: 'active' | 'suspended' | 'blocked';
  suspendedAt: string | null;
  suspensionReason: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  profileCompleted: boolean;
  isOnline: boolean;
  lastSeen: string | null;
  createdAt: string;
  updatedAt: string;
  location: { town?: string; county?: string; state?: string; country?: string; formattedName?: string } | null;
  merchant: {
    isVerified: boolean;
    ratingAvg: number | null;
    ratingCount: number;
    followerCount: number;
    dealsCount: number;
    reportsCount: number;
    category: { id: string; name: string } | null;
  } | null;
  subscription: {
    id: string;
    planId: string;
    planName: string;
    price: string;
    currency: string;
    status: string;
    startDate: string | null;
    endDate: string | null;
  } | null;
  stats: {
    totalListings: number;
    activeListings: number;
    totalTransactions: number;
    transactions: Array<{ status: string; count: number; totalAmount: string }>;
  };
}

export interface UserListing {
  id: string;
  status?: string;
  moderationStatus?: string;
  visibility?: string;
  isDeleted?: boolean;
  createdAt?: string;
  category?: { id: string; name: string } | null;
  product?: { productName?: string; price?: unknown } | null;
  property?: { listingName?: string } | null;
  [key: string]: unknown;
}

export interface UserTransaction {
  id: string;
  type?: string;
  status?: string;
  amount?: string;
  currency?: string;
  createdAt?: string;
  post?: { id: string; product?: { productName?: string } | null; property?: { listingName?: string } | null } | null;
  [key: string]: unknown;
}

export interface UserReview {
  id: string;
  rating: number;
  comment: string | null;
  moderationStatus?: string;
  createdAt?: string;
  reviewer?: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null } | null;
  post?: { id: string; product?: { productName?: string } | null; property?: { listingName?: string } | null } | null;
  [key: string]: unknown;
}

export interface UserReport {
  id: string;
  reason: string;
  status: string;
  tag?: string[];
  postId?: string | null;
  createdAt?: string;
  reporter?: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null } | null;
  [key: string]: unknown;
}

export interface SubscriptionHistoryEntry {
  id: string;
  subscriptionId: string;
  previousSubscription: string | null;
  newSubscription: string | null;
  dateChanged: string;
  adminName: string | null;
  adminId: string;
  reason: string | null;
  action: string;
}

export interface TransactionSummary {
  id: string;
  type: string;
  status: string;
  amount: string;
  platformCharge: string;
  transactionCharge?: string;
  currency: string;
  createdAt: string;
  payerId?: string | null;
  payeeId?: string | null;
  postId?: string | null;
  payer: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null;
  payee: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null;
  listingName: string | null;
  paymentGateway?: { provider: string; providerRef: string; status: string; environment?: string | null } | null;
  environment?: string | null;
}

export interface PaystackModeStatus {
  mode: 'test' | 'live';
  testConfigured: boolean;
  liveConfigured: boolean;
}

export interface TransactionDetail extends TransactionSummary {
  events?: Array<{ id: string; eventType: string; fromStatus: string | null; toStatus: string | null; createdAt: string }>;
  referralEarning?: { id: string; amount: string; currency: string; status: string } | null;
}

export interface ReportParty {
  id: string;
  firstname?: string | null;
  lastname?: string | null;
  username?: string | null;
  profilePicture?: string | null;
}

export interface ReportPost {
  id: string;
  slug?: string | null;
  description?: string | null;
  status?: string;
  moderationStatus?: string;
  visibility?: string;
  isDeleted?: boolean;
  product?: { productName?: string } | null;
  property?: { listingName?: string } | null;
}

export interface ReportItem {
  id: string;
  reason: string;
  status: string;
  tag: string[];
  postId: string | null;
  reportedId?: string;
  reporterId?: string | null;
  reporter: ReportParty | null;
  reported: ReportParty | null;
  assigneeId?: string | null;
  assignee?: (ReportParty & { role?: string }) | null;
  post: ReportPost | null;
  targetType: 'post' | 'user';
  targetId: string | null;
  createdAt: string;
  resolverId?: string | null;
  [key: string]: unknown;
}

export interface ReportHistoryEntry {
  id: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
  actor: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null; role?: string } | null;
}

export interface ReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  moderationStatus: string;
  merchantId: string;
  postId: string | null;
  reviewer: ReportParty | null;
  merchant: {
    id: string;
    ratingAvg?: number | null;
    user?: { firstname?: string | null; lastname?: string | null; username?: string | null } | null;
  } | null;
  post: ReportPost | null;
  targetType: 'post' | 'merchant';
  targetId: string | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface AnalyticsOverview {
  from: string;
  to: string;
  environment?: string;
  rollupDays: number;
  partialHistory: boolean;
  totals: {
    grossKobo: string;
    platformRevenueKobo: string;
    orders: number;
    paidOrders: number;
    paidConversion: number;
    newUsers: number;
    newMerchants: number;
    activeUsersApprox: number;
    views: number;
    clicks: number;
    saves: number;
    chats: number;
    webViews: number;
    handoffClicks: number;
    events: number;
  };
  current: {
    totalUsers: number;
    totalMerchants: number;
    activeListings: number;
    activeSubscriptions: number;
    activeSubscriptionsByPlan: Array<{ planId: string; planName: string | null; count: number }>;
  };
}

export type ChartMetric = 'value' | 'volume' | 'revenue' | 'profit';

export interface ChartPoint {
  label: string;
  volume: number;
  value: string;
  revenue: string;
  profit: string;
  metricValue: number | string;
}

export interface TopMerchant {
  merchantId: string;
  grossKobo: string;
  orders: number;
  paidOrders: number;
  views: number;
  clicks: number;
  merchant: {
    isVerified: boolean;
    ratingAvg: number | null;
    user: { firstname?: string | null; lastname?: string | null; username?: string | null; email?: string; profilePicture?: string | null } | null;
    category: { id: string; name: string } | null;
  } | null;
}

export interface TopCategory {
  categoryId: string;
  categoryName: string | null;
  listingsCount: number;
  views: number;
  clicks: number;
  paidOrders: number;
  grossKobo: string;
}

export interface FunnelStage {
  stage: string;
  count: number;
  rateFromViews?: number;
}

export interface Funnel {
  from: string;
  to: string;
  stages: FunnelStage[];
  overallPaidRate: number;
}

export interface SearchResults {
  users: Array<{
    id: string;
    name: string;
    username: string | null;
    email: string;
    profilePicture: string | null;
    role: string;
  }>;
  listings: Array<{
    id: string;
    title: string | null;
    listingType: string | null;
    status: string;
    moderationStatus: string;
    merchantId: string | null;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    status: string;
    amount: string;
    currency: string;
    createdAt: string;
    listingName: string | null;
  }>;
  reports: Array<{
    id: string;
    reason: string;
    status: string;
    tag: string[];
    postId: string | null;
    reportedId: string;
    createdAt: string;
  }>;
}

export interface RetentionData {
  grain: string;
  from: string;
  to: string;
  cohorts: Array<{
    cohort: string;
    size: number;
    retention: Array<{ offset: number; bucket: string; rate: number }>;
  }>;
}

export interface SearchAnalytics {
  from: string;
  to: string;
  totalSearches: number;
  uniqueActorsApprox: number;
  bySource: Array<{ source: string | null; count: number }>;
  byPlatform: Array<{ platform: string; count: number }>;
  queryLengthBuckets: Record<string, number>;
  avgResultCount: number | null;
  resultCountSamples: number;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip?: string | null;
  createdAt: string;
  actor: {
    id: string;
    firstname?: string | null;
    lastname?: string | null;
    username?: string | null;
    email?: string;
    role?: string;
  } | null;
}

export interface VerificationListItem {
  merchantId: string;
  user: {
    id: string;
    firstname?: string | null;
    lastname?: string | null;
    username?: string | null;
    email?: string;
    profilePicture?: string | null;
    phoneNumber?: string | null;
  } | null;
  category: { id: string; name: string } | null;
  isVerified: boolean;
  verificationStatus: string;
  activeSubscription: { id: string; planId: string; planName: string } | null;
  nin: Record<string, unknown> | null;
}

export interface VerificationDetail extends VerificationListItem {
  verification: Record<string, unknown> | null;
}

export interface CategoryFull {
  id: string;
  name: string;
  type?: string;
  isRole?: boolean;
  [key: string]: unknown;
}

export interface BulkReportResult {
  succeeded: string[];
  failed: Array<{ id: string; error: string }>;
}

export interface PostMerchantSummary {
  id: string;
  isVerified?: boolean;
  reportsCount?: number;
  user: {
    id?: string;
    firstname?: string | null;
    lastname?: string | null;
    username?: string | null;
    profilePicture?: string | null;
    email?: string;
    isDeleted?: boolean;
    suspendedAt?: string | null;
  } | null;
}

export interface PostListItem {
  id: string;
  title: string | null;
  listingType: string | null;
  status: string;
  moderationStatus: string;
  visibility: string;
  isDeleted?: boolean;
  slug?: string | null;
  description?: string | null;
  categoryId?: string | null;
  category?: { id: string; name: string } | null;
  location?: { id: string; formattedName?: string } | null;
  product?: Record<string, unknown> | null;
  property?: Record<string, unknown> | null;
  user?: PostMerchantSummary | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface PostDetail extends PostListItem {
  _count?: { reports: number; reviews: number; saves: number; views: number };
}

export interface OrderItem {
  id: string;
  userId: string | null;
  merchantId: string | null;
  postId: string | null;
  amount: string;
  quantity: number;
  status: string;
  reference: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null;
  merchant: { id: string; isVerified?: boolean; user?: { firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null } | null;
  listingName: string | null;
}

export interface ConversationItem {
  id: string;
  userId: string;
  merchantId: string;
  postId: string | null;
  lastMessageAt?: string | null;
  createdAt?: string;
  listingName?: string | null;
  user: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null;
  merchant: { id: string; isVerified?: boolean; user?: { firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null } | null;
  post?: { id: string; product?: { productName?: string } | null; property?: { listingName?: string } | null } | null;
  [key: string]: unknown;
}

export interface ConversationMessage {
  id: string;
  conversationId?: string;
  senderId?: string | null;
  content?: string | null;
  text?: string | null;
  type?: string | null;
  status?: string | null;
  createdAt: string;
  sender?: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null } | null;
  [key: string]: unknown;
}

export interface MediaItem {
  id: string;
  userId: string;
  postId?: string | null;
  type: string;
  status: string;
  mimeType?: string | null;
  fileSize?: string | null;
  hasFile?: boolean;
  createdAt: string;
  user: { id: string; firstname?: string | null; lastname?: string | null; username?: string | null; email?: string } | null;
  [key: string]: unknown;
}

export const REPORT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'New',
  IN_REVIEW: 'Under Review',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
};

/** Mirrors ALLOWED_TRANSITIONS in kova-backend src/Admin/Reports/admin.reports.controller.ts */
export const REPORT_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['IN_REVIEW', 'ESCALATED', 'RESOLVED', 'DISMISSED'],
  IN_REVIEW: ['ESCALATED', 'RESOLVED', 'DISMISSED', 'CLOSED'],
  ESCALATED: ['IN_REVIEW', 'RESOLVED', 'DISMISSED', 'CLOSED'],
  RESOLVED: ['REOPENED'],
  DISMISSED: ['REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['IN_REVIEW', 'ESCALATED', 'RESOLVED', 'DISMISSED'],
};

export interface ReportAlert {
  reportedId: string;
  openReports: number;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    profilePicture: string | null;
    reportsCount: number;
    ratingAvg: number | null;
    ratingCount: number;
  } | null;
}

export const REPORT_TAG_OPTIONS: Array<[string, string]> = [
  ['all', 'All Categories'],
  ['SCAM', 'Fraud / Scam'],
  ['FAKE_LISTING', 'Fake Listing'],
  ['ABUSE', 'Abuse / Harassment'],
  ['SPAM', 'Spam'],
  ['PAYMENT_ISSUES', 'Payment Issues'],
  ['UNAUTHORIZED_CHARGES', 'Unauthorized Charges'],
  ['PROPERTY_NOT_AS_DESCRIBED', 'Property Not as Described'],
  ['OTHER', 'Other'],
];

export const REPORT_STATUS_OPTIONS: Array<[string, string]> = [
  ['all', 'All Statuses'],
  ['PENDING', 'New'],
  ['IN_REVIEW', 'Under Review'],
  ['ESCALATED', 'Escalated'],
  ['RESOLVED', 'Resolved'],
  ['DISMISSED', 'Dismissed'],
  ['CLOSED', 'Closed'],
  ['REOPENED', 'Reopened'],
];
