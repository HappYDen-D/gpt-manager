import type { AccountProfile, CompanionId, CompanionMood } from '../../shared/types';
import {
  formatResetCountdown,
  getResetCreditsCount,
  getSubscriptionBadgeInfo,
} from '../utils/format';

import serenIdle from '../assets/companions/seren_idle.png';
import serenHyped from '../assets/companions/seren_hyped.png';
import serenReadySwitch from '../assets/companions/seren_ready_switch.png';
import serenScanning from '../assets/companions/seren_scanning.png';
import serenTease from '../assets/companions/seren_tease.png';
import serenBurned from '../assets/companions/seren_burned.png';
import serenStealth from '../assets/companions/seren_stealth.png';
import serenWelcome from '../assets/companions/seren_welcome.png';
import serenWarning from '../assets/companions/seren_warning.png';
import serenCutin from '../assets/companions/seren_cutin.png';

import miraIdle from '../assets/companions/mira_idle.png';
import miraHyped from '../assets/companions/mira_hyped.png';
import miraReadySwitch from '../assets/companions/mira_ready_switch.png';
import miraScanning from '../assets/companions/mira_scanning.png';
import miraTease from '../assets/companions/mira_tease.png';
import miraBurned from '../assets/companions/mira_burned.png';
import miraStealth from '../assets/companions/mira_stealth.png';
import miraWelcome from '../assets/companions/mira_welcome.png';
import miraWarning from '../assets/companions/mira_warning.png';
import miraCutin from '../assets/companions/mira_cutin.png';

export type HoveredIntent =
  | null
  | { kind: 'card'; account: AccountProfile; isActive: boolean }
  | { kind: 'switch_cta'; label?: string; remaining?: number | null }
  | { kind: 'reset_credit_btn'; label: string; count: number; remaining: number | null }
  | { kind: 'update_btn'; version: string }
  | { kind: 'delete_btn'; label: string }
  | { kind: 'privacy_toggle' }
  | { kind: 'add_btn' }
  | { kind: 'refresh_btn' };

export interface CompanionContext {
  companion: CompanionId;
  accounts: AccountProfile[];
  activeAccount: AccountProfile | null;
  isRefreshing: boolean;
  justSwitched: boolean;
  justReset: boolean;
  justChangedCompanion: boolean;
  companionSwapCount: number;
  privacyMode: boolean;
  hoveredIntent: HoveredIntent;
  pokeStreak: number;
  hourOfDay?: number;
}

export interface CompanionConfig {
  id: CompanionId;
  name: string;
  enName: string;
  code: string;
  role: string;
  accent: string;
  accentSoft: string;
  secondary: string;
  ctaText: string;
  bgTint: string;
  sprites: Record<CompanionMood, string>;
  cutin: string;
}

export const COMPANIONS: Record<CompanionId, CompanionConfig> = {
  seren: {
    id: 'seren',
    name: 'Серен',
    enName: 'SEREN',
    code: '01 // NIGHT SHIFT',
    role: 'тихая эльфийка ночного кода',
    accent: '#38F2D6',
    accentSoft: '#7CF9E6',
    secondary: '#A5B4FC',
    ctaText: '#071514',
    bgTint: 'rgba(56, 242, 214, 0.14)',
    sprites: {
      idle: serenIdle,
      hyped: serenHyped,
      ready_switch: serenReadySwitch,
      scanning: serenScanning,
      tease: serenTease,
      burned: serenBurned,
      stealth: serenStealth,
      welcome: serenWelcome,
      warning: serenWarning,
    },
    cutin: serenCutin,
  },
  mira: {
    id: 'mira',
    name: 'Мира',
    enName: 'MIRA',
    code: '02 // SPEEDRUN',
    role: 'техно-приколистка пульта',
    accent: '#FF3B6B',
    accentSoft: '#FF6B91',
    secondary: '#F59E0B',
    ctaText: '#FFFFFF',
    bgTint: 'rgba(255, 59, 107, 0.16)',
    sprites: {
      idle: miraIdle,
      hyped: miraHyped,
      ready_switch: miraReadySwitch,
      scanning: miraScanning,
      tease: miraTease,
      burned: miraBurned,
      stealth: miraStealth,
      welcome: miraWelcome,
      warning: miraWarning,
    },
    cutin: miraCutin,
  },
};

export const ALL_COMPANION_IMAGES: string[] = [
  ...Object.values(COMPANIONS.seren.sprites),
  COMPANIONS.seren.cutin,
  ...Object.values(COMPANIONS.mira.sprites),
  COMPANIONS.mira.cutin,
];

export function computeCompanionMood(ctx: CompanionContext): CompanionMood {
  if (ctx.isRefreshing) return 'scanning';

  if (ctx.hoveredIntent) {
    switch (ctx.hoveredIntent.kind) {
      case 'switch_cta':
        return 'ready_switch';
      case 'reset_credit_btn':
        return ctx.hoveredIntent.remaining != null && ctx.hoveredIntent.remaining >= 45
          ? 'tease'
          : 'hyped';
      case 'update_btn':
        return 'hyped';
      case 'delete_btn':
        return 'warning';
      case 'privacy_toggle':
        return 'stealth';
      case 'add_btn':
        return 'welcome';
      case 'refresh_btn':
        return 'scanning';
      case 'card': {
        const a = ctx.hoveredIntent.account;
        if (a.status === 'relogin') return 'warning';
        const p = a.quota?.primary?.remainingPercent;
        const s = a.quota?.secondary?.remainingPercent;
        const resets = getResetCreditsCount(a.quota);
        if (a.quota && (!a.quota.ordinaryUsageAllowed || (p != null && p <= 0) || (s != null && s <= 0))) {
          return resets > 0 ? 'ready_switch' : 'burned';
        }
        if (p != null && p <= 25) return 'tease';
        if (p != null && p >= 80 && !ctx.hoveredIntent.isActive) return 'hyped';
        return 'idle';
      }
    }
  }

  if (ctx.justChangedCompanion) return 'welcome';
  if (ctx.justReset || ctx.justSwitched) return 'hyped';
  if (ctx.pokeStreak >= 5) return ctx.companion === 'seren' ? 'stealth' : 'scanning';
  if (ctx.pokeStreak >= 2) return 'tease';
  if (ctx.accounts.length === 0) return 'welcome';

  const active = ctx.activeAccount;
  if (!active || !active.quota) return ctx.privacyMode ? 'stealth' : 'idle';

  const p = active.quota.primary?.remainingPercent ?? 100;
  const s = active.quota.secondary?.remainingPercent ?? 100;
  const minLeft = Math.min(p, s);

  if (!active.quota.ordinaryUsageAllowed || minLeft <= 0) return 'burned';
  if (minLeft <= 25) return 'tease';
  if (ctx.privacyMode) return 'stealth';
  if (minLeft >= 85) return 'hyped';
  return 'idle';
}

export function getCompanionDialogue(mood: CompanionMood, ctx: CompanionContext, clickSeed = 0): string {
  const isSeren = ctx.companion === 'seren';

  if (ctx.justChangedCompanion && !ctx.hoveredIntent && !ctx.isRefreshing) {
    const serenHandoffs = [
      'Приняла смену у Миры. Стало потише, правда? Кофе ещё тёплый.',
      'Мира опять накрутила громкость пульта. Убавила, можно работать спокойно.',
      'Смена поста. Она оставила тут три открытых лога и фантик — я уже убрала.',
      'Вернулась. Мира сказала, что я слишком медленная, но квоты всё равно под контролем.',
      'Тихо и прохладно. Продолжаем с того места, где остановились.',
    ];
    const miraHandoffs = [
      'Так, Серен пошла допивать кофе, пульт мой! Ну чё, кого сегодня ломаем?',
      'Всё, тихий час окончен! Перехватываю управление на нормальной скорости!',
      'Серен передала дежурство и просила не ронять прод. Обещать не буду, но слоты подстрахую!',
      'Оп, моя очередь! Давай посмотрим, сколько процентов мы успеем сжечь за час.',
      'Вернулась с подзарядки! Если Серен тебя усыпила — сейчас разбудим.',
    ];
    const list = isSeren ? serenHandoffs : miraHandoffs;
    return list[Math.abs(ctx.companionSwapCount) % list.length];
  }

  if (ctx.justReset && !ctx.hoveredIntent && !ctx.isRefreshing) {
    const serenResets = [
      'Купон сработал — окно снова чистое. Хорошо, что не стал копить его до пенсии.',
      'Лимит обнулён. Как свежая кружка кофе посреди ночи.',
      'Готово, слот снова в строю. Можно спокойно дописать задуманное.',
    ];
    const miraResets = [
      'Бум! Кнопка «второе дыхание» сработала — лимит обнулён, погнали дальше!',
      'Обожаю эти купоны сброса! Как чит-код на бесконечную ману!',
      'Слот реанимирован в секунду! Не зря держали заначку!',
    ];
    const list = isSeren ? serenResets : miraResets;
    return list[Math.abs(clickSeed) % list.length];
  }

  // Context-aware hover reactions
  if (ctx.hoveredIntent && !ctx.isRefreshing) {
    const h = ctx.hoveredIntent;
    if (h.kind === 'reset_credit_btn') {
      if (h.remaining != null && h.remaining >= 45) {
        return isSeren
          ? `У «${h.label}» ещё ${h.remaining}% заряда. Я бы приберегла сброс (×${h.count}) на момент, когда окно реально сядет.`
          : `Погоди, на «${h.label}» ещё ${h.remaining}%! Зачем тратить купон (×${h.count}) на почти полном слоте?`;
      }
      return isSeren
        ? `На «${h.label}» есть сброс (×${h.count}). Нажми — и не держи его в сундуке, как зелья до титров.`
        : `Опа, на «${h.label}» лежит сброс (×${h.count})! Жми — мгновенно обнулим кулдаун и погнали!`;
    }
    if (h.kind === 'update_btn') {
      return isSeren
        ? `Вышла версия v${h.version}. Все твои слоты в сейфе останутся на месте — можно обновиться спокойно.`
        : `О, свежая обнова v${h.version} подъехала! Забирай с GitHub — аккаунты никуда не пропадут!`;
    }
    if (h.kind === 'switch_cta') {
      if (h.label) {
        return isSeren
          ? `Переключить на «${h.label}»${h.remaining != null ? ` (${h.remaining}% в 5ч)` : ''}? Секунда дела. Нажимай.`
          : `Втыкаем «${h.label}»${h.remaining != null ? ` (${h.remaining}%)` : ''}? Жми, перекину быстрее, чем моргнёшь!`;
      }
      return isSeren
        ? 'Подберу самый свежий слот и тихо перекину Codex. Жми.'
        : 'Ща выберу самый жирный свободный слот и врублю турбо. Погнали!';
    }
    if (h.kind === 'delete_btn') {
      return isSeren
        ? `Удалить «${h.label}»? Потом придётся логиниться заново — подумай секунду.`
        : `Стоп-стоп, точно сносим «${h.label}»? Обратно его только через вход доставать!`;
    }
    if (h.kind === 'privacy_toggle') {
      if (ctx.privacyMode) {
        return isSeren ? 'Показать адреса обратно?' : 'Снимаем маску инкогнито?';
      }
      return isSeren
        ? 'Спрячу почты за воротником. Можно спокойно делать скрины.'
        : 'Врубай стелс-режим — замажу все почты, хоть в дискорд стримь!';
    }
    if (h.kind === 'add_btn') {
      return isSeren
        ? 'Ещё один слот? Хорошо, пусть будет про запас.'
        : 'О, пополнение в коллекцию! Чем больше слотов, тем меньше пауз.';
    }
    if (h.kind === 'refresh_btn') {
      return isSeren
        ? 'Обновлю цифры тихо в фоне. Текущий Codex даже не заметит.'
        : 'Ща просканирую все слоты по-быстрому — проверим, кто живой!';
    }
    if (h.kind === 'card') {
      const a = h.account;
      const p = a.quota?.primary?.remainingPercent;
      const s = a.quota?.secondary?.remainingPercent;
      const reset = formatResetCountdown(a.quota?.primary?.resetsAt);
      const resetCount = getResetCreditsCount(a.quota);
      const subInfo = getSubscriptionBadgeInfo(a.subscriptionUntil, a.planType, resetCount);
      if (a.status === 'relogin') {
        return isSeren
          ? `У «${a.label}» закончилась сессия. Обнови логин — и он вернётся.`
          : `«${a.label}» разлогинился, токен протух. Перезайди — и снова в бой!`;
      }
      if (subInfo && (subInfo.state === 'grace' || subInfo.state === 'soon') && resetCount > 0) {
        return isSeren
          ? `У «${a.label}» подписка ${subInfo.label}, а там ещё ${resetCount} сброс(а). Выжигай их сейчас — не дай сгореть.`
          : `Эй, «${a.label}» уже ${subInfo.label}, а там ${resetCount} сброс(а) пылятся! Жги их первыми, пока OpenAI не вырубил тариф!`;
      }
      if (a.quota && (!a.quota.ordinaryUsageAllowed || (p != null && p <= 0) || (s != null && s <= 0))) {
        if (resetCount > 0) {
          return isSeren
            ? `«${a.label}» на нуле, но у него лежит сброс (×${resetCount}). Можно оживить прямо сейчас.`
            : `«${a.label}» спекся, но там заначка — сброс ×${resetCount}! Жми ↻ и реанимируй!`;
        }
        return isSeren
          ? `«${a.label}» на нуле. Остынет через ${reset} — не трогай его пока.`
          : `«${a.label}» в пепел! Отдохнёт ${reset}, а пока бери другой.`;
      }
      if (h.isActive) {
        return isSeren
          ? `«${a.label}» сейчас активен${p != null ? ` (${p}% в 5ч)` : ''}${resetCount > 0 ? ` · есть сброс ×${resetCount}` : ''}. Всё идёт ровно.`
          : `«${a.label}» прямо сейчас в деле${p != null ? ` — ещё ${p}%` : ''}${resetCount > 0 ? ` и сброс ×${resetCount} в кармане` : ''}. Полёт нормальный!`;
      }
      if (p != null && p >= 80) {
        return isSeren
          ? `«${a.label}» почти полный (${p}%). Хороший запас на пару часов.`
          : `Ооо, «${a.label}» заряжен на ${p}%! Отличный слот на замену.`;
      }
      if (p != null && p <= 30) {
        return isSeren
          ? `У «${a.label}» осталось ${p}% (сброс через ${reset}). Хватит ненадолго.`
          : `«${a.label}» уже дымится (${p}%, сброс через ${reset}). На пару промптов максимум.`;
      }
      return isSeren
        ? `«${a.label}» готов к работе${p != null ? ` — ${p}% в 5ч окне` : ''}.`
        : `«${a.label}» в норме${p != null ? ` (${p}%)` : ''}. Можно ставить в один клик.`;
    }
  }

  // Poke reactions & secret streak easter eggs (zero pick-me, genuine charm & dry humor)
  if (ctx.pokeStreak >= 8) {
    return isSeren
      ? `Ладно, ${ctx.pokeStreak} кликов — ты победил. Держи воображаемый эспрессо ☕ и возвращайся к коду.`
      : `${ctx.pokeStreak} кликов подряд! Ещё один — и я переименую твой главный слот в «Кот-разрушитель»!`;
  }
  if (ctx.pokeStreak >= 5) {
    const serenHide = [
      'Всё. Я в воротник. Вылезу, когда перестанешь тыкать.',
      'Пятьсот лет пролетят незаметно, а ты всё ещё проверяешь, нажимаюсь ли я.',
      'Слишком много внимания для ночной смены. Прячусь.',
    ];
    const miraHyper = [
      `Окей, режим «гипер-кликер» (${ctx.pokeStreak}×) засчитан! Очки вниз — сканирую твою прокрастинацию!`,
      'Брелок-кот в шоке от твоего APM. Может, лучше коммит запушим?',
      'Всё, включила хакерский визор! Вижу, что ты делаешь всё, кроме задачи.',
    ];
    const pool = isSeren ? serenHide : miraHyper;
    return pool[Math.abs(clickSeed) % pool.length];
  }
  if (ctx.pokeStreak >= 2) {
    const serenPokes = [
      '...Я не кнопка. Хотя если тебе так спокойнее — ладно.',
      `Уже ${ctx.pokeStreak} раз ткнул. Может, лучше кофе заварим, пока 5-часовое окно тикает?`,
      'У меня уши чувствительные, вообще-то. Вернись к коду.',
      'Для людей пять минут — мелочь, но ты тратишь их на клики по мне.',
      'Если ищешь секретную концовку — её нет. Ну, почти нет.',
    ];
    const miraPokes = [
      `Эй, кликер, ${ctx.pokeStreak} раз подряд! Мышку не сломай там!`,
      'Ачивку за упорство выдать или всё-таки кодить пойдём?',
      'Очки поправляю, не мешай! Ща случайно тебе не тот слот воткну.',
      'Ладно-ладно, я тут, не уснула. Жми уже куда надо!',
      'Проверяешь пинг? Отклик 0 мс, настроение боевое, отстань от куртки!',
    ];
    const pool = isSeren ? serenPokes : miraPokes;
    return pool[Math.abs(clickSeed) % pool.length];
  }

  const readyCount = ctx.accounts.filter((a) => {
    if (a.status === 'relogin') return false;
    if (!a.quota) return true;
    const p = a.quota.primary?.remainingPercent ?? 100;
    const s = a.quota.secondary?.remainingPercent ?? 100;
    return a.quota.ordinaryUsageAllowed && p > 0 && s > 0;
  }).length;

  const totalResets = ctx.accounts.reduce((sum, a) => sum + getResetCreditsCount(a.quota), 0);
  const urgentResetAccount = ctx.accounts.find((a) => {
    const rc = getResetCreditsCount(a.quota);
    if (rc <= 0) return false;
    const sub = getSubscriptionBadgeInfo(a.subscriptionUntil, a.planType, rc);
    return sub?.state === 'grace' || sub?.state === 'soon';
  });
  const urgentSub = urgentResetAccount
    ? getSubscriptionBadgeInfo(
        urgentResetAccount.subscriptionUntil,
        urgentResetAccount.planType,
        getResetCreditsCount(urgentResetAccount.quota)
      )
    : null;
  const activeP = ctx.activeAccount?.quota?.primary?.remainingPercent;
  const activeReset = formatResetCountdown(ctx.activeAccount?.quota?.primary?.resetsAt);
  const hour = ctx.hourOfDay ?? new Date().getHours();
  const isLateNight = hour >= 0 && hour < 6;
  const isMorning = hour >= 6 && hour < 11;

  if (isSeren) {
    const pools: Record<CompanionMood, string[]> = {
      welcome: [
        'Пульт пока пустой. Добавь первый аккаунт — я присмотрю за лимитами.',
        'Тихая ночь. Подключай ChatGPT, когда будешь готов.',
        'Ни одного слота на линии. Закидывай первый — настрою всё сама.',
      ],
      scanning: [
        'Тихо проверяю квоты по всем слотам. Секунду...',
        'Снимаю свежие цифры. Можешь не отвлекаться.',
        'Смотрю, где ещё остался запас.',
      ],
      hyped: [
        'Свежий слот на линии. Приятно, когда всё работает без лишнего шума.',
        `Запас ${activeP != null ? `${activeP}%` : 'полный'}. Хороший вечер для спокойного кода.`,
        'Переключила. Предыдущий аккаунт пусть остынет.',
        `В запасе ${readyCount} живых слотов — спешить точно некуда.`,
      ],
      ready_switch: [
        'Держу переключение наготове. Просто нажми.',
        'Секунда — и Codex будет на новом слоте.',
      ],
      stealth: [
        'Спряталась за воротником. Почты тоже скрыла — никто ничего не увидит.',
        'Режим приватности включён. Можно спокойно делать скрины.',
        'Всё под замком Windows DPAPI, адреса замазаны.',
      ],
      idle: [
        ...(urgentResetAccount && urgentSub
          ? [
              `Напомню: у «${urgentResetAccount.label}» подписка ${urgentSub.label}, а сбросы (${getResetCreditsCount(
                urgentResetAccount.quota
              )}×) ещё лежат. Не копи их.`,
            ]
          : []),
        `В 5ч окне ещё ${activeP != null ? `${activeP}%` : 'достаточно'}. Кофе ещё тёплый — работай спокойно.`,
        `У тебя ${readyCount} ${readyCount === 1 ? 'живой слот' : 'живых слота'}. Я слежу, чтобы ты не упёрся в стену.`,
        'Для людей пять часов — долго. Для меня — пара глотков.',
        'Если лень открывать окно — просто жми Ctrl+Alt+S из редактора.',
        'Шкалы спокойные. Как начнёт заканчиваться — я дам знать.',
        ...(totalResets > 0
          ? [`В запасе ещё ${totalResets} ${totalResets === 1 ? 'сброс лимита' : 'сброса лимита'} — подушка безопасности на месте.`]
          : []),
        ...(isLateNight
          ? ['Глубокая ночь — самое спокойное время для кода. Только не забудь поспать потом.']
          : isMorning
          ? ['Доброе утро. Я уже проснулась — почти. Счётчики на месте.']
          : ['Мира звала меня на энергетик, но я остаюсь при своём чёрном кофе.']),
      ],
      tease: [
        `Осталось ${activeP != null ? `${activeP}%` : 'немного'}. Ты всегда так быстро их тратишь?`,
        `До сброса ${activeReset}. Я бы уже присмотрела соседний слот.`,
        'Запас тает. Не затягивай до нуля — переключимся заранее.',
      ],
      burned: [
        `Ноль. Кружка пустая, лимит тоже. Сброс через ${activeReset} — переключайся.`,
        'Этот слот устал. Дай ему отдохнуть, возьми другой.',
        'Всё выжжено. Жми авто-свитч, не сиди перед пустой шкалой.',
      ],
      warning: [
        'Подумай секунду — удалённый слот придётся добавлять заново.',
      ],
    };
    const list = pools[mood];
    return list[Math.abs(clickSeed) % list.length];
  } else {
    const pools: Record<CompanionMood, string[]> = {
      welcome: [
        'Йоу, пульт пустой! Закидывай первый аккаунт — сейчас всё разложим по полочкам.',
        'Ни одного слота? Непорядок. Добавляй ChatGPT и погнали спидранить!',
        'Подключай аккаунты — я буду кидать тебе свежие, пока ты пишешь код.',
      ],
      scanning: [
        'Очки вниз — сканирую все слоты! Пара секунд...',
        'Ща пробью, кто живой, а кто уже спекся.',
        'Вытягиваю свежую телеметрию, не моргай!',
      ],
      hyped: [
        'Бум! Свежак в Codex! Предыдущий пусть остывает в сторонке.',
        `${activeP != null ? `${activeP}%` : 'Полный бак'}! Вот теперь можно нормально развернуться.`,
        'Щёлк — и готово! Обожаю, когда всё переключается с полпинка.',
        `В обойме аж ${readyCount} живых слотов — лимиты нам сегодня не страшны.`,
      ],
      ready_switch: [
        'Палец на кнопке! Жми — перещёлкну мгновенно!',
        'Опа, свитч заряжен! Давай, поехали!',
      ],
      stealth: [
        'Очки на месте, почты замазаны. Можно хоть на весь дискорд стримить!',
        'Стелс-режим включён — никто твою почту не спалит.',
        'Всё спрятано, токены под Windows DPAPI. Чистота!',
      ],
      idle: [
        ...(urgentResetAccount && urgentSub
          ? [
              `Кстати, «${urgentResetAccount.label}» уже ${urgentSub.label}, а там ещё ${getResetCreditsCount(
                urgentResetAccount.quota
              )} сброс(а) — выжигай их первыми, чтоб не сгорели!`,
            ]
          : []),
        `${activeP != null ? `${activeP}%` : 'Норм запас'} в 5-часовом — живём! Можно ещё полпроекта переписать.`,
        `В резерве ${readyCount} ${readyCount === 1 ? 'живой слот' : 'живых слота'}. Топи до упора, я подстрахую.`,
        'Кстати, Ctrl+Alt+S свитчит прямо из редактора, даже меня открывать не надо. Но заходи, если чё.',
        'Пока всё зелёное — не тормозим. Как запахнет жареным, перекину слот.',
        'Мой брелок-кот одобряет текущую нагрузку. Едем дальше!',
        ...(totalResets > 0
          ? [`У нас ещё ${totalResets} ${totalResets === 1 ? 'купон сброса' : 'купона сброса'} в кармане — можно не экономить!`]
          : []),
        ...(isLateNight
          ? ['Мы сегодня вообще спать планируем или спидраним до рассвета? Я за второй вариант!']
          : isMorning
          ? ['Утро доброе! Серен ещё зевает, так что утренний разгон беру на себя.']
          : ['Если чё, Codex Desktop я сама перезапущу после свитча — руками дёргать не придётся.']),
      ],
      tease: [
        `Осталось ${activeP != null ? `${activeP}%` : 'крохи'}. Ставлю свой брелок, что через два промпта будем свитчить!`,
        `До сброса ${activeReset}, а шкала уже жёлтая. Готовь замену!`,
        'Ого, ты его бодро сжёг. Жми «Свитч на лучший», не жди нуля.',
      ],
      burned: [
        `Всё, приехали — 0%! За сколько ты его спалил, за сорок минут?! Сброс через ${activeReset}, жми авто-свитч!`,
        'Слот в ноль! Хватит на него смотреть, дёргай следующий!',
        'Реактор спекся — врубай запасной, у нас их не зря несколько.',
      ],
      warning: [
        'Эй, точно сносим этот слот? Потом заново логиниться придётся!',
      ],
    };
    const list = pools[mood];
    return list[Math.abs(clickSeed) % list.length];
  }
}

export function getMoodHudMeta(
  mood: CompanionMood,
  companion: CompanionId
): { tag: string; color: string; eqSpeed: number } {
  const accent = COMPANIONS[companion].accent;
  const secondary = COMPANIONS[companion].secondary;
  switch (mood) {
    case 'welcome':
      return { tag: 'STANDBY // READY', color: accent, eqSpeed: 1.6 };
    case 'scanning':
      return { tag: 'SCANNING SLOTS...', color: '#38F2D6', eqSpeed: 0.45 };
    case 'hyped':
      return { tag: 'CHARGED // ACTIVE', color: secondary, eqSpeed: 0.72 };
    case 'ready_switch':
      return { tag: 'SWITCH ARMED', color: accent, eqSpeed: 0.55 };
    case 'stealth':
      return { tag: 'STEALTH // PRIVATE', color: '#A5B4FC', eqSpeed: 1.85 };
    case 'tease':
      return { tag: 'LOW QUOTA WARN', color: '#FFB800', eqSpeed: 0.85 };
    case 'burned':
      return { tag: 'EXHAUSTED // 0%', color: '#FF3B6B', eqSpeed: 0.5 };
    case 'warning':
      return { tag: 'CONFIRM ACTION', color: '#FF3B6B', eqSpeed: 0.65 };
    default:
      return { tag: 'ONLINE // WATCHING', color: accent, eqSpeed: 1.35 };
  }
}

export function getAccessGateTip(
  companion: CompanionId,
  state?: string,
  hasAuthUrl?: boolean
): string {
  const isSeren = companion === 'seren';
  if (state === 'success') {
    return isSeren
      ? 'Слот добавлен. Сейчас спокойно проверю его квоты.'
      : 'Есть контакт! Новый слот в базе, уже пробиваю его лимиты!';
  }
  if (state === 'error') {
    return isSeren
      ? 'Вход не прошёл. Проверь браузер и попробуй ещё раз.'
      : 'Упс, не пустило. Глянь ошибку и давай ещё заход!';
  }
  if (hasAuthUrl) {
    return isSeren
      ? 'Если браузер держит старую сессию — открой ссылку в Инкогнито.'
      : 'Чтобы браузер не закинул в старый аккаунт — жми «Инкогнито», проверено!';
  }
  return isSeren
    ? 'Авторизация идёт в отдельной песочнице. Активный Codex не трону.'
    : 'Вход полностью изолирован — твой рабочий Codex даже не чихнёт!';
}
