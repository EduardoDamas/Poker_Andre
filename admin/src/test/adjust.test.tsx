import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Players, parseReais } from '../components/Players';

const player = {
  id: 'u9', displayName: 'Teste Evenbeter', phone: '+5511900000009', status: 'ACTIVE', role: 'PLAYER',
  subscription: 'NONE', createdAt: '2026-12-28T12:00:00Z', balanceCents: '0', blocked: false,
  blockedUntil: null, blockReason: null, selfExcludedUntil: null, limitDailyCents: null,
  limitWeeklyCents: null, limitMonthlyCents: null, agentCode: null,
};

function stubFetch(handler: (url: string, init?: RequestInit) => { status: number; body: unknown }) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(String(init.body)) : null });
    const { status, body } = handler(url, init);
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) } as Response;
  }));
  return calls;
}

describe('typed amounts in reais', () => {
  it('reads Brazilian and plain formats, refuses the rest', () => {
    expect(parseReais('500')).toBe(50000);
    expect(parseReais('-20,50')).toBe(-2050);
    expect(parseReais('R$ 1.234,56')).toBe(123456);
    expect(parseReais('1.234')).toBe(123400);
    expect(parseReais('20.50')).toBe(2050);
    expect(parseReais('0,5')).toBe(50);
    expect(parseReais('abc')).toBeNull();
    expect(parseReais('1,234')).toBeNull();
    expect(parseReais('')).toBeNull();
  });
});

describe('Players tab — balance adjustment', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('credits after amount, reason and confirmation', async () => {
    let current = player;
    const calls = stubFetch((_url, init) => {
      if (init?.method === 'POST') {
        current = { ...player, balanceCents: '50000' };
        return { status: 201, body: { ok: true, balanceCents: '50000' } };
      }
      return { status: 200, body: [current] };
    });
    const answers = ['500', 'Saldo de teste Evenbeter'];
    vi.stubGlobal('prompt', () => answers.shift() ?? null);
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    render(<Players token="tok" onForbidden={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Ajustar' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.url).toMatch(/\/admin\/users\/u9\/adjust$/);
    expect(post.body).toEqual({ amountCents: 50000, reason: 'Saldo de teste Evenbeter' });
    expect(String((confirmSpy.mock.calls[0] as unknown[])[0])).toContain('Creditar');
    expect(await screen.findByText(/500,00/)).toBeInTheDocument();
  });

  it('sends nothing when cancelled or the amount is invalid', async () => {
    const calls = stubFetch(() => ({ status: 200, body: [player] }));
    vi.stubGlobal('alert', vi.fn());
    const answers: (string | null)[] = ['abc', '100', 'Teste'];
    vi.stubGlobal('prompt', () => answers.shift() ?? null);
    vi.stubGlobal('confirm', () => false);
    render(<Players token="tok" onForbidden={() => {}} />);
    const button = await screen.findByRole('button', { name: 'Ajustar' });
    await userEvent.click(button); // invalid amount
    await userEvent.click(button); // confirmation refused
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});
