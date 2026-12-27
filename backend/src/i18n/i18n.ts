/**
 * Player-facing messages in the player's language (client, 2026-12-24: the
 * app in Portuguese, English and Spanish).
 *
 * The app sends `X-Lang: pt|en|es` on every request (and `lang` in the socket
 * handshake). The server keeps writing its messages as it always has; on the
 * way out they are looked up here and replaced for an English or Spanish
 * player. Portuguese — and any request without the header, such as the admin
 * panel — goes out untouched, so nothing changes for them.
 *
 * A message with no entry goes out as written (never blank).
 */

export type Lang = 'pt' | 'en' | 'es';

/** 'en' or 'es' when asked for, else Portuguese. */
export function langOf(value: unknown): Lang {
  const v = (Array.isArray(value) ? value[0] : value)?.toString().trim().toLowerCase().slice(0, 2);
  return v === 'en' || v === 'es' ? v : 'pt';
}

type Pair = { en: string; es: string };

/** Exact messages. English-source ones keep their English and gain Spanish. */
const EXACT: Record<string, Pair> = {
  // --- account and login
  'Conta bloqueada.': { en: 'Account blocked.', es: 'Cuenta bloqueada.' },
  'Telefone ou senha inválidos.': { en: 'Invalid phone or password.', es: 'Teléfono o contraseña inválidos.' },
  'Jogador não encontrado.': { en: 'Player not found.', es: 'Jugador no encontrado.' },
  'Phone not registered.': { en: 'Phone not registered.', es: 'Teléfono no registrado.' },
  'Invalid CPF.': { en: 'Invalid CPF.', es: 'CPF inválido.' },
  'Invalid code.': { en: 'Invalid code.', es: 'Código inválido.' },
  'Code expired. Request a new one.': { en: 'Code expired. Request a new one.', es: 'El código expiró. Solicita uno nuevo.' },
  'No active code. Request a new one.': { en: 'No active code. Request a new one.', es: 'No hay un código activo. Solicita uno nuevo.' },
  'Too many attempts. Request a new code.': { en: 'Too many attempts. Request a new code.', es: 'Demasiados intentos. Solicita un nuevo código.' },
  'Too many code requests. Please wait a minute and try again.': {
    en: 'Too many code requests. Please wait a minute and try again.',
    es: 'Demasiadas solicitudes de código. Espera un minuto e inténtalo de nuevo.',
  },
  'Invalid or expired token.': { en: 'Session expired. Please log in again.', es: 'Sesión expirada. Inicia sesión de nuevo.' },
  'Missing bearer token.': { en: 'Please log in.', es: 'Inicia sesión.' },
  'User no longer exists.': { en: 'User no longer exists.', es: 'El usuario ya no existe.' },
  'You must be at least 18 years old.': { en: 'You must be at least 18 years old.', es: 'Debes tener al menos 18 años.' },
  'phone must be a valid phone number': { en: 'phone must be a valid phone number', es: 'el teléfono debe ser un número válido' },
  'code must be 6 digits': { en: 'code must be 6 digits', es: 'el código debe tener 6 dígitos' },
  'code must be the 6-digit code you received': {
    en: 'code must be the 6-digit code you received',
    es: 'el código debe ser el de 6 dígitos que recibiste',
  },
  'Código de indicação inválido.': { en: 'Invalid referral code.', es: 'Código de referido inválido.' },
  'O jogador não pode indicar a si mesmo.': { en: 'A player cannot refer themselves.', es: 'Un jugador no puede referirse a sí mismo.' },
  'Código: de 3 a 20 letras ou números, sem acentos.': {
    en: 'Code: 3 to 20 letters or numbers, no accents.',
    es: 'Código: de 3 a 20 letras o números, sin acentos.',
  },
  'Não achei um código livre — digite um.': { en: "Couldn't find a free code — type one.", es: 'No encontré un código libre — escribe uno.' },
  'Não foi possível criar seu código agora. Tente de novo.': {
    en: "Couldn't create your code right now. Try again.",
    es: 'No se pudo crear tu código ahora. Inténtalo de nuevo.',
  },

  // --- money
  'Saldo insuficiente para a inscrição.': { en: 'Insufficient balance for the registration.', es: 'Saldo insuficiente para la inscripción.' },
  'Insufficient balance for this withdrawal.': { en: 'Insufficient balance for this withdrawal.', es: 'Saldo insuficiente para este retiro.' },
  'O valor do depósito deve ser positivo.': { en: 'The deposit amount must be positive.', es: 'El monto del depósito debe ser positivo.' },
  'Deposit amount must be a positive number of cents.': { en: 'Deposit amount must be positive.', es: 'El monto del depósito debe ser positivo.' },
  'Withdrawal amount must be a positive number of cents.': { en: 'Withdrawal amount must be positive.', es: 'El monto del retiro debe ser positivo.' },
  'A Pix key is required.': { en: 'A Pix key is required.', es: 'Se requiere una clave Pix.' },
  'Depósito não encontrado.': { en: 'Deposit not found.', es: 'Depósito no encontrado.' },
  'Withdrawal not found.': { en: 'Withdrawal not found.', es: 'Retiro no encontrado.' },
  'Pagamento indisponível no momento.': { en: 'Payment unavailable right now.', es: 'Pago no disponible en este momento.' },
  'Pedido de assinatura não encontrado.': { en: 'Subscription request not found.', es: 'Solicitud de suscripción no encontrada.' },
  'Plano inválido.': { en: 'Invalid plan.', es: 'Plan inválido.' },
  'Quantidade inválida.': { en: 'Invalid amount.', es: 'Cantidad inválida.' },

  // --- points
  'Saldo de pontos insuficiente.': { en: 'Not enough points.', es: 'Puntos insuficientes.' },
  'Conta de pontos indisponível.': { en: 'Points account unavailable.', es: 'Cuenta de puntos no disponible.' },
  'Você já girou a roleta hoje. Volte amanhã!': {
    en: 'You already spun the wheel today. Come back tomorrow!',
    es: '¡Ya giraste la ruleta hoy. Vuelve mañana!',
  },
  'Você já recebeu os pontos desta vitória.': { en: 'You already got the points for this win.', es: 'Ya recibiste los puntos de esta victoria.' },
  'Você ainda não tem vitórias para compartilhar.': { en: "You don't have any wins to share yet.", es: 'Aún no tienes victorias para compartir.' },

  // --- responsible gaming
  'Você está em autoexclusão. Jogos a dinheiro estão bloqueados.': {
    en: 'You are self-excluded. Real-money games are blocked.',
    es: 'Estás en autoexclusión. Los juegos con dinero están bloqueados.',
  },
  'Você já está em autoexclusão por um período maior. Não é possível encurtá-lo.': {
    en: 'You are already self-excluded for a longer period. It cannot be shortened.',
    es: 'Ya estás en autoexclusión por un período mayor. No es posible acortarlo.',
  },
  'O período deve ser um número de dias maior que zero.': {
    en: 'The period must be a number of days greater than zero.',
    es: 'El período debe ser un número de días mayor que cero.',
  },

  // --- tournaments and tables
  'Torneio não encontrado.': { en: 'Tournament not found.', es: 'Torneo no encontrado.' },
  'Torneio já começou.': { en: 'The tournament has already started.', es: 'El torneo ya comenzó.' },
  'Este torneio já terminou.': { en: 'This tournament is over.', es: 'Este torneo ya terminó.' },
  'O torneio da promoção já começou.': { en: 'The promotion tournament has already started.', es: 'El torneo de la promoción ya comenzó.' },
  'Você foi eliminado deste torneio.': { en: 'You were eliminated from this tournament.', es: 'Fuiste eliminado de este torneo.' },
  'Você saiu deste torneio. Aguarde a próxima partida.': {
    en: 'You left this tournament. Wait for the next game.',
    es: 'Saliste de este torneo. Espera la próxima partida.',
  },
  'Você não está inscrito na próxima sala.': { en: 'You are not registered in the next room.', es: 'No estás inscrito en la próxima sala.' },
  'Mesa reservada aos participantes do torneio.': {
    en: 'Table reserved for the tournament players.',
    es: 'Mesa reservada para los participantes del torneo.',
  },
  'O torneio foi interrompido por uma falha técnica. Aguarde as instruções da organização.': {
    en: 'The tournament was interrupted by a technical failure. Wait for the organizers’ instructions.',
    es: 'El torneo fue interrumpido por una falla técnica. Espera las instrucciones de la organización.',
  },
  'Esta promoção não está disponível agora.': { en: 'This promotion is not available right now.', es: 'Esta promoción no está disponible ahora.' },
  'Esta promoção foi cancelada.': { en: 'This promotion was cancelled.', es: 'Esta promoción fue cancelada.' },
  'As vagas desta promoção se esgotaram.': { en: 'This promotion is full.', es: 'Los lugares de esta promoción se agotaron.' },
  'Promoção não encontrada.': { en: 'Promotion not found.', es: 'Promoción no encontrada.' },
  'Você não está nesta mesa.': { en: 'You are not at this table.', es: 'No estás en esta mesa.' },
  'Aguarde um instante.': { en: 'Wait a moment.', es: 'Espera un momento.' },
  'Emoji inválido.': { en: 'Invalid emoji.', es: 'Emoji inválido.' },
  'Documento indisponível.': { en: 'Document unavailable.', es: 'Documento no disponible.' },
  'Página indisponível.': { en: 'Page unavailable.', es: 'Página no disponible.' },
  'Table is full.': { en: 'Table is full.', es: 'La mesa está llena.' },
  'Table not found.': { en: 'Table not found.', es: 'Mesa no encontrada.' },
  'Already seated at this table.': { en: 'Already seated at this table.', es: 'Ya estás sentado en esta mesa.' },
  'Not seated at this table.': { en: 'Not seated at this table.', es: 'No estás sentado en esta mesa.' },
  'Bet exceeds stack.': { en: 'Bet exceeds your stack.', es: 'La apuesta supera tus fichas.' },
  'Raise exceeds stack.': { en: 'Raise exceeds your stack.', es: 'La subida supera tus fichas.' },
  'Bet must be positive.': { en: 'Bet must be positive.', es: 'La apuesta debe ser positiva.' },
  'Amount must be an integer.': { en: 'Amount must be a whole number.', es: 'El monto debe ser un número entero.' },
  'Raise must exceed the current bet.': { en: 'Raise must exceed the current bet.', es: 'La subida debe superar la apuesta actual.' },
  'Cannot check facing a bet — call, raise, or fold.': {
    en: 'Cannot check facing a bet — call, raise, or fold.',
    es: 'No puedes pasar ante una apuesta — iguala, sube o retírate.',
  },
  'Nothing to call — check instead.': { en: 'Nothing to call — check instead.', es: 'No hay nada que igualar — pasa.' },
  'Nothing to raise — bet instead.': { en: 'Nothing to raise — bet instead.', es: 'No hay nada que subir — apuesta.' },
  'There is already a bet — raise instead.': { en: 'There is already a bet — raise instead.', es: 'Ya hay una apuesta — sube.' },
  'No hand in progress at this table.': { en: 'No hand in progress at this table.', es: 'No hay una mano en curso en esta mesa.' },
  'Betting round is already complete.': { en: 'Betting round is already complete.', es: 'La ronda de apuestas ya terminó.' },
  'Hand is already complete.': { en: 'Hand is already complete.', es: 'La mano ya terminó.' },
  'Missing token.': { en: 'Please log in.', es: 'Inicia sesión.' },

  'Pôquer ao vivo indisponível no momento.': { en: 'Live poker unavailable right now.', es: 'Póker en vivo no disponible en este momento.' },

  // --- points: wheel slice and history lines
  Nada: { en: 'Nothing', es: 'Nada' },
  'Vitória contra os robôs': { en: 'Win against the bots', es: 'Victoria contra los bots' },
};

const WEEKDAY: Record<string, Pair> = {
  domingo: { en: 'Sunday', es: 'domingo' },
  'segunda-feira': { en: 'Monday', es: 'lunes' },
  'terça-feira': { en: 'Tuesday', es: 'martes' },
  'quarta-feira': { en: 'Wednesday', es: 'miércoles' },
  'quinta-feira': { en: 'Thursday', es: 'jueves' },
  'sexta-feira': { en: 'Friday', es: 'viernes' },
  sábado: { en: 'Saturday', es: 'sábado' },
};

const PLAN: Record<string, Pair> = {
  Mensal: { en: 'Monthly', es: 'Mensual' },
  Trimestral: { en: 'Quarterly', es: 'Trimestral' },
  Semestral: { en: 'Semiannual', es: 'Semestral' },
  Anual: { en: 'Annual', es: 'Anual' },
};

const LIMIT_WINDOW: Record<string, Pair> = {
  diário: { en: 'daily', es: 'diario' },
  semanal: { en: 'weekly', es: 'semanal' },
  mensal: { en: 'monthly', es: 'mensual' },
};

const word = (table: Record<string, Pair>, w: string, lang: 'en' | 'es') => table[w]?.[lang] ?? w;

/** Messages with values inside; `m` holds the captured values. */
const PATTERNS: { re: RegExp; to: (m: RegExpMatchArray, l: 'en' | 'es') => string }[] = [
  {
    re: /^Conta bloqueada: (.*)$/s,
    to: (m, l) => (l === 'en' ? `Account blocked: ${m[1]}` : `Cuenta bloqueada: ${m[1]}`),
  },
  {
    re: /^Limite (\S+) de (R\$ [\d.,]+) atingido\. Disponível agora: (R\$ [\d.,]+)\.$/,
    to: (m, l) =>
      l === 'en'
        ? `${cap(word(LIMIT_WINDOW, m[1], l))} limit of ${m[2]} reached. Available now: ${m[3]}.`
        : `Límite ${word(LIMIT_WINDOW, m[1], l)} de ${m[2]} alcanzado. Disponible ahora: ${m[3]}.`,
  },
  {
    re: /^Valor inválido\. Depósito entre (R\$ [\d.,]+) e (R\$ [\d.,]+)\.$/,
    to: (m, l) =>
      l === 'en'
        ? `Invalid amount. Deposit between ${m[1]} and ${m[2]}.`
        : `Monto inválido. Depósito entre ${m[1]} y ${m[2]}.`,
  },
  {
    re: /^Você está em autoexclusão até (.+)\. Depósitos estão bloqueados\.$/,
    to: (m, l) =>
      l === 'en'
        ? `You are self-excluded until ${m[1]}. Deposits are blocked.`
        : `Estás en autoexclusión hasta ${m[1]}. Los depósitos están bloqueados.`,
  },
  {
    re: /^A conversão de pontos grátis deve ser em múltiplos de (\d+)\.$/,
    to: (m, l) =>
      l === 'en'
        ? `Free points convert in multiples of ${m[1]}.`
        : `La conversión de puntos gratis debe ser en múltiplos de ${m[1]}.`,
  },
  {
    re: /^A sala do torneio abre às (\d\d:\d\d) e o torneio começa ([^,]+), (\d\d\/\d\d) às (\d\d:\d\d)\. Volte nesse horário!$/,
    to: (m, l) =>
      l === 'en'
        ? `The tournament room opens at ${m[1]} and the tournament starts ${word(WEEKDAY, m[2], l)}, ${m[3]} at ${m[4]} (Brasília time). Come back then!`
        : `La sala del torneo abre a las ${m[1]} y el torneo empieza el ${word(WEEKDAY, m[2], l)} ${m[3]} a las ${m[4]} (hora de Brasilia). ¡Vuelve a esa hora!`,
  },
  {
    re: /^Este torneio é exclusivo para assinantes do plano (\S+)\. Assine o plano \S+ em Assinaturas; depois que a assinatura for liberada, você já pode entrar\.$/,
    to: (m, l) =>
      l === 'en'
        ? `This tournament is exclusive to ${word(PLAN, m[1], l)} plan subscribers. Subscribe to the ${word(PLAN, m[1], l)} plan in Subscriptions; once it is approved, you can join.`
        : `Este torneo es exclusivo para suscriptores del plan ${word(PLAN, m[1], l)}. Suscríbete al plan ${word(PLAN, m[1], l)} en Suscripciones; cuando se apruebe, podrás entrar.`,
  },
  {
    re: /^Sem link de pagamento para o plano (\S+)\.$/,
    to: (m, l) =>
      l === 'en' ? `No payment link for the ${m[1]} plan.` : `No hay enlace de pago para el plan ${m[1]}.`,
  },
  {
    re: /^Roleta diária: (.+)$/,
    to: (m, l) => (l === 'en' ? `Daily wheel: ${m[1] === 'Nada' ? 'Nothing' : m[1]}` : `Ruleta diaria: ${m[1]}`),
  },
  {
    re: /^Sequência de (\d+) dias$/,
    to: (m, l) => (l === 'en' ? `${m[1]}-day streak` : `Racha de ${m[1]} días`),
  },
  {
    re: /^Divulgação da vitória \(Nível (\d+)\)$/,
    to: (m, l) => (l === 'en' ? `Shared win (Level ${m[1]})` : `Victoria compartida (Nivel ${m[1]})`),
  },
  {
    re: /^Conversão: (\d+) pagos → (\d+) grátis$/,
    to: (m, l) => (l === 'en' ? `Conversion: ${m[1]} paid → ${m[2]} free` : `Conversión: ${m[1]} pagados → ${m[2]} gratis`),
  },
  {
    re: /^Conversão: (\d+) grátis → (\d+) pagos$/,
    to: (m, l) => (l === 'en' ? `Conversion: ${m[1]} free → ${m[2]} paid` : `Conversión: ${m[1]} gratis → ${m[2]} pagados`),
  },
  {
    re: /^Already registered \((.*)\)\.$/,
    to: (m, l) => (l === 'en' ? `Already registered (${m[1]}).` : `Ya registrado (${m[1]}).`),
  },
  {
    re: /^Bet must be at least (\d+)\.$/,
    to: (m, l) => (l === 'en' ? `Bet must be at least ${m[1]}.` : `La apuesta debe ser de al menos ${m[1]}.`),
  },
  {
    re: /^Raise must be at least (\d+) more \(min-raise\)\.$/,
    to: (m, l) =>
      l === 'en' ? `Raise must be at least ${m[1]} more (min-raise).` : `La subida debe ser de al menos ${m[1]} más.`,
  },
];

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The message in [lang]; as written for Portuguese or when there is no entry. */
export function translate(message: string, lang: Lang): string {
  if (lang === 'pt' || typeof message !== 'string') return message;
  const exact = EXACT[message];
  if (exact) return exact[lang];
  for (const p of PATTERNS) {
    const m = message.match(p.re);
    if (m) return p.to(m, lang);
  }
  return message;
}

/** For tests: every exact entry, so they can check none is left blank. */
export const EXACT_MESSAGES = EXACT;
