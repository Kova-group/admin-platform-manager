import type { Page, Route } from '@playwright/test';

/**
 * Network-level stub of https://api.kovadml.com/api/v1 matching the real
 * backend contracts (envelope {success,data,...}, kobo money strings).
 * Fixture ids are uuidv7-shaped to mirror backend param validation.
 */

export const USER_1 = '01900000-0000-7000-8000-000000000001';
export const USER_2 = '01900000-0000-7000-8000-000000000002';
export const MOD_USER_ID = '01900000-0000-7000-8000-0000000000f7';
export const POST_1 = '01900000-0000-7000-8000-0000000000a9';
export const ORDER_1 = '01900000-0000-7000-8000-0000000000b9';
export const CONV_1 = '01900000-0000-7000-8000-0000000000c9';
export const MEDIA_1 = '01900000-0000-7000-8000-0000000000d9';
export const REPORT_1 = '01900000-0000-7000-8000-0000000000a1';
export const REVIEW_1 = '01900000-0000-7000-8000-0000000000b1';
export const TX_1 = '01900000-0000-7000-8000-0000000000c1';
export const REFERRAL_USE_1 = '01900000-0000-7000-8000-0000000000e7';
export const REFERRAL_EARNING_1 = '01900000-0000-7000-8000-0000000000e8';
export const REFERRAL_CREDIT_TX = '01900000-0000-7000-8000-0000000000e9';
export const PLAN_GOLD = '01900000-0000-7000-8000-0000000000d1';
export const CAT_1 = '01900000-0000-7000-8000-0000000000e1';

const overview = {
  from: '2026-01-01',
  to: '2026-12-18',
  rollupDays: 352,
  partialHistory: false,
  totals: {
    grossKobo: '115900000000',
    platformRevenueKobo: '5677100000',
    orders: 42,
    paidOrders: 35,
    paidConversion: 0.833,
    newUsers: 18,
    newMerchants: 6,
    activeUsersApprox: 400,
    views: 9000,
    clicks: 1200,
    saves: 300,
    chats: 150,
    webViews: 5000,
    handoffClicks: 200,
    events: 15000,
  },
  current: {
    totalUsers: 128,
    totalMerchants: 34,
    activeListings: 57,
    activeSubscriptions: 21,
    activeSubscriptionsByPlan: [
      { planId: PLAN_GOLD, planName: 'Gold', count: 9 },
      { planId: '01900000-0000-7000-8000-0000000000d2', planName: 'Blue / Basic', count: 12 },
    ],
  },
};

const chartSeries = [
  { label: '2026-11-01', volume: 10, value: '30000000000', revenue: '1470000000', profit: '1470000000', metricValue: '30000000000' },
  { label: '2026-12-01', volume: 25, value: '85900000000', revenue: '4207100000', profit: '4207100000', metricValue: '85900000000' },
];

const topMerchants = [
  {
    merchantId: USER_1,
    grossKobo: '15000000000',
    orders: 12,
    paidOrders: 9,
    views: 800,
    clicks: 120,
    merchant: {
      isVerified: true,
      ratingAvg: 4.8,
      user: { firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', email: 'adaeze@example.com', profilePicture: null },
      category: { id: CAT_1, name: 'Electronics' },
    },
  },
];

const usersPage = {
  success: true,
  data: [
    {
      id: USER_1,
      name: 'Adaeze Vendor',
      email: 'adaeze@example.com',
      phoneNumber: '08030000001',
      username: 'adaeze',
      profilePicture: null,
      role: 'CUSTOMER',
      accountStatus: 'active',
      createdAt: '2026-01-15T10:00:00.000Z',
      isVerified: true,
      subscription: { planId: PLAN_GOLD, planName: 'Gold', endDate: '2027-01-15T00:00:00.000Z' },
      category: { id: CAT_1, name: 'Electronics' },
      rating: 4.8,
      ratingCount: 23,
      followerCount: 41,
      dealsCount: 9,
      reportsCount: 0,
      listingsCount: 11,
      activeListingsCount: 9,
      transactionsCount: 35,
      totalTxValue: '115900000000',
    },
    {
      id: USER_2,
      name: 'Bello Agent',
      email: 'bello@example.com',
      phoneNumber: '08030000002',
      username: 'bello',
      profilePicture: null,
      role: 'CUSTOMER',
      accountStatus: 'suspended',
      createdAt: '2026-02-01T10:00:00.000Z',
      isVerified: false,
      subscription: null,
      category: null,
      rating: null,
      ratingCount: 0,
      followerCount: 0,
      dealsCount: 0,
      reportsCount: 6,
      listingsCount: 2,
      activeListingsCount: 1,
      transactionsCount: 3,
      totalTxValue: '450000000',
    },
  ],
  page: 1,
  limit: 20,
  total: 2,
  hasNext: false,
};

const userDetail = {
  success: true,
  data: {
    id: USER_1,
    name: 'Adaeze Vendor',
    email: 'adaeze@example.com',
    phoneNumber: '08030000001',
    firstname: 'Adaeze',
    lastname: 'Vendor',
    username: 'adaeze',
    profilePicture: null,
    role: 'CUSTOMER',
    accountStatus: 'active',
    suspendedAt: null,
    suspensionReason: null,
    isDeleted: false,
    deletedAt: null,
    profileCompleted: true,
    isOnline: true,
    lastSeen: '2026-12-18T09:00:00.000Z',
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    location: { town: 'Ikeja', formattedName: 'Ikeja, Lagos' },
    merchant: {
      isVerified: true,
      ratingAvg: 4.8,
      ratingCount: 23,
      followerCount: 41,
      dealsCount: 9,
      reportsCount: 0,
      category: { id: CAT_1, name: 'Electronics' },
    },
    subscription: {
      id: '01900000-0000-7000-8000-0000000000d9',
      planId: PLAN_GOLD,
      planName: 'Gold',
      price: '5000000',
      currency: 'NGN',
      status: 'ACTIVE',
      startDate: '2026-01-15T00:00:00.000Z',
      endDate: '2027-01-15T00:00:00.000Z',
    },
    stats: {
      totalListings: 11,
      activeListings: 9,
      totalTransactions: 40,
      transactions: [{ status: 'SUCCESS', count: 35, totalAmount: '115900000000' }],
    },
  },
};

const reportItem = {
  id: REPORT_1,
  reason: 'Seller never delivered the phone after payment.',
  status: 'PENDING',
  tag: ['SCAM'],
  postId: null,
  reportedId: USER_2,
  reporterId: USER_1,
  reporter: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', profilePicture: null },
  reported: { id: USER_2, firstname: 'Bello', lastname: 'Agent', username: 'bello', profilePicture: null },
  assigneeId: null,
  assignee: null,
  post: null,
  targetType: 'user',
  targetId: USER_2,
  createdAt: '2026-12-17T10:00:00.000Z',
  resolverId: null,
};

const reviewItem = {
  id: REVIEW_1,
  rating: 1,
  comment: 'Terrible experience, would not recommend.',
  moderationStatus: 'VISIBLE',
  merchantId: USER_2,
  postId: null,
  reviewer: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', profilePicture: null },
  merchant: { id: USER_2, ratingAvg: 2.1, user: { firstname: 'Bello', lastname: 'Agent', username: 'bello' } },
  post: null,
  targetType: 'merchant',
  targetId: USER_2,
  createdAt: '2026-12-16T10:00:00.000Z',
};

const txSummary = {
  id: TX_1,
  type: 'PRODUCT_PURCHASE',
  status: 'SUCCESS',
  amount: '250000000',
  platformCharge: '12250000',
  transactionCharge: '0',
  currency: 'NGN',
  createdAt: '2026-12-18T08:00:00.000Z',
  payerId: USER_1,
  payeeId: USER_2,
  postId: null,
  paymentGateway: { provider: 'paystack', providerRef: 'PSK_test_1', status: 'success', environment: 'TEST' },
  environment: 'TEST',
  payer: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', email: 'adaeze@example.com' },
  payee: { id: USER_2, firstname: 'Bello', lastname: 'Agent', username: 'bello', email: 'bello@example.com' },
  listingName: 'iPhone 15 Pro',
};

const postItem = {
  id: POST_1,
  title: 'iPhone 15 Pro',
  listingType: 'PRODUCT',
  status: 'PUBLISHED',
  moderationStatus: 'CLEAN',
  visibility: 'PUBLIC',
  isDeleted: false,
  slug: 'iphone-15-pro',
  description: 'Slightly used iPhone 15 Pro, works perfectly.',
  categoryId: CAT_1,
  category: { id: CAT_1, name: 'Electronics' },
  location: { id: 'loc-1', formattedName: 'Ikeja, Lagos' },
  product: { productName: 'iPhone 15 Pro', productPrice: 250000000, quantityAvailable: 3, productCondition: 'NEW' },
  property: null,
  user: {
    id: USER_1,
    isVerified: true,
    reportsCount: 0,
    user: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', profilePicture: null, email: 'adaeze@example.com' },
  },
  createdAt: '2026-12-17T10:00:00.000Z',
  _count: { reports: 1, reviews: 2, saves: 5, views: 100 },
};

const orderItem = {
  id: ORDER_1,
  userId: USER_2,
  merchantId: USER_1,
  postId: POST_1,
  amount: '250000000',
  quantity: 1,
  status: 'PROCESSED',
  reference: 'ORD-TEST-1',
  createdAt: '2026-12-18T08:00:00.000Z',
  updatedAt: '2026-12-18T08:00:00.000Z',
  user: { id: USER_2, firstname: 'Bello', lastname: 'Agent', username: 'bello', email: 'bello@example.com' },
  merchant: {
    id: USER_1,
    isVerified: true,
    user: { firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', email: 'adaeze@example.com' },
  },
  listingName: 'iPhone 15 Pro',
};

const conversationItem = {
  id: CONV_1,
  userId: USER_2,
  merchantId: USER_1,
  postId: POST_1,
  lastMessageAt: '2026-12-18T09:00:00.000Z',
  createdAt: '2026-12-18T08:30:00.000Z',
  listingName: 'iPhone 15 Pro',
  user: { id: USER_2, firstname: 'Bello', lastname: 'Agent', username: 'bello', email: 'bello@example.com' },
  merchant: {
    id: USER_1,
    isVerified: true,
    user: { firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', email: 'adaeze@example.com' },
  },
  post: { id: POST_1, product: { productName: 'iPhone 15 Pro' }, property: null },
};

const conversationMessages = [
  {
    id: '01900000-0000-7000-8000-0000000000e9',
    conversationId: CONV_1,
    senderId: USER_2,
    type: 'TEXT',
    content: 'Hello, is this still available?',
    status: 'SENT',
    createdAt: '2026-12-18T09:00:00.000Z',
    sender: { id: USER_2, firstname: 'Bello', lastname: 'Agent', username: 'bello' },
  },
];

const mediaItem = {
  id: MEDIA_1,
  userId: USER_1,
  postId: POST_1,
  type: 'POST',
  status: 'UPLOADED',
  mimeType: 'image/jpeg',
  fileSize: '204800',
  hasFile: true,
  createdAt: '2026-12-17T10:00:00.000Z',
  user: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', email: 'adaeze@example.com' },
};

const auditItem = {
  id: 'audit-1',
  actorId: USER_1,
  action: 'report.status_change',
  entityType: 'Report',
  entityId: REPORT_1,
  before: { status: 'PENDING' },
  after: { status: 'IN_REVIEW' },
  reason: 'Investigation started',
  createdAt: '2026-12-18T09:00:00.000Z',
  actor: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', email: 'adaeze@example.com', role: 'ADMIN' },
};

const verificationItem = {
  merchantId: USER_1,
  user: {
    id: USER_1,
    firstname: 'Adaeze',
    lastname: 'Vendor',
    username: 'adaeze',
    email: 'adaeze@example.com',
    profilePicture: null,
    phoneNumber: '08030000001',
  },
  category: { id: CAT_1, name: 'Electronics' },
  isVerified: false,
  verificationStatus: 'PENDING_CONFIRMATION',
  activeSubscription: { id: 'sub-1', planId: PLAN_GOLD, planName: 'Gold' },
  nin: { status: 'PENDING_CONFIRMATION' },
};

const retentionData = {
  grain: 'week',
  from: '2026-01-01',
  to: '2026-12-18',
  cohorts: [
    {
      cohort: '2026-12-08',
      size: 4,
      retention: [
        { offset: 0, bucket: '2026-12-08', rate: 1 },
        { offset: 1, bucket: '2026-12-15', rate: 0.5 },
      ],
    },
  ],
};

const searchAnalyticsData = {
  from: '2026-01-01',
  to: '2026-12-18',
  totalSearches: 42,
  uniqueActorsApprox: 17,
  bySource: [{ source: 'marketplace', count: 30 }],
  byPlatform: [{ platform: 'web', count: 42 }],
  queryLengthBuckets: { '1-3': 10, '4-6': 20 },
  avgResultCount: 12.5,
  resultCountSamples: 40,
};

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function csv(route: Route, filename: string) {
  return route.fulfill({
    status: 200,
    contentType: 'text/csv',
    headers: { 'Content-Disposition': `attachment; filename="${filename}"` },
    body: 'id,name\n1,test\n',
  });
}

export async function stubApi(page: Page): Promise<void> {
  // Stateful Paystack mode for badge/toggle flows (reset per test).
  let paystackMode: 'test' | 'live' = 'test';
  // Stateful referral reward rate (reset per test).
  let referralRate = 100;
  // Matches the production API origin and any local-backend origin
  // (NEXT_PUBLIC_KOVA_API_BASE_URL=http://localhost:<port>/api/v1).
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    const method = request.method();

    if (path === '/auth/signin/email' && method === 'POST') {
      const body = request.postDataJSON() as { email?: string };
      if (body.email === '2fa@example.com') {
        return json(route, { success: true, requires2fa: true, challengeToken: 'challenge-token' });
      }
      return json(route, { success: true, message: 'successful login', access_token: 'test-token', refresh_token: 'test-refresh' });
    }
    if (path === '/auth/2fa/challenge' && method === 'POST') {
      return json(route, { success: true, message: 'successful login', access_token: 'test-token', refresh_token: 'test-refresh' });
    }
    if (path === '/auth/refresh' && method === 'POST') {
      return json(route, { success: true, access_token: 'test-token', refresh_token: 'test-refresh' });
    }

    if (path === '/admin/users/export' && method === 'GET') return csv(route, 'users-export.csv');
    if (path === '/admin/transactions/export' && method === 'GET') return csv(route, 'transactions-export.csv');
    if (path === '/admin/audit-logs/export' && method === 'GET') return csv(route, 'audit-logs-export.csv');

    if (path === '/admin/settings/platform-fee') {
      if (method === 'PATCH') return json(route, { success: true, message: 'Platform fee updated', data: { ratePercent: 5 } });
      return json(route, { success: true, data: { ratePercent: 4.9 } });
    }
    if (path === '/admin/settings/paystack-mode') {
      if (method === 'PATCH') {
        const body = (route.request().postDataJSON() ?? {}) as { mode?: string };
        paystackMode = body.mode === 'live' ? 'live' : 'test';
        return json(route, { success: true, message: `Paystack mode switched to ${paystackMode}`, data: { mode: paystackMode, testConfigured: true, liveConfigured: true } });
      }
      return json(route, { success: true, data: { mode: paystackMode, testConfigured: true, liveConfigured: true } });
    }
    if (path === '/admin/settings/referral-reward') {
      if (method === 'PATCH') {
        const body = (route.request().postDataJSON() ?? {}) as { ratePercent?: unknown; reason?: unknown };
        const ratePercent = Number(body.ratePercent);
        const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
        const twoDecimals = Number.isFinite(ratePercent) && Math.abs(ratePercent * 100 - Math.round(ratePercent * 100)) < 1e-9;
        if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 100 || !twoDecimals) {
          return json(route, { success: false, message: 'ratePercent must be a number between 0 and 100 with at most two decimal places' }, 400);
        }
        if (reason.length < 3) return json(route, { success: false, message: 'Reason is required' }, 400);
        referralRate = ratePercent;
        return json(route, { success: true, message: 'Referral reward updated', data: { ratePercent: referralRate } });
      }
      return json(route, { success: true, data: { ratePercent: referralRate } });
    }
    if (path === '/admin/referrals/referrers') {
      return json(route, {
        success: true,
        data: [{
          referrerUser: { id: USER_1, username: 'ada_creates', email: 'ada@example.test', firstname: 'Ada', lastname: 'Creates', fullName: 'Ada Creates' },
          legacyCode: 'ref_ABC123DEF0',
          shareableCode: 'ada_creates',
          referralCount: 1,
          lifetimeReferrals: 1,
          completedCount: 1,
          earnings: { total: 225000, pending: 0, paid: 225000, currency: 'NGN' },
          referralSince: '2026-12-20T10:00:00.000Z',
        }],
        page: 1, limit: 20, total: 1, hasNext: false,
      });
    }
    if (path === '/admin/referrals') {
      const status = url.searchParams.get('status');
      const item = {
        id: REFERRAL_USE_1,
        status: 'COMPLETED',
        commissionsEarned: 1,
        commissionsTotal: 1,
        createdAt: '2026-12-20T10:00:00.000Z',
        referrer: { id: USER_1, username: 'ada_creates', email: 'ada@example.test', firstname: 'Ada', lastname: 'Creates', fullName: 'Ada Creates', legacyCode: 'ref_ABC123DEF0', shareableCode: 'ada_creates' },
        referredUser: { id: USER_2, username: 'bola_buys', email: 'bola@example.test', firstname: 'Bola', lastname: 'Buys', fullName: 'Bola Buys' },
        earnings: {
          count: 1, total: 225000, paid: 225000, pending: 0, cancelled: 0,
          events: [{
            id: REFERRAL_EARNING_1, amount: 225000, currency: 'NGN', status: 'PAID',
            rewardBaseKobo: '900000', rewardRateBps: 2500,
            creditTransactionId: REFERRAL_CREDIT_TX, qualifyingTransactionId: TX_1,
            createdAt: '2026-12-21T09:00:00.000Z',
          }],
        },
      };
      const filtered = status && status !== item.status ? [] : [item];
      return json(route, {
        success: true,
        data: filtered,
        page: 1, limit: 20, total: filtered.length, hasNext: false,
        summary: {
          byStatus: { PENDING: 0, ACTIVE: 0, COMPLETED: 1 },
          earnings: { total: 225000, pending: 0, paid: 225000, cancelled: 0, currency: 'NGN' },
          reservedCheckouts: 1,
        },
      });
    }
    if (path.startsWith('/admin/referrals/')) {
      return json(route, {
        success: true,
        data: {
          id: REFERRAL_USE_1,
          status: 'COMPLETED',
          commissionsEarned: 1,
          commissionsTotal: 1,
          createdAt: '2026-12-20T10:00:00.000Z',
          updatedAt: '2026-12-21T09:00:00.000Z',
          referrer: {
            id: USER_1, username: 'ada_creates', email: 'ada@example.test', firstname: 'Ada', lastname: 'Creates', fullName: 'Ada Creates',
            legacyCode: 'ref_ABC123DEF0', shareableCode: 'ada_creates',
            totals: { totalEarnings: 225000, pendingEarnings: 0, paidEarnings: 225000, referralCount: 1, activeCount: 1, referralSince: '2026-12-20T10:00:00.000Z' },
          },
          referredUser: { id: USER_2, username: 'bola_buys', email: 'bola@example.test', firstname: 'Bola', lastname: 'Buys', fullName: 'Bola Buys' },
          earnings: [{
            id: REFERRAL_EARNING_1, amount: 225000, currency: 'NGN', status: 'PAID',
            rewardBaseKobo: '900000', rewardRateBps: 2500,
            creditTransactionId: REFERRAL_CREDIT_TX, qualifyingTransactionId: TX_1,
            createdAt: '2026-12-21T09:00:00.000Z',
            creditTransaction: { id: REFERRAL_CREDIT_TX, amount: '225000', status: 'SUCCESS', currency: 'NGN', createdAt: '2026-12-21T09:00:00.000Z' },
            qualifyingTransaction: { id: TX_1, amountKobo: '30000000', type: 'POST_PAYMENT', status: 'SUCCESS', currency: 'NGN', payerId: USER_2, payeeId: USER_1, postId: POST_1, platformChargeKobo: '675000', createdAt: '2026-12-21T09:00:00.000Z' },
          }],
        },
      });
    }
    if (path === '/admin/analytics/overview') return json(route, { success: true, data: overview });
    if (path === '/admin/analytics/chart') return json(route, { success: true, data: { bucket: 'month', metric: 'value', series: chartSeries } });
    if (path === '/admin/analytics/top-merchants') return json(route, { success: true, data: topMerchants });
    if (path === '/admin/analytics/top-categories') {
      return json(route, {
        success: true,
        data: [{ categoryId: CAT_1, categoryName: 'Electronics', listingsCount: 4, views: 900, clicks: 80, paidOrders: 7, grossKobo: '9000000000' }],
      });
    }
    if (path === '/admin/analytics/funnel') {
      return json(route, {
        success: true,
        data: {
          from: '2026-01-01',
          to: '2026-12-18',
          stages: [
            { stage: 'views', count: 9000, rateFromViews: 1 },
            { stage: 'clicks', count: 1200, rateFromViews: 0.13 },
            { stage: 'chats', count: 150, rateFromViews: 0.016 },
            { stage: 'orders', count: 42, rateFromViews: 0.004 },
            { stage: 'paidOrders', count: 35, rateFromViews: 0.003 },
          ],
          overallPaidRate: 0.0039,
        },
      });
    }
    if (path === '/admin/analytics/retention') return json(route, { success: true, data: retentionData });
    if (path === '/admin/analytics/search') return json(route, { success: true, data: searchAnalyticsData });
    if (path === '/admin/dashboard/recent-transactions') {
      const env = url.searchParams.get('environment');
      return json(route, { success: true, data: env === 'LIVE' ? [] : [txSummary] });
    }
    if (path === '/admin/transactions' ) {
      const env = url.searchParams.get('environment');
      if (env === 'LIVE') return json(route, { success: true, data: [], page: 1, limit: 20, total: 0, hasNext: false });
      return json(route, { success: true, data: [txSummary], page: 1, limit: 20, total: 1, hasNext: false });
    }
    if (path.startsWith('/admin/transactions/')) {
      return json(route, { success: true, data: { ...txSummary, events: [], referralEarning: null } });
    }

    if (path === '/admin/posts' && method === 'GET') {
      return json(route, { success: true, data: [postItem], page: 1, limit: 20, total: 1, hasNext: false });
    }
    const postMatch = path.match(/^\/admin\/posts\/([^/]+)(\/(.*))?$/);
    if (postMatch) {
      const [, id, , sub] = postMatch;
      if (sub === 'remove') return json(route, { success: true, data: { ...postItem, id, isDeleted: true, moderationStatus: 'REMOVED' } });
      if (sub === 'restore') return json(route, { success: true, data: { ...postItem, id, isDeleted: false, moderationStatus: 'CLEAN' } });
      if (method === 'PATCH') {
        const body = request.postDataJSON() as { moderationStatus?: string; visibility?: string };
        return json(route, {
          success: true,
          message: 'Listing moderation updated.',
          data: { ...postItem, id, moderationStatus: body.moderationStatus ?? postItem.moderationStatus, visibility: body.visibility ?? postItem.visibility },
        });
      }
      return json(route, { success: true, data: postItem });
    }

    if (path === '/admin/orders' && method === 'GET') {
      return json(route, { success: true, data: [orderItem], page: 1, limit: 20, total: 1, hasNext: false });
    }
    if (path.startsWith('/admin/orders/')) return json(route, { success: true, data: orderItem });

    if (path === '/admin/conversations' && method === 'GET') {
      return json(route, { success: true, data: [conversationItem], page: 1, limit: 20, total: 1, hasNext: false });
    }
    if (path.startsWith('/admin/conversations/') && path.endsWith('/messages')) {
      return json(route, { success: true, data: conversationMessages, page: 1, limit: 20, total: conversationMessages.length, hasNext: false });
    }

    if (path === '/admin/media' && method === 'GET') {
      return json(route, { success: true, data: [mediaItem], page: 1, limit: 20, total: 1, hasNext: false });
    }
    if (path.startsWith('/admin/media/') && method === 'PATCH') {
      const body = request.postDataJSON() as { status?: string };
      return json(route, { success: true, data: { ...mediaItem, status: body.status ?? mediaItem.status } });
    }

    if (path === '/admin/audit-logs' && method === 'GET') {
      return json(route, { success: true, data: [auditItem], page: 1, limit: 20, total: 1, hasNext: false });
    }

    if (path === '/admin/verifications' && method === 'GET') {
      const limit = url.searchParams.get('limit');
      return json(route, {
        success: true,
        data: [verificationItem],
        page: 1,
        limit: limit ? Number(limit) : 20,
        total: 1,
        hasNext: false,
      });
    }
    const verificationMatch = path.match(/^\/admin\/verifications\/([^/]+)(\/(.*))?$/);
    if (verificationMatch) {
      const [, merchantId, , sub] = verificationMatch;
      if (sub === 'override' && method === 'POST') {
        const body = request.postDataJSON() as { decision?: string };
        return json(route, {
          success: true,
          message: body.decision === 'approve' ? 'Verification approved.' : 'Verification rejected.',
          data: { ...verificationItem, merchantId },
        });
      }
      if (sub === 'revoke-badge' && method === 'POST') {
        return json(route, { success: true, message: 'Verification badge revoked.', data: { ...verificationItem, merchantId, isVerified: false } });
      }
      return json(route, {
        success: true,
        data: {
          ...verificationItem,
          merchantId,
          verification: { id: merchantId, status: verificationItem.verificationStatus, createdAt: '2026-12-17T10:00:00.000Z' },
        },
      });
    }

    if (path === '/admin/plans') {
      if (method === 'POST') {
        const body = request.postDataJSON() as { name?: string; price?: string; planCode?: string };
        return json(route, {
          success: true,
          message: 'Plan created.',
          data: { id: '01900000-0000-7000-8000-0000000000d3', name: body.name ?? 'New Plan', type: 'VERIFICATION', price: body.price ?? '0', currency: 'NGN', billingInterval: 'MONTHLY', planCode: body.planCode ?? 'new', isActive: true },
        }, 201);
      }
      return json(route, {
        success: true,
        data: [
          { id: PLAN_GOLD, name: 'Gold', type: 'VERIFICATION', price: '5000000', currency: 'NGN', billingInterval: 'YEARLY', planCode: 'gold', isActive: true },
          { id: '01900000-0000-7000-8000-0000000000d2', name: 'Blue / Basic', type: 'VERIFICATION', price: '0', currency: 'NGN', billingInterval: 'MONTHLY', planCode: 'blue', isActive: true },
        ],
      });
    }
    const planMatch = path.match(/^\/admin\/plans\/([^/]+)(\/(.*))?$/);
    if (planMatch) {
      const [, id, , sub] = planMatch;
      if (sub === 'deactivate' && method === 'POST') {
        return json(route, { success: true, message: 'Plan deactivated.', data: { id, isActive: false } });
      }
      if (method === 'PATCH') {
        const body = request.postDataJSON() as { name?: string; price?: string };
        return json(route, {
          success: true,
          message: 'Plan updated.',
          data: { id, name: body.name ?? 'Gold', type: 'VERIFICATION', price: body.price ?? '5000000', currency: 'NGN', billingInterval: 'YEARLY', planCode: 'gold', isActive: true },
        });
      }
      return json(route, { success: true, data: { id } });
    }

    if (path === '/admin/categories') {
      if (method === 'POST') {
        const body = (request.postDataJSON() as Array<{ name?: string }>)[0];
        return json(route, { success: true, message: 'Category created.', data: { id: '01900000-0000-7000-8000-0000000000e3', name: body?.name ?? 'New', type: 'PRODUCT', isRole: false } }, 201);
      }
      return json(route, { success: true, data: [{ id: CAT_1, name: 'Electronics', type: 'PRODUCT', isRole: false }] });
    }
    if (path.startsWith('/admin/categories/') && method === 'PATCH') {
      const body = request.postDataJSON() as { name?: string };
      return json(route, { success: true, message: 'Category updated.', data: { id: CAT_1, name: body.name ?? 'Electronics', type: 'PRODUCT', isRole: false } });
    }

    if (path === '/admin/subscriptions/assign' && method === 'POST') {
      return json(route, { success: true, message: 'Subscription assigned', data: { id: 'sub-1' } });
    }
    const subscriptionMatch = path.match(/^\/admin\/subscriptions\/([^/]+)\/(extend|revoke)$/);
    if (subscriptionMatch && method === 'POST') {
      const [, id, action] = subscriptionMatch;
      return json(route, {
        success: true,
        message: action === 'extend' ? 'Subscription extended.' : 'Subscription revoked.',
        data: { id, status: action === 'extend' ? 'ACTIVE' : 'REVOKED' },
      });
    }

    if (path === '/admin/users' && method === 'GET') {
      const role = url.searchParams.get('role');
      if (role === 'ADMIN' || role === 'MODERATOR') {
        return json(route, {
          success: true,
          data: [{ id: '01900000-0000-7000-8000-0000000000f1', name: 'Mary Moderator', username: 'mary', role }],
          page: 1, limit: 50, total: 1, hasNext: false,
        });
      }
      return json(route, usersPage);
    }
    if (path === '/admin/users' && method === 'POST') {
      const body = request.postDataJSON() as { email?: string };
      return json(route, {
        success: true,
        message: 'User created.',
        data: { id: '01900000-0000-7000-8000-0000000000f3', email: body.email ?? 'new@example.com' },
      }, 201);
    }
    if ((path === '/admin/users/bulk-suspend' || path === '/admin/users/bulk-unsuspend') && method === 'POST') {
      const body = request.postDataJSON() as { userIds?: string[] };
      const count = body.userIds?.length ?? 0;
      return json(route, {
        success: true,
        message: path.endsWith('bulk-suspend') ? `${count} user(s) suspended.` : `${count} user(s) reactivated.`,
        data: { affected: count },
      });
    }

    const userMatch = path.match(/^\/admin\/users\/([^/]+)(\/(.*))?$/);
    if (userMatch) {
      const [, id, , sub] = userMatch;
      if (sub === 'role' && method === 'POST') {
        const body = request.postDataJSON() as { role?: string };
        return json(route, { success: true, message: `Role changed to ${body.role ?? ''}.`, data: { id, role: body.role } });
      }
      if (sub === '2fa/reset' && method === 'POST') {
        return json(route, { success: false, error: { message: '2FA is not enrolled for this user', code: 'CONFLICT', statusCode: 409 } }, 409);
      }
      if (!sub) {
        if (id === MOD_USER_ID) {
          return json(route, {
            success: true,
            data: {
              ...userDetail.data,
              id: MOD_USER_ID,
              name: 'Mary Mod',
              firstname: 'Mary',
              lastname: 'Mod',
              username: 'marymod',
              email: 'mod@example.com',
              role: 'MODERATOR',
              subscription: null,
            },
          });
        }
        return json(route, userDetail);
      }
      if (sub === 'listings') return json(route, { success: true, data: [], page: 1, limit: 20, total: 0, hasNext: false });
      if (sub === 'transactions') return json(route, { success: true, data: [txSummary], page: 1, limit: 20, total: 1, hasNext: false });
      if (sub === 'reviews') return json(route, { success: true, data: [reviewItem], page: 1, limit: 20, total: 1, hasNext: false });
      if (sub === 'reports') return json(route, { success: true, data: [reportItem], page: 1, limit: 20, total: 1, hasNext: false });
      if (sub === 'subscription-history') return json(route, { success: true, data: [], page: 1, limit: 20, total: 0, hasNext: false });
      if (sub === 'suspend' || sub === 'unsuspend' || sub === 'block' || sub === 'restore') {
        return json(route, { success: true, data: { id, accountStatus: 'active' } });
      }
      return json(route, { success: true, data: userDetail.data });
    }

    if (path === '/admin/reports/alerts') {
      return json(route, {
        success: true,
        data: {
          threshold: 5,
          alerts: [
            {
              reportedId: USER_2,
              openReports: 6,
              user: { id: USER_2, name: 'Bello Agent', username: 'bello', profilePicture: null, reportsCount: 6, ratingAvg: 2.1, ratingCount: 4 },
            },
          ],
        },
      });
    }
    if (path === '/admin/reports' && method === 'GET') {
      const limit = url.searchParams.get('limit');
      if (limit === '1') {
        const statusParam = url.searchParams.get('status');
        const total = statusParam === 'PENDING' ? 3 : statusParam === 'ESCALATED' ? 1 : 12;
        return json(route, { success: true, data: [], page: 1, limit: 1, total, hasNext: total > 1 });
      }
      return json(route, { success: true, data: [reportItem], page: 1, limit: 20, total: 1, hasNext: false });
    }
    const reportMatch = path.match(/^\/admin\/reports\/([^/]+)(\/(.*))?$/);
    if (reportMatch) {
      const [, id, , sub] = reportMatch;
      if (sub === 'history') return json(route, { success: true, data: [] });
      if (sub === 'notes' && method === 'POST') return json(route, { success: true, data: { id: 'note-1' } }, 201);
      if (method === 'PATCH') {
        const body = request.postDataJSON() as { status?: string };
        return json(route, { success: true, data: { ...reportItem, id, status: body.status ?? reportItem.status } });
      }
      return json(route, { success: true, data: reportItem });
    }

    if (path === '/admin/reviews' && method === 'GET') {
      return json(route, { success: true, data: [reviewItem], page: 1, limit: 20, total: 1, hasNext: false });
    }
    if (path.startsWith('/admin/reviews/') && method === 'PATCH') {
      const body = request.postDataJSON() as { moderationStatus?: string };
      return json(route, { success: true, data: { ...reviewItem, moderationStatus: body.moderationStatus ?? 'HIDDEN' } });
    }

    if (path.startsWith('/admin/posts/')) {
      return json(route, { success: true, message: 'ok', data: { id: 'post-1' } });
    }

    if (path === '/admin/search') {
      return json(route, {
        success: true,
        data: {
          users: [{ id: USER_1, name: 'Adaeze Vendor', username: 'adaeze', email: 'adaeze@example.com', profilePicture: null, role: 'CUSTOMER' }],
          listings: [],
          transactions: [],
          reports: [],
        },
      });
    }

    return json(route, { success: true, data: {} });
  });
}

export async function seedSession(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('kova_admin_token', 'test-token');
    localStorage.setItem('kova_admin_refresh_token', 'test-refresh');
  });
}

function fakeJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.test-signature`;
}

/** Admin session JWT for role-gated actions (refund, create user, exports). */
export async function seedAdminSession(page: Page): Promise<void> {
  const token = fakeJwt({ id: USER_1, email: 'admin@example.com', role: 'ADMIN', exp: 4102444800 });
  await page.addInitScript((jwt) => {
    localStorage.setItem('kova_admin_token', jwt);
    localStorage.setItem('kova_admin_refresh_token', 'test-refresh');
  }, token);
}

/** Moderator session: real-shaped JWT so role-aware UI (nav filtering,
 * identity label) resolves MODERATOR from the stubbed profile endpoint. */
export async function seedModSession(page: Page): Promise<void> {
  const token = fakeJwt({ id: MOD_USER_ID, email: 'mod@example.com', role: 'MODERATOR', exp: 4102444800 });
  await page.addInitScript((jwt) => {
    localStorage.setItem('kova_admin_token', jwt);
    localStorage.setItem('kova_admin_refresh_token', 'test-refresh');
  }, token);
}
