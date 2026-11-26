import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, PromoEvent, NewPromoEvent, RequiredPlan } from '../api';
import { formatBRL } from '../money';

/** The room opens this long before the start (backend PROMO_OPENS_MINUTES_BEFORE). */
const OPENS_MINUTES_BEFORE = 30;
/** An unplayed event leaves the lobby this long after its start. */
const CLOSES_HOURS_AFTER = 3;
/** 10 tables of up to 10 players → one final table of 10. */
const MAX_PLACES = 100;

export const PLAN_NAMES: Record<RequiredPlan, string> = {
  MONTHLY: 'Mensal', QUARTERLY: 'Trimestral', SEMIANNUAL: 'Semestral', ANNUAL: 'Anual',
};

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const hhmm = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Where an event stands right now, in words for the operator. */
export function promoSituation(e: PromoEvent, now = Date.now()): string {
  if (e.status === 'CANCELLED') return 'Cancelada';
  if (e.status === 'PAID' && e.robots > 0) {
    const who = e.winnerName ?? (e.winnerId?.startsWith('robot-') ? 'um robô' : e.winnerId ?? '—');
    return `Ensaio concluído — campeão: ${who} (sem prêmio)`;
  }
  if (e.status === 'PAID') {
    const who = e.winnerName ? `${e.winnerName} (${e.winnerPhone ?? '—'})` : e.winnerId ?? '—';
    const prize = e.prizePaidCents ? formatBRL(e.prizePaidCents) : '—';
    return `Paga: ${who} — ${prize}${e.winnerSubscribed ? ' (assinante)' : ''}`;
  }
  const live = e.live;
  if (e.status === 'SCHEDULED' && e.startedAt && !live?.started) {
    // Started, but the server holds no bracket: it restarted mid-tournament.
    return 'INTERROMPIDA — o servidor reiniciou durante o torneio. Use "Remarcar" para recomeçar.';
  }
  if (live?.started && live.championId) return 'Campeão definido, prêmio NÃO pago — verificar a conta do vencedor';
  if (live?.started) {
    const tables = live.tablesLeft === 1 ? '1 mesa jogando' : `${live.tablesLeft} mesas jogando`;
    return `Em andamento: rodada ${live.round} · ${live.alive} de ${live.startedWith} na disputa · ${tables}`;
  }
  const starts = new Date(e.startsAt).getTime();
  const opens = starts - OPENS_MINUTES_BEFORE * 60_000;
  if (now < opens) return `Agendada — a sala abre às ${hhmm(new Date(opens))}`;
  if (now > starts + CLOSES_HOURS_AFTER * 3_600_000) return 'Encerrada sem jogo';
  return `Sala aberta: ${live?.registered ?? 0} inscritos (mínimo ${e.minPlayers})`;
}

const rules = (e: PromoEvent) =>
  `mínimo ${e.minPlayers} · ${e.maxPlayers} vagas · ` +
  (e.waitMinutes === null ? 'sem tolerância' : `tolerância ${e.waitMinutes} min`) +
  (e.robots > 0 ? ` · ENSAIO com ${e.robots} robôs` : '') +
  (e.requiredPlan ? ` · só plano ${PLAN_NAMES[e.requiredPlan]}` : '');

interface Form {
  name: string;
  startsAt: string; // datetime-local, this computer's time zone
  prize: string; // reais
  prizeSubscriber: string;
  minPlayers: string;
  maxPlayers: string;
  waitMinutes: string;
  noTolerance: boolean;
  rehearsal: boolean;
  robots: string;
  /** '' = open to everyone. */
  requiredPlan: '' | RequiredPlan;
}

const EMPTY: Form = {
  name: 'Nível 0',
  startsAt: '',
  prize: '250',
  prizeSubscriber: '500',
  minPlayers: '80',
  maxPlayers: '100',
  waitMinutes: '30',
  noTolerance: false,
  rehearsal: false,
  robots: '20',
  requiredPlan: '',
};

/**
 * A rehearsal's usual settings: the real format (100 places → 10 tables → final
 * of 10) filled with 90 robots, starting on time with whatever phones are in.
 */
const REHEARSAL: Partial<Form> = { name: 'Ensaio', minPlayers: '2', maxPlayers: '100', waitMinutes: '0', robots: '90' };

const reaisToCents = (v: string) => Math.round(Number(v.replace(',', '.')) * 100);

/** The form, checked here so the operator reads the problem in Portuguese. */
export function validatePromo(f: Form, now = Date.now()): { event?: NewPromoEvent; error?: string } {
  const start = new Date(f.startsAt);
  const requiredPlan = f.requiredPlan || null;
  // Plan-only: every champion is a subscriber, so there is a single prize.
  const prizeCents = requiredPlan ? reaisToCents(f.prizeSubscriber) : reaisToCents(f.prize);
  const prizeSubscriberCents = reaisToCents(f.prizeSubscriber);
  const minPlayers = Number(f.minPlayers);
  const maxPlayers = Number(f.maxPlayers);
  const waitMinutes = f.noTolerance ? null : Number(f.waitMinutes);
  const robots = f.rehearsal ? Number(f.robots) : 0;
  if (!f.name.trim()) return { error: 'Dê um nome à promoção.' };
  if (!f.startsAt || Number.isNaN(start.getTime())) return { error: 'Informe a data e a hora de início.' };
  if (start.getTime() <= now) return { error: 'O início precisa ser no futuro.' };
  if (!(prizeCents > 0) || !(prizeSubscriberCents > 0)) return { error: 'Os prêmios devem ser maiores que zero.' };
  if (prizeSubscriberCents < prizeCents) return { error: 'O prêmio do assinante não pode ser menor que o do não assinante.' };
  if (!Number.isInteger(minPlayers) || minPlayers < 2) return { error: 'O mínimo de participantes deve ser 2 ou mais.' };
  if (!Number.isInteger(maxPlayers) || maxPlayers < minPlayers || maxPlayers > MAX_PLACES) {
    return { error: `As vagas devem ficar entre o mínimo e ${MAX_PLACES}.` };
  }
  if (waitMinutes !== null && (!Number.isInteger(waitMinutes) || waitMinutes < 0 || waitMinutes > 150)) {
    return { error: 'A tolerância deve ser de 0 a 150 minutos.' };
  }
  if (f.rehearsal && (!Number.isInteger(robots) || robots < 1 || robots >= maxPlayers)) {
    return { error: 'No ensaio, os robôs devem ser de 1 até as vagas menos 1.' };
  }
  return {
    event: {
      name: f.name.trim(),
      startsAt: start.toISOString(),
      prizeCents,
      prizeSubscriberCents,
      minPlayers,
      maxPlayers,
      waitMinutes,
      robots,
      requiredPlan,
    },
  };
}

/// Promotions: free entry, one prize paid by the company, played as a
/// multi-table bracket (tables play down to one winner, the winners meet at a
/// final table). Schedule one here, follow it live on the day, see who won.
export function Promotions({ token, onForbidden }: { token: string; onForbidden: () => void }) {
  const [items, setItems] = useState<PromoEvent[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .promoEvents(token)
      .then((list) => {
        setItems(list);
        setLoadError(null);
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 403) onForbidden();
        else setLoadError('Falha ao carregar as promoções.');
      });
  }, [token, onForbidden]);

  useEffect(() => {
    load();
    // Live on the day: registrations, rounds and the champion show up on their own.
    const timer = setInterval(load, 5_000);
    return () => clearInterval(timer);
  }, [load]);

  const set = (k: keyof Form) => (ev: { target: { value: string; checked?: boolean; type?: string } }) =>
    setForm((f) => ({ ...f, [k]: ev.target.type === 'checkbox' ? !!ev.target.checked : ev.target.value }));
  // Ticking "Ensaio" switches to a rehearsal's settings; unticking restores the real event's.
  const setRehearsal = (ev: { target: { checked: boolean } }) =>
    setForm((f) =>
      ev.target.checked
        ? { ...f, ...REHEARSAL, noTolerance: false, rehearsal: true }
        : { ...EMPTY, startsAt: f.startsAt },
    );

  async function create(ev: FormEvent) {
    ev.preventDefault();
    setNotice(null);
    const { event, error } = validatePromo(form);
    if (!event) {
      setFormError(error ?? 'Confira os dados.');
      return;
    }
    setFormError(null);
    const summary =
      (event.robots > 0
        ? `⚠ ENSAIO — ${event.robots} robôs completam as mesas e NENHUM prêmio é pago.\n` +
          'Não aparece na página de download; no app, só com a sala aberta.\n\n'
        : '') +
      `${event.name} — início ${when(event.startsAt)}\n` +
      (event.requiredPlan
        ? `SÓ ASSINANTES DO PLANO ${PLAN_NAMES[event.requiredPlan].toUpperCase()} ` +
          '(o plano precisa estar liberado em Assinaturas para o jogador entrar)\n' +
          `Prêmio ${formatBRL(event.prizeSubscriberCents)}\n`
        : `Prêmio ${formatBRL(event.prizeCents)} · assinante ${formatBRL(event.prizeSubscriberCents)}\n`) +
      `Mínimo ${event.minPlayers} · ${event.maxPlayers} vagas · ` +
      (event.waitMinutes === null
        ? 'sem tolerância (espera o mínimo)'
        : `tolerância ${event.waitMinutes} min (depois começa com quem estiver)`) +
      `\n\nA sala aparece no app ${OPENS_MINUTES_BEFORE} minutos antes do início.`;
    if (!confirm(`Agendar esta promoção?\n\n${summary}`)) return;
    setBusy(true);
    try {
      await api.createPromoEvent(token, event);
      setForm(EMPTY);
      setNotice(`Promoção agendada para ${when(event.startsAt)}.`);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Não foi possível agendar.');
    } finally {
      setBusy(false);
    }
  }

  async function payDifference(e: PromoEvent) {
    const difference = Number(e.prizeSubscriberCents) - Number(e.prizePaidCents ?? e.prizeCents);
    const ok = confirm(
      `${e.winnerName ?? 'O vencedor'} pediu a assinatura antes do início e o plano já foi liberado.\n\n` +
        `Pagar a diferença de ${formatBRL(difference)} (total ${formatBRL(e.prizeSubscriberCents)})?`,
    );
    if (!ok) return;
    setBusy(true);
    try {
      await api.paySubscriberDifference(token, e.id);
      load();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível pagar a diferença.');
    } finally {
      setBusy(false);
    }
  }

  async function reschedule(e: PromoEvent) {
    const answer = window.prompt(
      `Recomeçar "${e.name}" em quantos minutos?\n\n` +
        'Os jogadores voltam para a sala e o torneio começa do zero no novo horário ' +
        '(a sala abre na hora se faltar menos de 30 minutos).',
      '10',
    );
    if (answer === null) return;
    const minutes = Number(answer);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      setLoadError('Informe de 1 a 180 minutos.');
      return;
    }
    setBusy(true);
    try {
      await api.reschedulePromoEvent(token, e.id, new Date(Date.now() + minutes * 60_000).toISOString());
      load();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível remarcar.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel(e: PromoEvent) {
    const running = e.live?.started;
    const question = running
      ? `A promoção "${e.name}" está EM ANDAMENTO. Cancelar agora faz o prêmio NÃO ser pago ao campeão.\n\nCancelar mesmo assim?`
      : `Cancelar a promoção "${e.name}" de ${when(e.startsAt)}? Ela sai do app.`;
    if (!confirm(question)) return;
    setBusy(true);
    try {
      await api.cancelPromoEvent(token, e.id);
      load();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível cancelar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>Agendar promoção</h2>
      <p className="muted">
        Entrada grátis, um único prêmio pago pela empresa. Mesas de 8 (9–10 acima de 80 inscritos)
        jogam até sobrar um; os vencedores vão para a mesa final. A sala aparece no app{' '}
        {OPENS_MINUTES_BEFORE} minutos antes do início.
      </p>
      <form className="promo-form" onSubmit={create}>
        <label>
          Nome
          <input value={form.name} onChange={set('name')} aria-label="Nome" />
        </label>
        <label>
          Início (horário deste computador)
          <input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} aria-label="Início" />
        </label>
        <label>
          Quem pode jogar
          <select value={form.requiredPlan} onChange={set('requiredPlan')} aria-label="Quem pode jogar">
            <option value="">Todos os jogadores</option>
            <option value="ANNUAL">Só assinantes do plano Anual</option>
            <option value="SEMIANNUAL">Só planos Semestral ou Anual</option>
            <option value="QUARTERLY">Só planos Trimestral ou mais</option>
            <option value="MONTHLY">Só assinantes (qualquer plano)</option>
          </select>
        </label>
        {!form.requiredPlan && (
          <label>
            Prêmio (R$)
            <input inputMode="decimal" value={form.prize} onChange={set('prize')} aria-label="Prêmio" />
          </label>
        )}
        <label>
          {form.requiredPlan ? 'Prêmio (R$)' : 'Prêmio assinante (R$)'}
          <input inputMode="decimal" value={form.prizeSubscriber} onChange={set('prizeSubscriber')} aria-label="Prêmio assinante" />
        </label>
        <label>
          Mínimo para começar
          <input inputMode="numeric" value={form.minPlayers} onChange={set('minPlayers')} aria-label="Mínimo" />
        </label>
        <label>
          Vagas (até {MAX_PLACES})
          <input inputMode="numeric" value={form.maxPlayers} onChange={set('maxPlayers')} aria-label="Vagas" />
        </label>
        <label>
          Tolerância (min)
          <input
            inputMode="numeric"
            value={form.waitMinutes}
            onChange={set('waitMinutes')}
            disabled={form.noTolerance}
            aria-label="Tolerância"
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.noTolerance} onChange={set('noTolerance')} aria-label="Sem tolerância" />
          Sem tolerância: só começa com o mínimo
        </label>
        <label className="check">
          <input type="checkbox" checked={form.rehearsal} onChange={setRehearsal} aria-label="Ensaio" />
          Ensaio com robôs (não paga prêmio)
        </label>
        {form.rehearsal && (
          <label>
            Robôs
            <input inputMode="numeric" value={form.robots} onChange={set('robots')} aria-label="Robôs" />
          </label>
        )}
        <button type="submit" disabled={busy}>
          Agendar promoção
        </button>
      </form>
      {formError && <p className="error">{formError}</p>}
      {notice && <p className="ok">{notice}</p>}

      <h2>Promoções</h2>
      {loadError && <p className="error">{loadError}</p>}
      {!items ? (
        <p className="muted">Carregando…</p>
      ) : items.length === 0 ? (
        <p className="muted">Nenhuma promoção agendada.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Promoção</th>
              <th>Início</th>
              <th>Prêmio</th>
              <th>Regras</th>
              <th>Situação</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.id}>
                <td>{e.name}</td>
                <td>{when(e.startsAt)}</td>
                <td>
                  {e.requiredPlan
                    ? formatBRL(e.prizeSubscriberCents)
                    : `${formatBRL(e.prizeCents)} · assinante ${formatBRL(e.prizeSubscriberCents)}`}
                </td>
                <td>{rules(e)}</td>
                <td>
                  {promoSituation(e)}
                  {e.subscriberDifference === 'REQUESTED' && (
                    <div className="warn">
                      O vencedor pediu assinatura antes do início. Libere o plano em Assinaturas para
                      pagar a diferença de assinante.
                    </div>
                  )}
                </td>
                <td className="actions">
                  {e.status === 'PAID' && (
                    <a className="link" href={`${api.base}/classificacao/${e.id}`} target="_blank" rel="noreferrer">
                      Classificação
                    </a>
                  )}
                  {e.status === 'SCHEDULED' && e.startedAt && !e.live?.started && (
                    <button className="approve" disabled={busy} onClick={() => reschedule(e)}>
                      Remarcar
                    </button>
                  )}
                  {e.subscriberDifference === 'CONFIRMED' && (
                    <button className="approve" disabled={busy} onClick={() => payDifference(e)}>
                      Pagar diferença
                    </button>
                  )}
                  {e.status === 'SCHEDULED' && (
                    <button className="reject" disabled={busy} onClick={() => cancel(e)}>
                      Cancelar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
