import { Lang, langOf } from './i18n/i18n';

/**
 * The download page (docs/marketing/install.html, written in Portuguese) in
 * English and Spanish: each phrase below is swapped in the HTML. The spec
 * checks every Portuguese phrase is still in the page, so editing the HTML
 * can't silently leave half a page untranslated.
 */
export const INSTALL_PAGE_PHRASES: [pt: string, en: string, es: string][] = [
  ['<html lang="pt-BR">', '<html lang="en">', '<html lang="es">'],
  ['CAPA CONTEST — Baixar e Instalar', 'CAPA CONTEST — Download and Install', 'CAPA CONTEST — Descargar e Instalar'],
  [
    'CAPA CONTEST — torneios de habilidade de Poker. Baixe o aplicativo oficial para Android.',
    'CAPA CONTEST — Poker skill tournaments. Download the official Android app.',
    'CAPA CONTEST — torneos de habilidad de Póker. Descarga la aplicación oficial para Android.',
  ],
  ['Torneios Digitais de Cartas e Tabuleiro', 'Digital Card and Board Game Tournaments', 'Torneos Digitales de Cartas y Tablero'],
  ['Baixe o CAPA CONTEST para Android', 'Download CAPA CONTEST for Android', 'Descarga CAPA CONTEST para Android'],
  [
    'Torneios de <strong>habilidade</strong> de Poker. Estratégia, competição e prêmios — direto no seu celular.',
    'Poker <strong>skill</strong> tournaments. Strategy, competition and prizes — right on your phone.',
    'Torneos de <strong>habilidad</strong> de Póker. Estrategia, competencia y premios — directo en tu celular.',
  ],
  ['⬇ Baixar aplicativo <small>Android · arquivo .apk</small>', '⬇ Download app <small>Android · .apk file</small>', '⬇ Descargar app <small>Android · archivo .apk</small>'],
  [
    '▶ Jogar no navegador <small>iPhone, Android ou computador · sem instalar</small>',
    '▶ Play in the browser <small>iPhone, Android or computer · no install</small>',
    '▶ Jugar en el navegador <small>iPhone, Android o computadora · sin instalar</small>',
  ],
  ['Instalação gratuita · Assinado por', 'Free install · Signed by', 'Instalación gratuita · Firmado por'],
  ['+18 · Jogue com responsabilidade', '18+ · Play responsibly', '+18 · Juega con responsabilidad'],
  ['Como instalar (leva 1 minuto)', 'How to install (takes 1 minute)', 'Cómo instalar (toma 1 minuto)'],
  ['<h3>Baixe o aplicativo</h3>', '<h3>Download the app</h3>', '<h3>Descarga la aplicación</h3>'],
  [
    'Toque no botão acima. O arquivo <b>CAPA-CONTEST.apk</b> vai para a pasta Downloads.',
    'Tap the button above. The <b>CAPA-CONTEST.apk</b> file goes to your Downloads folder.',
    'Toca el botón de arriba. El archivo <b>CAPA-CONTEST.apk</b> va a la carpeta Descargas.',
  ],
  ['Abra o arquivo baixado', 'Open the downloaded file', 'Abre el archivo descargado'],
  [
    'Toque na notificação de download ou vá em Arquivos → Downloads → CAPA-CONTEST.apk.',
    'Tap the download notification or go to Files → Downloads → CAPA-CONTEST.apk.',
    'Toca la notificación de descarga o ve a Archivos → Descargas → CAPA-CONTEST.apk.',
  ],
  ['Permita a instalação (só na 1ª vez)', 'Allow the install (first time only)', 'Permite la instalación (solo la 1ª vez)'],
  [
    'Se o Android pedir, ative “Permitir desta fonte / instalar apps desconhecidos” e volte.',
    'If Android asks, turn on “Allow from this source / install unknown apps” and go back.',
    'Si Android lo pide, activa “Permitir de esta fuente / instalar apps desconocidas” y vuelve.',
  ],
  ['Instale e abra', 'Install and open', 'Instala y abre'],
  ['Toque em Instalar, aguarde e abra o app.', 'Tap Install, wait, and open the app.', 'Toca Instalar, espera y abre la app.'],
  ['Crie sua conta e jogue', 'Create your account and play', 'Crea tu cuenta y juega'],
  [
    'Escolha “Criar conta”, preencha seus dados e entre nos torneios.',
    'Choose “Create account”, fill in your details and join the tournaments.',
    'Elige “Crear cuenta”, completa tus datos y entra a los torneos.',
  ],
  ['<h2>Como funciona</h2>', '<h2>How it works</h2>', '<h2>Cómo funciona</h2>'],
  ['Escolha a sala', 'Choose the room', 'Elige la sala'],
  [
    'Salas do Nível 1 ao 7. A entrada varia por nível e é menor para assinantes.',
    'Rooms from Level 1 to 7. The entry fee varies by level and is lower for subscribers.',
    'Salas del Nivel 1 al 7. La entrada varía por nivel y es menor para suscriptores.',
  ],
  ['Jogue o torneio', 'Play the tournament', 'Juega el torneo'],
  [
    'Texas Hold’em, jogo de habilidade e estratégia — não é sorte.',
    'Texas Hold’em, a game of skill and strategy — not luck.',
    'Texas Hold’em, juego de habilidad y estrategia — no es suerte.',
  ],
  ['Receba o prêmio', 'Get the prize', 'Recibe el premio'],
  [
    'Prêmio proporcional à ocupação da sala, limitado ao valor arrecadado.',
    'Prize proportional to how full the room is, capped at the amount collected.',
    'Premio proporcional a la ocupación de la sala, limitado al monto recaudado.',
  ],
  ['Deposite com cartão, saque por Pix', 'Deposit by card, withdraw by Pix', 'Deposita con tarjeta, retira por Pix'],
  [
    'Adicione saldo pela Carteira pagando com cartão. O saque é feito para a sua chave Pix.',
    'Add balance in the Wallet paying by card. Withdrawals go to your Pix key.',
    'Agrega saldo en la Billetera pagando con tarjeta. El retiro se hace a tu clave Pix.',
  ],
  ['Dúvidas frequentes', 'FAQ', 'Preguntas frecuentes'],
  ['É seguro instalar por link?', 'Is it safe to install from a link?', '¿Es seguro instalar desde un enlace?'],
  [
    'Sim. O app é assinado digitalmente e distribuído por link oficial. Baixe sempre pela página oficial.',
    'Yes. The app is digitally signed and distributed through an official link. Always download from the official page.',
    'Sí. La app está firmada digitalmente y se distribuye por enlace oficial. Descárgala siempre desde la página oficial.',
  ],
  ['Preciso pagar para instalar?', 'Do I have to pay to install?', '¿Tengo que pagar para instalar?'],
  [
    'Não. Instalação e cadastro são gratuitos. Você só usa saldo se entrar em um torneio pago.',
    'No. Installing and signing up are free. You only use balance if you join a paid tournament.',
    'No. La instalación y el registro son gratuitos. Solo usas saldo si entras a un torneo pago.',
  ],
  ['Funciona em iPhone?', 'Does it work on iPhone?', '¿Funciona en iPhone?'],
  [
    'Sim, pelo navegador: toque em <b>Jogar no navegador</b> (no Safari, use "Adicionar à Tela de Início" para abrir como um app). O aplicativo para instalar é só para Android.',
    'Yes, in the browser: tap <b>Play in the browser</b> (in Safari, use "Add to Home Screen" to open it like an app). The installable app is Android only.',
    'Sí, en el navegador: toca <b>Jugar en el navegador</b> (en Safari, usa "Agregar a inicio" para abrirla como una app). La app para instalar es solo para Android.',
  ],
  ['Apareceu um aviso do Play Protect?', 'Did a Play Protect warning show up?', '¿Apareció un aviso de Play Protect?'],
  [
    'É o aviso padrão do Android para apps fora da loja. Toque em “Instalar mesmo assim”.',
    'It’s Android’s standard warning for apps outside the store. Tap “Install anyway”.',
    'Es el aviso estándar de Android para apps fuera de la tienda. Toca “Instalar de todos modos”.',
  ],
  ['>Regulamento</a>', '>Rules</a>', '>Reglamento</a>'],
  ['>Termos de Uso</a>', '>Terms of Use</a>', '>Términos de Uso</a>'],
  ['>Privacidade</a>', '>Privacy</a>', '>Privacidad</a>'],
  ['Suporte:', 'Support:', 'Soporte:'],
  [
    'CAPA CONTEST · Exclusivo para maiores de 18 anos · Jogue com responsabilidade.',
    'CAPA CONTEST · Adults 18+ only · Play responsibly.',
    'CAPA CONTEST · Exclusivo para mayores de 18 años · Juega con responsabilidad.',
  ],
];

/** The page's language: `?lang=` when given, else the browser's first preference. */
export function pageLang(query: unknown, acceptLanguage: string | undefined): Lang {
  if (query) return langOf(query);
  return langOf(acceptLanguage?.split(',')[0]);
}

export function translatePage(html: string, lang: Lang): string {
  if (lang === 'pt') return html;
  const col = lang === 'en' ? 1 : 2;
  let out = html;
  for (const row of INSTALL_PAGE_PHRASES) out = out.split(row[0]).join(row[col]);
  return out;
}

/** 🇧🇷 PT · 🇺🇸 EN · 🇪🇸 ES links under the header; the current one bold. */
export function langSwitcher(lang: Lang): string {
  const link = (l: Lang, label: string) =>
    l === lang
      ? `<b style="color:var(--text)">${label}</b>`
      : `<a href="?lang=${l}" style="color:var(--text2);text-decoration:none">${label}</a>`;
  return `<div class="tag" style="margin-top:10px">${link('pt', '🇧🇷 PT')} · ${link('en', '🇺🇸 EN')} · ${link('es', '🇪🇸 ES')}</div>`;
}
