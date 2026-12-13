import type { AccountProfile, ErisMood } from '../../shared/types';
import { formatResetCountdown } from '../utils/format';

export interface ErisContext {
  accounts: AccountProfile[];
  activeAccount: AccountProfile | null;
  isRefreshing: boolean;
  justSwitched: boolean;
}

export function computeErisMood(ctx: ErisContext): ErisMood {
  if (ctx.isRefreshing) return 'scanning';
  if (ctx.justSwitched) return 'hyped';
  if (ctx.accounts.length === 0) return 'welcome';

  const active = ctx.activeAccount;
  if (!active || !active.quota) return 'idle';

  const p = active.quota.primary?.remainingPercent ?? 100;
  const s = active.quota.secondary?.remainingPercent ?? 100;
  const minLeft = Math.min(p, s);

  if (!active.quota.ordinaryUsageAllowed || minLeft <= 0) return 'burned';
  if (minLeft <= 25) return 'tease';
  if (minLeft >= 85) return 'hyped';
  return 'idle';
}

export function getErisDialogue(mood: ErisMood, ctx: ErisContext, clickSeed = 0): string {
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
      'Ну привет, шеф~ Закидывай первый аккаунт, сейчас наведём тут красиво!',
      'Пульт пустой, а руки чешутся пощёлкать рубильник. Добавляй слот, не стесняйся.',
      'Ого, свежая смена! Подключай ChatGPT — я присмотрю за твоими лимитами.',
    ],
    scanning: [
      'Секунду, пробиваю все слоты по-тихому... Сейчас узнаем, где ещё полно заряда.',
      'Снимаю телеметрию с реакторов! Не моргай, это быстро~',
      'Проверяю, кто ещё живой, а кого пора отправить остывать.',
    ],
    hyped: [
      'Опа, свежак пошёл! Предыдущий пусть остывает, а мы жжём на полную~',
      `Слот заряжен под завязку${activeP != null ? ` (${activeP}%)` : ''}! Погнали ломать прод, шеф.`,
      'Щёлк — и готово! Обожаю этот звук переключения. Codex уже на свежем питании.',
      `Красота! У нас в обойме ${readyCount} живых слотов — можешь вообще не сбавлять темп.`,
    ],
    idle: [
      `Всё ровно${activeP != null ? `, в 5-часовом окне ещё ${activeP}%` : ''}. Работаем красиво, я на стрёме~`,
      `В запасе ${readyCount} ${readyCount === 1 ? 'живой слот' : 'живых слота'}. Ты пиши код, а свитч оставь на мне.`,
      'Ты чего на меня тыкаешь? Хочешь переключить слот или просто соскучился?~',
      'Люблю, когда шкалы зелёные. Как только начнёт дымиться — свистну!',
      'Не жми на тормоз. Как этот слот сгорит — я за секунду подкину следующий.',
    ],
    tease: [
      `Ой-ой, этот слот уже греется${activeP != null ? ` (${activeP}%)` : ''}... Готовь замену, шеф~`,
      `На донышке идём! До сброса ${activeReset}, но у меня уже палец на кнопке свитча.`,
      'Хех, любишь ходить по краю? Ещё пара жирных промптов — и будем перекидывать кабель.',
      'Слот на последнем дыхании. Жми «Свитч на лучший», не мучай беднягу~',
    ],
    burned: [
      `Всё, этот сдулся в ноль! Сброс через ${activeReset} — жми свитч, я уже держу свежий слот!`,
      'Реактор перегрелся, приплыли~ Давай перещёлкнем на запасной, чего ждём?',
      'Ноль процентов — это не конец, это повод дёрнуть рубильник! Врубай следующий.',
    ],
  };

  const list = pools[mood];
  return list[Math.abs(clickSeed) % list.length];
}

export const ERIS_MOOD_META: Record<ErisMood, { tag: string; color: string }> = {
  welcome: { tag: 'STANDBY // READY', color: '#FF2A5F' },
  scanning: { tag: 'SCANNING SLOTS...', color: '#00E5FF' },
  hyped: { tag: 'OVERDRIVE // LOCKED', color: '#C8FF2E' },
  idle: { tag: 'ONLINE // WATCHING', color: '#C8FF2E' },
  tease: { tag: 'HEAT WARNING', color: '#FFB800' },
  burned: { tag: 'SLOT BURNED // SWITCH!', color: '#FF2A5F' },
};
