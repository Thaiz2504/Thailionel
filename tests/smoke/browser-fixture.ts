// API chỉ dùng cho test giao diện. Không thay thế bộ kiểm thử nghiệp vụ với PostgreSQL.
import assert from 'node:assert/strict';
let stops: NonNullable<TripOverview['itinerary']> = [];
import { shiftDay, todayInput, type TripOverview, type TripSummary } from '../../src/lib/trip-ui.ts';
import { allocateShares, sharesMatchEqual } from '../../src/server/domain/money.ts';
import { safeNextPath } from '../../src/server/auth/safeNext.ts';

export const tripId = '11111111-1111-4111-8111-111111111111',
  base = '/api/trips/' + tripId;
export const today = todayInput(),
  start = shiftDay(today, 2),
  end = shiftDay(today, 4);
export const state = {
  authenticated: false,
  emailFeatures: true,
  codeRecovery: false,
  viewer: 'org',
  created: false,
  badTripOverview: false,
  extraTrips: [] as TripSummary[],
  pollTallyOverride: undefined as TripOverview['tally'] | undefined,
  pollAttempts: 0,
  overviewReads: 0,
  inactiveIds: [] as string[],
  accountProfile: { name: 'Minh Anh', image: null as string | null },
};
let fixturePassword = 'Travel-test-123',
  recoveryUsed = false;
const people = [
  { id: 'org', displayName: 'An', isOrganizer: true },
  { id: 'bob', displayName: 'Bình', isOrganizer: false },
];
const profiles = Object.fromEntries(
  people.map((p) => [
    p.id,
    {
      id: p.id,
      availableDays: [] as string[],
      budgetVnd: null as number | null,
      ballot: null as TripOverview['me']['ballot'],
      participation: 'PENDING' as 'PENDING' | 'JOINED' | 'WITHDRAWN',
      recoveryNotice: false,
    },
  ]),
);
export const trip: TripOverview['trip'] = {
  id: tripId,
  name: 'Kèo kiểm thử',
  status: 'COLLECTING',
  version: 1,
  windowStart: start,
  windowEnd: end,
  voteDeadline: null,
  confirmDeadline: null,
  finalOptionId: null,
};
let options: TripOverview['options'] = [];
let expenses: any[] = [],
  settlements: any[] = [];
const invite = { token: 'test-link', enabled: true, inviteVersion: 1 };

function overview(): TripOverview {
  state.overviewReads++;
  const org = state.viewer === 'org';
  const readonly = trip.status === 'CLOSED' || trip.status === 'CANCELLED';
  const allowed = [
    'VIEW',
    'RECOVERY_LINK_SELF',
    ...(!org ? ['ANONYMIZE_SELF'] : []),
    ...(org && !readonly
      ? ['MANAGE_INVITE', 'ADJUST', 'CLOSE_OR_CANCEL', 'REMOVE_MEMBER', 'RECOVERY_LINK_OTHERS']
      : []),
  ];
  if (trip.status === 'COLLECTING' || trip.status === 'VOTING') allowed.push('EDIT_AVAILABILITY');
  if (trip.status === 'COLLECTING' && org) allowed.push('OPEN_POLL');
  if (trip.status === 'VOTING') {
    if (Date.parse(trip.voteDeadline!) > Date.now()) allowed.push('VOTE');
    if (org) allowed.push('FINALIZE');
  }
  if (trip.status === 'FINALIZED') allowed.push('SET_PARTICIPATION');
  return {
    serverTime: new Date().toISOString(),
    trip,
    role: org ? 'ORGANIZER' : 'MEMBER',
    me: profiles[state.viewer]!,
    members: people.map((p) => ({
      ...p,
      participation: profiles[p.id]!.participation,
      daysDeclared: profiles[p.id]!.availableDays.length,
    })),
    ...(allowed.includes('OPEN_POLL')
      ? {
          suggestedDates: profiles.org!.availableDays.map((day) => ({
            start: day,
            end: day,
            duration: 1,
            count: 1,
          })),
        }
      : {}),
    options,
    availabilityByDay: profiles[state.viewer]!.availableDays.map((day) => ({ day, count: 1 })),
    tally:
      state.pollTallyOverride !== undefined
        ? state.pollTallyOverride
        : profiles[state.viewer]!.ballot
          ? {
              perOption: Object.fromEntries(options.map((o, i) => [o.id, i === 0 ? 1 : 0])),
              none: 0,
              total: 1,
            }
          : null,
    ...(org
      ? {
          voters: people
            .filter((p) => profiles[p.id]!.ballot)
            .map((p) => ({
              member_id: p.id,
              none_of_them: profiles[p.id]!.ballot!.noneOfThem,
              option_ids: profiles[p.id]!.ballot!.optionIds,
            })),
          recentActivity: [
            { id: '1', action: 'TRIP_CREATED', actorName: 'An', createdAt: new Date().toISOString() },
          ],
        }
      : {}),
    allowedActions: allowed,
    itinerary: stops,
    notifications: [
      { id: '103', action: 'EXPENSE_CREATED', createdAt: '2026-12-25T08:30:00Z' },
      { id: '102', action: 'POLL_OPENED', createdAt: '2026-12-25T07:10:00Z' },
      { id: '101', action: 'MEMBER_JOINED', createdAt: '2026-12-25T06:00:00Z' },
    ],
  };
}

let budgetLimit: number | null = null;
let receiptImage = '';
const payouts: Record<string, unknown> = { bob: { bank: 'Test Bank', account: '000123456', holder: 'BINH' } };
function balances() {
  const net: Record<string, number> = { org: 0, bob: 0 };
  const mine = { netVnd: 0, paidVnd: 0, shareVnd: 0, sentVnd: 0, receivedVnd: 0 };
  for (const e of expenses) {
    net[e.payerId]! += e.amountVnd;
    if (e.payerId === state.viewer) mine.paidVnd += e.amountVnd;
    for (const s of e.shares) {
      net[s.memberId]! -= s.shareVnd;
      if (s.memberId === state.viewer) mine.shareVnd += s.shareVnd;
    }
  }
  for (const s of settlements.filter((s) => s.status === 'CONFIRMED')) {
    net[s.fromId]! += s.amountVnd;
    net[s.toId]! -= s.amountVnd;
    if (s.fromId === state.viewer) mine.sentVnd += s.amountVnd;
    if (s.toId === state.viewer) mine.receivedVnd += s.amountVnd;
  }
  mine.netVnd = net[state.viewer]!;
  const debtor = people.find((p) => net[p.id]! < 0)?.id,
    creditor = people.find((p) => net[p.id]! > 0)?.id;
  const cap =
    debtor && creditor
      ? Math.max(
          0,
          -net[debtor]! -
            settlements.filter((s) => s.status === 'PENDING').reduce((sum, s) => sum + s.amountVnd, 0),
        )
      : 0;
  return {
    mine,
    myPayout: payouts[state.viewer] ?? null,
    canSetPayout: true,
    balances: people.map((p) => ({
      memberId: p.id,
      displayName: p.displayName,
      active: true,
      netVnd: net[p.id],
    })),
    suggestions:
      debtor && creditor
        ? [{ fromId: debtor, toId: creditor, amountVnd: -net[debtor]!, active: true, maxRecordableVnd: cap }]
        : [],
    destinations:
      state.viewer === debtor && cap > 0 ? [{ toId: creditor, maxVnd: cap, payout: payouts[creditor!] }] : [],
    settlements: settlements.map((s) => ({
      ...s,
      canRespond: s.status === 'PENDING' && s.toId === state.viewer,
      canCancel: s.status === 'PENDING' && s.fromId === state.viewer,
    })),
  };
}

export function fixture(method: string, path: string, body: any): { status?: number; body: unknown } {
  if (path === '/api/auth/capabilities')
    return {
      body: {
        emailVerification: state.emailFeatures,
        emailLogin: state.emailFeatures,
        passwordRecovery: state.emailFeatures,
      },
    };
  if (path === '/api/auth/password-reset-token') {
    assert.equal(body.token, 'neon-fixture-reset');
    assert.ok(body.password.length >= 8);
    fixturePassword = body.password;
    state.authenticated = false;
    return { body: { redirectTo: '/login?next=' + encodeURIComponent(safeNextPath(body.next, '/trips')) } };
  }
  if (path === '/api/auth/register') {
    if (body.email === 'taken@example.test')
      return {
        status: 400,
        body: {
          error: {
            code: 'ERR_VALIDATION',
            message: 'Email này đã được đăng ký.',
            details: { reason: 'ACCOUNT_EXISTS' },
          },
        },
      };
    assert.ok(body.password.length >= 8);
    fixturePassword = body.password;
    if (!state.emailFeatures) {
      state.authenticated = true;
      return { body: { redirectTo: safeNextPath(body.next, '/trips') } };
    }
    return { body: { sent: true } };
  }
  if (path === '/api/auth/login') {
    if (body.password !== fixturePassword)
      return {
        status: 401,
        body: { error: { code: 'ERR_UNAUTHENTICATED', message: 'Email hoặc mật khẩu không đúng.' } },
      };
    state.authenticated = true;
    return { body: { redirectTo: safeNextPath(body.next, '/trips') } };
  }
  if (path === '/api/auth/password-recovery') {
    recoveryUsed = false;
    return { body: { sent: true, ...(state.codeRecovery ? { method: 'code' } : {}) } };
  }
  if (path === '/api/auth/password-reset-code') {
    if (recoveryUsed || body.code !== '012345')
      return {
        status: 400,
        body: { error: { code: 'ERR_RECOVERY_INVALID', message: 'Mã không đúng, đã hết hạn hoặc đã dùng.' } },
      };
    assert.ok(body.password.length >= 8);
    assert.equal(body.email, 'an@example.com');
    recoveryUsed = true;
    fixturePassword = body.password;
    state.authenticated = false;
    return { body: { done: true } };
  }
  if (path === '/api/auth/recovery-verify') {
    if (body.tokenHash !== 'fixture-recovery' || recoveryUsed)
      return { status: 400, body: { error: { code: 'ERR_AUTH_LINK', message: 'Liên kết không hợp lệ.' } } };
    recoveryUsed = true;
    state.authenticated = true;
    return { body: { verified: true } };
  }
  if (path === '/api/auth/password-update') {
    if (!state.authenticated)
      return { status: 401, body: { error: { code: 'ERR_UNAUTHENTICATED', message: 'Chưa xác thực.' } } };
    fixturePassword = body.password;
    return { body: { redirectTo: safeNextPath(body.next, '/trips') } };
  }
  if (path === '/api/auth/email-link') return { body: { sent: true } };
  if (path === '/api/auth/email-verify') {
    if ('tokenHash' in body) assert.equal(body.tokenHash, 'fixture-email-confirmation');
    else assert.equal(body.code, '012345');
    state.authenticated = true;
    return { body: { redirectTo: safeNextPath(body.next, '/trips') } };
  }
  if (path === '/api/auth/logout') {
    state.authenticated = false;
    return { body: { done: true } };
  }
  if (path === '/api/trips') {
    if (!state.authenticated)
      return { status: 401, body: { error: { code: 'ERR_UNAUTHENTICATED', message: 'Cần đăng nhập.' } } };
    if (method === 'POST') {
      Object.assign(trip, body);
      state.created = true;
      return { status: 201, body: { tripId } };
    }
    return { body: { trips: state.created ? [trip, ...state.extraTrips] : [] } };
  }
  if (path === '/api/invites/test-link')
    return { body: { name: trip.name, windowStart: start, windowEnd: end, accepting: true } };
  if (path === '/api/invites/closed-link')
    return { body: { name: trip.name, windowStart: start, windowEnd: end, accepting: false } };
  if (path === '/api/invites/invalid-link')
    return { status: 404, body: { error: { code: 'ERR_LINK_INVALID', message: 'Link mời không hợp lệ.' } } };
  if (path === '/api/invites/name-conflict')
    return { body: { name: trip.name, windowStart: start, windowEnd: end, accepting: true } };
  if (path === '/api/invites/name-conflict/join')
    return { status: 409, body: { error: { code: 'ERR_NAME_TAKEN', message: 'Tên này đã có trong nhóm.' } } };
  if (path === '/api/invites/test-link/join') {
    state.viewer = 'bob';
    return { body: { tripId } };
  }
  if (path === '/api/recovery/redeem')
    return body.token === 'b'.repeat(43)
      ? { status: 400, body: { error: { code: 'ERR_RECOVERY_INVALID', message: 'Link không hợp lệ.' } } }
      : { body: { tripId } };
  if (path === base) {
    if (method === 'PATCH') Object.assign(trip, body, { version: trip.version + 1 });
    return { body: state.badTripOverview ? { trip: null } : overview() };
  }
  if (path === base + '/itinerary') {
    assert.equal(state.viewer, 'org');
    stops = body.action === 'remove' ? [] : [{ ...body, id: 'stop', version: 1 }];
    return { body: { done: true } };
  }
  if (path === base + '/invite') {
    if (method === 'PATCH') invite.enabled = body.enabled;
    return { body: invite };
  }
  if (path === base + '/invite/rotate') {
    invite.token = 'new-link';
    invite.inviteVersion++;
    return { body: invite };
  }
  if (path.endsWith('/recovery-links'))
    return { body: { token: 'a'.repeat(43), expiresAt: new Date(Date.now() + 3600000).toISOString() } };
  if (path === base + '/close' || path === base + '/cancel') {
    if (!body.confirm)
      return {
        status: 409,
        body: {
          error: {
            code: 'ERR_CONFIRM_REQUIRED',
            message: 'Cần xác nhận thêm.',
            details: { reasons: ['UNSETTLED'] },
          },
        },
      };
    trip.status = path.endsWith('/close') ? 'CLOSED' : 'CANCELLED';
    trip.version++;
    return { body: {} };
  }
  if (path === '/api/account' && method === 'GET')
    return {
      body: {
        name: state.accountProfile.name,
        email: 'anh@example.com',
        image: state.accountProfile.image,
        verified: true,
        mail: false,
        sessions: ['Chrome · Windows', 'Safari · iOS'].map((device, i) => ({
          device,
          id: String(i),
          current: i === 0,
          created: '2026-01-01T12:00:00Z',
        })),
      },
    };
  if (path === '/api/account' && method === 'PUT') {
    Object.assign(state.accountProfile, body);
    return { body: { done: true } };
  }
  if (path === '/api/account/password') return { body: { done: true } };
  if (path === base + '/me/anonymize' || path === '/api/account') {
    state.authenticated = false;
    return { body: { done: true } };
  }
  if (path === base + '/me/availability') {
    Object.assign(profiles[state.viewer]!, { availableDays: body.days, budgetVnd: body.budgetVnd });
    return { body: {} };
  }
  if (path === base + '/poll') {
    if (++state.pollAttempts === 1)
      return {
        status: 500,
        body: { error: { code: 'ERR_INTERNAL', message: 'Lỗi thử nghiệm. Gửi lại biểu mẫu.' } },
      };
    options = body.options.map((o: object, i: number) => ({ ...o, id: 'option-' + i }));
    Object.assign(trip, { status: 'VOTING', voteDeadline: body.voteDeadline, version: trip.version + 1 });
    return { body: { warnings: [] } };
  }
  if (path === base + '/me/ballot') {
    profiles[state.viewer]!.ballot = body;
    return { body: {} };
  }
  if (path === base + '/finalize') {
    if (!body.confirm)
      return {
        status: 409,
        body: {
          error: {
            code: 'ERR_CONFIRM_REQUIRED',
            message: 'Cần xác nhận thêm.',
            details: { reasons: ['EARLY'] },
          },
        },
      };
    Object.assign(trip, {
      status: 'FINALIZED',
      finalOptionId: body.optionId,
      confirmDeadline: body.confirmDeadline,
      version: trip.version + 1,
    });
    profiles.bob!.participation = 'JOINED';
    return { body: {} };
  }
  if (path === base + '/me/participation') {
    profiles[state.viewer]!.participation = body.participation;
    return { body: {} };
  }
  if (path === base + '/budget') {
    budgetLimit = body.amount;
    return { body: { done: true } };
  }
  if (path === base + '/me/payout') {
    payouts[state.viewer] = body.details;
    return { body: { done: true } };
  }
  if (path.endsWith('/receipt')) {
    if (method === 'GET') return { body: { image: receiptImage } };
    receiptImage = body.image;
    expenses[0].hasReceipt = !!receiptImage;
    expenses[0].version++;
    return { body: { done: true } };
  }
  if (path === base + '/expenses' && method === 'GET')
    return {
      body: {
        today,
        canCreate: true,
        canBudget: state.viewer === 'org',
        spendingLimit: budgetLimit,
        expenses,
        members: people.map((p) => ({
          ...p,
          active: !state.inactiveIds.includes(p.id),
          participation: profiles[p.id]!.participation,
        })),
      },
    };
  const peopleForSplit = () =>
    body.participantIds.map((id: string) => ({
      id,
      joinedAt: people.findIndex((person) => person.id === id),
    }));
  const parts = () => {
    const shares = allocateShares(body.amountVnd, peopleForSplit(), body.shares);
    return {
      shares,
      splitMode: sharesMatchEqual(body.amountVnd, peopleForSplit(), shares) ? 'EQUAL' : 'CUSTOM',
    };
  };
  if (path === base + '/expenses' && method === 'POST') {
    expenses.push({ ...body, id: 'expense-' + expenses.length, version: 1, canEdit: true, ...parts() });
    return { body: {} };
  }
  if (path.startsWith(base + '/expenses/') && method === 'DELETE') {
    expenses = expenses.filter((e) => e.id !== path.split('/').at(-1));
    return { body: {} };
  }
  if (path.startsWith(base + '/expenses/') && method === 'PATCH') {
    const e = expenses.find((e) => e.id === path.split('/').at(-1))!;
    Object.assign(e, body, { version: e.version + 1, ...parts() });
    return { body: {} };
  }
  if (path === base + '/balances') return { body: balances() };
  if (path === base + '/settlements') {
    settlements.push({
      ...body,
      id: 'settlement-1',
      fromId: state.viewer,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    });
    return { body: {} };
  }
  if (path === base + '/settlements/settlement-1/confirm') {
    settlements[0]!.status = 'CONFIRMED';
    settlements[0]!.resolvedAt = new Date().toISOString();
    return { body: {} };
  }
  throw new Error('Fixture chưa định nghĩa: ' + method + ' ' + path);
}
