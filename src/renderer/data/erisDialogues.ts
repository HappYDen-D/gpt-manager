import type { AccountProfile, ErisMood } from '../../shared/types';
import { formatResetCountdown } from '../utils/format';

export type HoveredIntent =
  | null
  | { kind: 'card'; account: AccountProfile; isActive: boolean }
  | { kind: 'switch_cta'; label?: string; remaining?: number | null }
  | { kind: 'delete_btn'; label: string }
  | { kind: 'privacy_toggle' }
  | { kind: 'add_btn' }
  | { kind: 'refresh_btn' };

export interface ErisContext {
  accounts: AccountProfile[];
  activeAccount: AccountProfile | null;
  isRefreshing: boolean;
  justSwitched: boolean;
  privacyMode: boolean;
  hoveredIntent: HoveredIntent;
  pokeStreak: number;
}

export function computeErisMood(ctx: ErisContext): ErisMood {
  if (ctx.isRefreshing) return 'scanning';

  if (ctx.hoveredIntent) {
    switch (ctx.hoveredIntent.kind) {
      case 'switch_cta':
        return 'ready_switch';
      case 'delete_btn':
        return 'tease';
      case 'privacy_toggle':
        return 'flirt';
      case 'add_btn':
        return 'welcome';
      case 'refresh_btn':
        return 'scanning';
      case 'card': {
        const a = ctx.hoveredIntent.account;
        if (a.status === 'relogin') return 'tease';
        const p = a.quota?.primary?.remainingPercent;
        const s = a.quota?.secondary?.remainingPercent;
        if (a.quota && (!a.quota.ordinaryUsageAllowed || (p != null && p <= 0) || (s != null && s <= 0))) {
          return 'burned';
        }
        if (p != null && p <= 25) return 'tease';
        if (p != null && p >= 80 && !ctx.hoveredIntent.isActive) return 'hyped';
        return 'idle';
      }
    }
  }

  if (ctx.justSwitched) return 'hyped';
  if (ctx.pokeStreak >= 2) return 'flirt';
  if (ctx.accounts.length === 0) return 'welcome';

  const active = ctx.activeAccount;
  if (!active || !active.quota) return ctx.privacyMode ? 'flirt' : 'idle';

  const p = active.quota.primary?.remainingPercent ?? 100;
  const s = active.quota.secondary?.remainingPercent ?? 100;
  const minLeft = Math.min(p, s);

  if (!active.quota.ordinaryUsageAllowed || minLeft <= 0) return 'burned';
  if (minLeft <= 25) return 'tease';
  if (ctx.privacyMode) return 'flirt';
  if (minLeft >= 85) return 'hyped';
  return 'idle';
}

export function getErisDialogue(mood: ErisMood, ctx: ErisContext, clickSeed = 0): string {
  // Context-aware live hover reactions
  if (ctx.hoveredIntent && !ctx.isRefreshing) {
    const h = ctx.hoveredIntent;
    if (h.kind === 'switch_cta') {
      if (h.label) {
        return `Ммм, хочешь переключить меня на «${h.label}»${h.remaining != null ? ` (${h.remaining}% 5ч)` : ''}? Жми, я уже держу рубильник~`;
      }
      return 'Жми — подберу самый горячий и свежий слот и перещёлкну Codex за секунду~';
    }
    if (h.kind === 'delete_btn') {
      return `Ай-яй, точно выкидываешь «${h.label}» с моего пульта? Не пожалеешь потом?~`;
    }
    if (h.kind === 'privacy_toggle') {
      return ctx.privacyMode
        ? 'Снять повязку приватности и снова показать твои секретные почты?~'
        : 'Тссс~ Врубай Privacy Mode — спрячу все почты, останется только наша красота.';
    }
    if (h.kind === 'add_btn') {
      return 'Ещё один аккаунт в нашу коллекцию? Обожаю, когда ты не сдерживаешься~';
    }
    if (h.kind === 'refresh_btn') {
      return 'Пробить свежие квоты по всем слотам? Сделаю тихо, твой Codex даже не почувствует.';
    }
    if (h.kind === 'card') {
      const a = h.account;
      const p = a.quota?.primary?.remainingPercent;
      const s = a.quota?.secondary?.remainingPercent;
      const reset = formatResetCountdown(a.quota?.primary?.resetsAt);
      if (a.status === 'relogin') {
        return `«${a.label}» потерял искру — обнови вход, и я верну его в строй.`;
      }
      if (a.quota && (!a.quota.ordinaryUsageAllowed || (p != null && p <= 0) || (s != null && s <= 0))) {
        return `«${a.label}» выжжен дотла. Дай ему остыть ещё ${reset}, а пока поиграй с другим~`;
      }
      if (h.isActive) {
        return `«${a.label}» прямо сейчас в деле${p != null ? ` (${p}% в 5ч)` : ''}. Всё под моим контролем~`;
      }
      if (p != null && p >= 80) {
        return `Ооо, «${a.label}» прямо сочный — ${p}%! Так и просится в Codex, жми скорее~`;
      }
      if (p != null && p <= 30) {
        return `«${a.label}» уже на грани (${p}%, сброс через ${reset})... Любишь риск, да?~`;
      }
      return `«${a.label}» в отличной форме${p != null ? ` — ${p}% в 5ч окне` : ''}. Одно нажатие — и он твой.`;
    }
  }

  // Seductive playful flirt streak when poking Eris
  if (ctx.pokeStreak >= 2) {
    const flirtLines = [
      `Уже ${ctx.pokeStreak} касания подряд, шеф~ Ты пришёл свитчить аккаунты или смотреть на меня?`,
      'Тссс~ Осторожнее с руками, а то я так заиграюсь, что переключу тебе слот посреди деплоя~',
      'Ммм, мне нравится твоё внимание... Но не забывай, кто тут держит рубильник.',
      'Хи-хи, ладно, можешь ещё разок. Но потом — за код, договорились?~',
    ];
    return flirtLines[Math.abs(clickSeed) % flirtLines.length];
  }

  const readyCount = ctx.accounts.filter((a) => {
    if (a.status === 'relogin') return false;
    if (!a.quota) return true;
    const p = a.quota.primary?.remainingPercent ?? 100;
    const s = a.quota.secondary?.remainingPercent ?? 100;
    return a.quota.ordinaryUsageAllowed && p > 0 && s > 0;
  }).length;

  const activeP = ctx.activeAccount?.quota?.primary?.remainingPercent;
  const activeReset = formatResetCountdown(ctx.activeAccount?.quota?.primary?.resetsAt);

  const pools: Record<ErisMood, string[]> = {
    welcome: [
      'Ну привет, красавчик~ Закидывай первый аккаунт, сейчас наведём тут жару!',
      'Пульт скучает, и я вместе с ним... Добавляй слот, не заставляй меня ждать~',
      'Свежая ночь, свежий пульт. Подключай ChatGPT — я возьму твои лимиты на себя.',
    ],
    scanning: [
      'Секунду, прощупаю каждый слот по-тихому... Сейчас узнаем, где самый сок~',
      'Снимаю телеметрию со всех реакторов. Не отводи глаз, это быстро!',
      'Проверяю, кто готов к работе, а кому пора остыть.',
    ],
    hyped: [
      'Опа, свежак пошёл! Предыдущий пусть остывает, а мы разгоняемся на полную~',
      `Слот забит под завязку${activeP != null ? ` (${activeP}%)` : ''}! Обожаю, когда ничего не тормозит.`,
      'Щёлк — и готово~ Слышал этот звук? Codex уже на новом питании.',
      `В обойме ${readyCount} живых слотов — сегодня можно вообще не сбавлять темп~`,
    ],
    ready_switch: [
      'Пальцы уже на рубильнике~ Одно слово — и я перекину кабель за долю секунды.',
      'Ооо, сейчас будет красиво! Жми, не стесняйся~',
    ],
    flirt: [
      'Тссс~ Включён секретный режим. Почты спрятаны, всё останется только между нами~',
      'Можешь смело делать скрины или шарить экран — я всё прикрою, шеф~',
      'Шёпотом: все токены под замком Windows DPAPI. Расслабься и наслаждайся.',
    ],
    idle: [
      `Всё гладко${activeP != null ? `, в 5ч окне ещё ${activeP}%` : ''}. Я рядом, так что работай в кайф~`,
      `В запасе ${readyCount} ${readyCount === 1 ? 'живой слот' : 'живых слота'}. Ты творишь магию, а рубильник — на мне.`,
      'Подсказка: нажми Ctrl+Alt+S из любого окна — я сама перекину Codex на лучший слот~',
      'Люблю, когда все шкалы горят лаймом. Если что-то начнёт дымиться — я сразу шепну.',
      'Не сбавляй обороты. Как только этот слот сгорит — я за секунду подкину свежий~',
    ],
    tease: [
      `Ммм, этот слот уже горячий${activeP != null ? ` (${activeP}%)` : ''}... Готовь замену, шеф~`,
      `Идём по самому краю! До сброса ${activeReset}, но мой палец уже на кнопке свитча.`,
      'Любишь выжимать всё до последней капли? Ещё чуть-чуть — и будем перещёлкивать~',
      'Слот на последнем дыхании. Жми «Свитч на лучший», я уже присмотрела замену.',
    ],
    burned: [
      `Всё, этот сгорел в ноль! Сброс через ${activeReset} — жми свитч, я уже держу свежак~`,
      'Реактор выдохся, приплыли~ Давай дёрнем рубильник на запасной, чего тянем?',
      'Ноль процентов — идеальный повод перещёлкнуть кабель. Врубай следующий, шеф!',
    ],
  };

  const list = pools[mood];
  return list[Math.abs(clickSeed) % list.length];
}

export const ERIS_MOOD_META: Record<ErisMood, { tag: string; color: string; eqSpeed: number }> = {
  welcome: { tag: 'STANDBY // READY', color: '#FF2A5F', eqSpeed: 1.6 },
  scanning: { tag: 'SCANNING SLOTS...', color: '#00E5FF', eqSpeed: 0.45 },
  hyped: { tag: 'OVERDRIVE // LOCKED', color: '#C8FF2E', eqSpeed: 0.7 },
  ready_switch: { tag: 'SWITCH ARMED // GO!', color: '#C8FF2E', eqSpeed: 0.55 },
  flirt: { tag: 'STEALTH // SECRET', color: '#FF4D94', eqSpeed: 1.8 },
  idle: { tag: 'ONLINE // WATCHING', color: '#C8FF2E', eqSpeed: 1.3 },
  tease: { tag: 'HEAT WARNING', color: '#FFB800', eqSpeed: 0.85 },
  burned: { tag: 'SLOT BURNED // SWITCH!', color: '#FF2A5F', eqSpeed: 0.5 },
};
