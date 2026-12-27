import { Injectable } from '@nestjs/common';
import { TableService } from '../realtime/table.service';
import { PLAN_LABEL, PromoService, promoRoomId } from '../promo/promo.service';
import { PromoBrackets } from '../promo/promo-bracket';
import { promoWhen } from '../promo/promo-format';
import type { Lang } from '../i18n/i18n';

/** Room-name words in the player's language. */
const WORDS: Record<Lang, { level: string; free: string; plan: (label: string) => string }> = {
  pt: { level: 'Nível', free: 'GRÁTIS', plan: (p) => `PLANO ${p}` },
  en: { level: 'Level', free: 'FREE', plan: (p) => `${p} PLAN` },
  es: { level: 'Nivel', free: 'GRATIS', plan: (p) => `PLAN ${p}` },
};

const PLAN_WORD: Record<Lang, Record<string, string>> = {
  pt: {},
  en: { MONTHLY: 'MONTHLY', QUARTERLY: 'QUARTERLY', SEMIANNUAL: 'SEMIANNUAL', ANNUAL: 'ANNUAL' },
  es: { MONTHLY: 'MENSUAL', QUARTERLY: 'TRIMESTRAL', SEMIANNUAL: 'SEMESTRAL', ANNUAL: 'ANUAL' },
};

/**
 * Lobby catalog of joinable Poker rooms (Phase 1).
 *
 * The 7 room levels and their "não assinante" entry fees come from
 * CAPACONTEST.pdf (see docs/PRIZE_RULES.md). Entry fees are in cents.
 * Live seat counts are read from the realtime TableService.
 */

interface RoomDef {
  id: string;
  name: string;
  level: number;
  entryCents: number; // não-assinante entry (V.I.), BRL × 100
}

// Poker is 8 players per table. Entry fees: L1..L7 = 20,40,100,200,1000,2000,10000 BRL.
const POKER_ROOMS: RoomDef[] = [
  { id: 'poker-l1', name: 'Poker — Nível 1', level: 1, entryCents: 2000 },
  { id: 'poker-l2', name: 'Poker — Nível 2', level: 2, entryCents: 4000 },
  { id: 'poker-l3', name: 'Poker — Nível 3', level: 3, entryCents: 10000 },
  { id: 'poker-l4', name: 'Poker — Nível 4', level: 4, entryCents: 20000 },
  { id: 'poker-l5', name: 'Poker — Nível 5', level: 5, entryCents: 100000 },
  { id: 'poker-l6', name: 'Poker — Nível 6', level: 6, entryCents: 200000 },
  { id: 'poker-l7', name: 'Poker — Nível 7', level: 7, entryCents: 1000000 },
];

const MAX_SEATS = 8;

export interface TableInfo {
  id: string;
  name: string;
  level: number;
  entryCents: number;
  maxSeats: number;
  players: number;
}

@Injectable()
export class TablesService {
  constructor(
    private readonly realtime: TableService,
    private readonly promo: PromoService,
    private readonly brackets: PromoBrackets,
  ) {}

  /**
   * The lobby. A scheduled promotion comes first, as a free Nível 0 room named
   * with its date and time ("Nível 0 — GRÁTIS · qua 07/10 19:30"), from two
   * weeks before — the app renders whatever rooms it is sent, so every version
   * announces it. Its room only lets players in from 30 minutes before.
   */
  async list(lang: Lang = 'pt'): Promise<TableInfo[]> {
    const w = WORDS[lang];
    const promos = (await this.promo.announcedEvents())
      .filter((event) => !this.brackets.get(promoRoomId(event.id))?.finished)
      // A rehearsal is not advertised: it shows only while its room is open.
      .filter((event) => event.robots === 0 || this.promo.isOpen(event))
      .map((event) => {
        const id = promoRoomId(event.id);
        const bracket = this.brackets.get(id);
        return {
          id,
          name: event.requiredPlan
            ? `${event.name} — ${w.plan(PLAN_WORD[lang][event.requiredPlan] ?? PLAN_LABEL[event.requiredPlan].toUpperCase())} · ${promoWhen(event.startsAt, lang)}`
            : `${event.name} — ${w.free} · ${promoWhen(event.startsAt, lang)}`,
          level: 0,
          entryCents: 0,
          // Places, not seats: the bracket spreads them over up to 10 tables.
          maxSeats: event.maxPlayers,
          players: bracket ? (bracket.started ? bracket.startedWith : bracket.registered) : 0,
        };
      });
    const rooms = POKER_ROOMS.map((room) => {
      const live = this.realtime.getTable(room.id);
      return {
        id: room.id,
        name: room.name.replace('Nível', w.level),
        level: room.level,
        entryCents: room.entryCents,
        maxSeats: MAX_SEATS,
        players: live ? this.realtime.seatedCount(live) : 0,
      };
    });
    return [...promos, ...rooms];
  }
}
