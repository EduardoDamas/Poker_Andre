import { useCallback, useEffect, useState } from 'react';
import { api, Player, ApiError, SubscriptionTier } from '../api';
import { formatBRL } from '../money';

const SUB_LABELS: Record<string, string> = {
  NONE: 'Sem assinatura',
  MONTHLY: 'Mensal',
  QUARTERLY: 'Trimestral',
  SEMIANNUAL: 'Semestral',
  ANNUAL: 'Anual',
};
const SUB_TIERS: SubscriptionTier[] = ['NONE', 'MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL'];

/**
 * A typed amount in reais → cents, or null. Brazilian style first:
 * "500", "-20,50", "1.234,56", "1.234" (thousands); "20.50" is read as a decimal.
 */
export function parseReais(typed: string): number | null {
  const t = typed.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  let normal: string;
  if (/^-?\d+(,\d{1,2})?$/.test(t)) normal = t.replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) normal = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+\.\d{1,2}$/.test(t)) normal = t;
  else return null;
  return Math.round(Number(normal) * 100);
}

// The list (and the counters) refresh on their own so the total stays current.
const REFRESH_MS = 60_000;
const DAY_MS = 24 * 3600 * 1000;

export function Players({ token, onForbidden }: { token: string; onForbidden: () => void }) {
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .players(token)
      .then(setPlayers)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 403) onForbidden();
        else setError('Falha ao carregar jogadores.');
      });
  }, [token, onForbidden]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function run(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    try {
      await fn();
      load();
    } catch {
      setError('Ação falhou.');
    } finally {
      setBusy(null);
    }
  }

  function reject(p: Player) {
    if (!confirm(`Rejeitar a aplicação de ${p.phone}? O número ficará livre para novo cadastro.`)) return;
    run(p.id, () => api.rejectUser(token, p.id));
  }

  function block(p: Player, temporary: boolean) {
    const reason = prompt(`Motivo do bloqueio${temporary ? ' temporário' : ' permanente'}:`, '');
    if (reason === null) return;
    let untilMs: number | undefined;
    if (temporary) {
      const hours = Number(prompt('Bloquear por quantas horas?', '24'));
      if (!hours || hours <= 0) return;
      untilMs = Date.now() + hours * 3600 * 1000;
    }
    run(p.id, () => api.blockUser(token, p.id, reason || '—', untilMs));
  }

  function unblock(p: Player) {
    run(p.id, () => api.unblockUser(token, p.id));
  }

  function changeSubscription(p: Player, sub: SubscriptionTier) {
    if (sub === p.subscription) return;
    let untilMs: number | undefined;
    if (sub !== 'NONE') {
      const days = Number(prompt(`Assinatura ${SUB_LABELS[sub]} válida por quantos dias?`, '30'));
      if (!days || days <= 0) return;
      untilMs = Date.now() + days * 24 * 3600 * 1000;
    }
    run(p.id, () => api.grantSubscription(token, p.id, sub, untilMs));
  }

  // Credit (+) or debit (-) a balance, with a reason — e.g. a partner's test
  // player, or a correction. Audited on the server; never below zero.
  async function adjust(p: Player) {
    const typed = prompt(
      `Ajuste de saldo de ${p.displayName} em R$ (positivo credita, negativo debita — ex.: 500 ou -20,50):`,
      '',
    );
    if (typed === null || !typed.trim()) return;
    const amountCents = parseReais(typed);
    if (amountCents == null || amountCents === 0) {
      alert('Valor inválido. Use, por exemplo, 500 ou -20,50.');
      return;
    }
    const reason = prompt('Motivo do ajuste (fica registrado):', '');
    if (reason === null || reason.trim().length < 3) return;
    const verb = amountCents > 0 ? 'Creditar' : 'Debitar';
    if (!confirm(`${verb} ${formatBRL(Math.abs(amountCents))} ${amountCents > 0 ? 'para' : 'de'} ${p.displayName}?`)) return;
    setBusy(p.id);
    try {
      await api.adjustBalance(token, p.id, amountCents, reason.trim());
      load();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Ação falhou.');
    } finally {
      setBusy(null);
    }
  }

  // Link a player who signed up without a code (or fix/remove it): an
  // agent's code, or the code of the player who invited them.
  async function changeAgent(p: Player) {
    const code = prompt(
      `Código de indicação de ${p.displayName} — de um agente ou de outro jogador (deixe vazio para desvincular):`,
      p.agentCode ?? p.referrerCode ?? '',
    );
    if (code === null) return;
    setBusy(p.id);
    try {
      await api.linkAgent(token, p.id, code.trim() || null);
      load();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Ação falhou.');
    } finally {
      setBusy(null);
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!players) return <p className="muted">Carregando…</p>;

  return (
    <>
    <PlayerCounts players={players} />
    <table>
      <thead>
        <tr>
          <th>Jogador</th>
          <th>Telefone</th>
          <th>Status</th>
          <th>Assinatura</th>
          <th>Indicação</th>
          <th>Limites</th>
          <th>Saldo</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        {players.map((p) => (
          <tr key={p.id}>
            <td>{p.displayName}{p.role === 'ADMIN' ? ' 🛡' : ''}</td>
            <td>{p.phone}</td>
            <td><StatusBadge p={p} /></td>
            <td>
              {p.role === 'ADMIN' ? (
                <span className="muted">—</span>
              ) : (
                <select
                  value={p.subscription}
                  disabled={busy === p.id}
                  onChange={(e) => changeSubscription(p, e.target.value as SubscriptionTier)}
                >
                  {SUB_TIERS.map((t) => (
                    <option key={t} value={t}>{SUB_LABELS[t]}</option>
                  ))}
                </select>
              )}
            </td>
            <td>
              {p.role === 'ADMIN' ? (
                <span className="muted">—</span>
              ) : (
                <>
                  {p.agentCode ? (
                    <strong title="Agente">{p.agentCode}</strong>
                  ) : p.referrerCode ? (
                    <span title="Indicado por um jogador">
                      <strong>{p.referrerCode}</strong> <span className="muted">({p.referrerName})</span>
                    </span>
                  ) : (
                    <span className="muted">—</span>
                  )}{' '}
                  <button disabled={busy === p.id} onClick={() => changeAgent(p)}>
                    {p.agentCode || p.referrerCode ? 'Alterar' : 'Vincular'}
                  </button>
                </>
              )}
            </td>
            <td><LimitsCell p={p} /></td>
            <td>
              {formatBRL(p.balanceCents)}
              {p.role !== 'ADMIN' && (
                <>
                  {' '}
                  <button disabled={busy === p.id} onClick={() => adjust(p)}>Ajustar</button>
                </>
              )}
            </td>
            <td>
              {p.role === 'ADMIN' ? (
                <span className="muted">—</span>
              ) : p.status === 'PENDING' ? (
                <button className="danger" disabled={busy === p.id} onClick={() => reject(p)}>
                  Rejeitar aplicação
                </button>
              ) : p.blocked ? (
                <button disabled={busy === p.id} onClick={() => unblock(p)}>Desbloquear</button>
              ) : (
                <>
                  <button disabled={busy === p.id} onClick={() => block(p, true)}>Bloquear temp.</button>{' '}
                  <button className="danger" disabled={busy === p.id} onClick={() => block(p, false)}>
                    Bloquear perm.
                  </button>
                </>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

// What the player set on themselves — explains a refused deposit. These are the
// player's own limits; only they can change them (admin blocks are separate).
function LimitsCell({ p }: { p: Player }) {
  if (p.selfExcludedUntil) {
    const until = new Date(p.selfExcludedUntil);
    // An indefinite break is stored far in the future.
    const label = until.getFullYear() > new Date().getFullYear() + 50
      ? 'AUTOEXCLUÍDO (indefinido)'
      : `AUTOEXCLUÍDO até ${until.toLocaleDateString('pt-BR')}`;
    return <span className="badge badge-danger">{label}</span>;
  }
  const parts = [
    p.limitDailyCents && `dia ${formatBRL(p.limitDailyCents)}`,
    p.limitWeeklyCents && `sem ${formatBRL(p.limitWeeklyCents)}`,
    p.limitMonthlyCents && `mês ${formatBRL(p.limitMonthlyCents)}`,
  ].filter(Boolean);
  if (parts.length === 0) return <span className="muted">—</span>;
  return <span className="limits">{parts.join(' · ')}</span>;
}

// Registration counters for tracking growth. Admin accounts are not players.
function PlayerCounts({ players }: { players: Player[] }) {
  const real = players.filter((p) => p.role !== 'ADMIN');
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const weekAgo = Date.now() - 7 * DAY_MS;
  const joined = (p: Player) => new Date(p.createdAt).getTime();

  const counts: [string, number][] = [
    ['Jogadores cadastrados', real.length],
    ['Ativos', real.filter((p) => p.status === 'ACTIVE' && !p.blocked).length],
    ['Pendentes', real.filter((p) => p.status === 'PENDING' && !p.blocked).length],
    ['Bloqueados', real.filter((p) => p.blocked).length],
    ['Novos hoje', real.filter((p) => joined(p) >= startOfToday.getTime()).length],
    ['Últimos 7 dias', real.filter((p) => joined(p) >= weekAgo).length],
  ];

  return (
    <div className="stats">
      {counts.map(([label, value]) => (
        <div key={label} className="stat">
          <div className="stat-value">{value}</div>
          <div className="stat-label">{label}</div>
        </div>
      ))}
    </div>
  );
}

function StatusBadge({ p }: { p: Player }) {
  if (p.blocked) {
    const until = p.blockedUntil ? new Date(p.blockedUntil).toLocaleString('pt-BR') : null;
    return (
      <span title={p.blockReason ?? ''} className="badge badge-danger">
        {until ? `BLOQUEADO até ${until}` : 'BLOQUEADO (perm.)'}
        {p.blockReason ? ` · ${p.blockReason}` : ''}
      </span>
    );
  }
  if (p.status === 'PENDING') return <span className="badge badge-warn">PENDENTE</span>;
  return <span className="badge badge-ok">ATIVO</span>;
}
