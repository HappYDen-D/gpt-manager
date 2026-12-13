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
        return `Перекинуть Codex на «${h.label}»${h.remaining != null ? ` (${h.remaining}% в 5ч)` : ''}? Жми — рубильник уже на взводе.`;
      }
      return 'Авто-свитч возьмёт самый свежий слот. Жми, перещёлкну за секунду.';
    }
    if (h.kind === 'delete_btn') {
      return `Точно сносим «${h.label}» с пульта? Обратно доставать придётся через логин.`;
    }
    if (h.kind === 'privacy_toggle') {
      return ctx.privacyMode
        ? 'Вернуть почты на экран?'
        : 'Скрыть адреса — удобно, если делаешь скрин или шаришь экран.';
    }
    if (h.kind === 'add_btn') {
      return 'Ещё один слот в обойму? Правильно, запас лишним не бывает.';
    }
    if (h.kind === 'refresh_btn') {
      return 'Прогнать свежий скан по всем слотам? Текущий Codex не прервётся.';
    }
    if (h.kind === 'card') {
      const a = h.account;
      const p = a.quota?.primary?.remainingPercent;
      const s = a.quota?.secondary?.remainingPercent;
      const reset = formatResetCountdown(a.quota?.primary?.resetsAt);
      if (a.status === 'relogin') {
        return `У «${a.label}» истекла сессия. Обнови вход, и слот снова в строю.`;
      }
      if (a.quota && (!a.quota.ordinaryUsageAllowed || (p != null && p <= 0) || (s != null && s <= 0))) {
        return `«${a.label}» выжжен в ноль. Остынет через ${reset} — пока бери другой.`;
      }
      if (h.isActive) {
        return `«${a.label}» сейчас на линии${p != null ? ` — ${p}% в 5ч окне` : ''}. Держит нагрузку ровно.`;
      }
      if (p != null && p >= 80) {
        return `«${a.label}» почти полный (${p}%). Хороший вариант на замену, нечего его мариновать.`;
      }
      if (p != null && p <= 30) {
        return `«${a.label}» уже на донышке (${p}%, сброс через ${reset}). Хватит на пару тяжёлых промптов.`;
      }
      return `«${a.label}» в рабочем тонусе${p != null ? ` (${p}% в 5ч)` : ''}. Переключится в один клик.`;
    }
  }

  // Playful, confident, non-cringe poke streak
  if (ctx.pokeStreak >= 2) {
    const flirtLines = [
      `Уже ${ctx.pokeStreak} клика подряд. Лимиты сами себя не переключат, но ладно — продолжай.`,
      'Не отвлекай оператора, а то переключу тебе слот в самый разгар рефакторинга.',
      'Скучно стало или просто проверяешь, на месте ли я? На месте.',
      'Осторожнее с курсором. Мне, конечно, льстит, но за пультом слежу всё равно я.',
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
      'Пульт пустой. Подключай первый аккаунт — посмотрим, чем будем работать.',
      'Ни одного слота на линии. Закидывай ChatGPT, и погнали.',
      'Свободная смена. Добавляй аккаунты — я заберу слежку за квотами на себя.',
    ],
    scanning: [
      'Пробиваю все слоты по очереди. Сейчас увидим, где остался заряд.',
      'Снимаю телеметрию с аккаунтов. Пара секунд — и всё обновится.',
      'Проверяю, кто ещё живой, а кого пора отправить остывать.',
    ],
    hyped: [
      'Вот это другое дело. Свежий слот на линии — предыдущий пусть остывает.',
      `Запас ${activeP != null ? `${activeP}%` : 'полный'}. Можно спокойно гнать на максимум.`,
      'Щёлк — и готово. Codex уже пересажен на свежее питание.',
      `В обойме ${readyCount} живых слотов. Темп можно не сбавлять.`,
    ],
    ready_switch: [
      'Рубильник на взводе. Одно нажатие — и кабель на новом слоте.',
      'Готова перещёлкнуть в любой момент. Жми.',
    ],
    flirt: [
      'Секретный режим включён. Почты спрятаны, можешь спокойно светить экраном.',
      'Приватность активна. На виду только цифры и я — ничего лишнего.',
      'Токены лежат под Windows DPAPI, адреса скрыты. Всё чисто.',
    ],
    idle: [
      `Всё ровно${activeP != null ? `, в 5ч окне ещё ${activeP}%` : ''}. Работаем без тормозов.`,
      `Живых слотов в запасе: ${readyCount}. Ты пишешь код, я держу переключение.`,
      'Кстати, Ctrl+Alt+S сработает из любого окна — даже не придётся сворачивать IDE.',
      'Пока шкалы зелёные — можно не дёргаться. Как начнёт гореть, заметишь сразу.',
      'Как этот слот упрётся в потолок — просто дёрни авто-свитч.',
    ],
    tease: [
      `Этот слот уже греется${activeP != null ? ` (${activeP}%)` : ''}. Присматривай замену.`,
      `Идёшь по краю — до сброса ${activeReset}. Я бы уже готовила свитч.`,
      'Любишь выжимать до нуля? Палец на «Свитч на лучший», когда надоест.',
      'Квота на исходе. Переключайся на свежий, не мучай этот слот.',
    ],
    burned: [
      `Всё, этот выжжен в ноль. Сброс через ${activeReset} — переключай на запасной.`,
      'Слот сдулся. Жми авто-свитч, свежие аккаунты простаивают.',
      'Ноль процентов — самое время перекинуть кабель. Врубай следующий.',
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
