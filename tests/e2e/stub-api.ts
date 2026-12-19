import type { Page, Route } from '@playwright/test';

/**
 * Network-level stub of https://api.kovadml.com/api/v1 matching the real
 * backend contracts (envelope {success,data,...}, kobo money strings).
 * Fixture ids are uuidv7-shaped to mirror backend param validation.
 */

export const USER_1 = '01900000-0000-7000-8000-000000000001';
export const USER_2 = '01900000-0000-7000-8000-000000000002';
export const REPORT_1 = '01900000-0000-7000-8000-0000000000a1';
export const REVIEW_1 = '01900000-0000-7000-8000-0000000000b1';
export const TX_1 = '01900000-0000-7000-8000-0000000000c1';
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
  paymentGateway: { provider: 'paystack', providerRef: 'PSK_test_1', status: 'success' },
  payer: { id: USER_1, firstname: 'Adaeze', lastname: 'Vendor', username: 'adaeze', email: 'adaeze@example.com' },
  payee: { id: USER_2, firstname: 'Bello', lastname: 'Agent', username: 'bello', email: 'bello@example.com' },
  listingName: 'iPhone 15 Pro',
};

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

export async function stubApi(page: Page): Promise<void> {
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

    if (path === '/admin/settings/platform-fee') {
      if (method === 'PATCH') return json(route, { success: true, message: 'Platform fee updated', data: { ratePercent: 5 } });
      return json(route, { success: true, data: { ratePercent: 4.9 } });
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
    if (path === '/admin/dashboard/recent-transactions') return json(route, { success: true, data: [txSummary] });
    if (path === '/admin/transactions' ) {
      return json(route, { success: true, data: [txSummary], page: 1, limit: 20, total: 1, hasNext: false });
    }
    if (path.startsWith('/admin/transactions/')) {
      return json(route, { success: true, data: { ...txSummary, events: [], referralEarning: null } });
    }

    if (path === '/admin/plans') {
      return json(route, {
        success: true,
        data: [
          { id: PLAN_GOLD, name: 'Gold', type: 'VERIFIED', price: '5000000', currency: 'NGN', isActive: true },
          { id: '01900000-0000-7000-8000-0000000000d2', name: 'Blue / Basic', type: 'FREE', price: '0', currency: 'NGN', isActive: true },
        ],
      });
    }
    if (path === '/admin/categories') return json(route, { success: true, data: [{ id: CAT_1, name: 'Electronics' }] });
    if (path === '/admin/subscriptions/assign' && method === 'POST') {
      return json(route, { success: true, message: 'Subscription assigned', data: { id: 'sub-1' } });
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
    const userMatch = path.match(/^\/admin\/users\/([^/]+)(\/(.*))?$/);
    if (userMatch) {
      const [, id, , sub] = userMatch;
      if (!sub) return json(route, userDetail);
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
