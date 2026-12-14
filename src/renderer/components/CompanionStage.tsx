import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import { Flame, Keyboard, Sparkles, Zap } from 'lucide-react';
import type { AccountProfile, CompanionId, CompanionMood } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import {
  ALL_COMPANION_IMAGES,
  COMPANIONS,
  computeCompanionMood,
  getCompanionDialogue,
  getMoodHudMeta,
} from '../data/companions';
import { sfx } from '../utils/sound';
import { getResetCreditsCount } from '../utils/format';

const EQ_HEIGHTS = [38, 72, 54, 92, 60, 84, 42, 96, 68, 50, 78, 44];

interface SparkParticle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
}

interface FloatingTag {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface CompanionStageProps {
  activeAccount: AccountProfile | null;
}

export const CompanionStage: React.FC<CompanionStageProps> = ({ activeAccount }) => {
  const {
    initialized,
    accounts,
    isRefreshingAll,
    refreshingIds,
    justSwitchedUntil,
    justResetUntil,
    justChangedCompanionUntil,
    companionClickCount,
    companionSwapCount,
    pokeStreak,
    hoveredIntent,
    switchingId,
    shortcutRegistered,
    settings,
    selectCompanion,
    pokeCompanion,
    smartSwitch,
    setAddModalOpen,
    setHoveredIntent,
  } = useManagerStore();

  const stageRef = useRef<HTMLDivElement>(null);
  const [sparks, setSparks] = useState<SparkParticle[]>([]);
  const [floatingTags, setFloatingTags] = useState<FloatingTag[]>([]);

  const comp = COMPANIONS[settings.companion];

  // Preload all sprites & Cut-Ins for both Seren and Mira for instant 0ms swaps
  useEffect(() => {
    ALL_COMPANION_IMAGES.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // 2.5D subtle cursor parallax
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const charX = useSpring(rawX, { stiffness: 125, damping: 22 });
  const charY = useSpring(rawY, { stiffness: 125, damping: 22 });
  const bgRawX = useMotionValue(0);
  const bgX = useSpring(bgRawX, { stiffness: 80, damping: 24 });

  const isAnyRefreshing = isRefreshingAll || Object.keys(refreshingIds).length > 0;
  const justSwitched = justSwitchedUntil > Date.now();
  const justReset = justResetUntil > Date.now();
  const justChangedCompanion = justChangedCompanionUntil > Date.now();

  const ctx = useMemo(
    () => ({
      companion: settings.companion,
      accounts,
      activeAccount,
      isRefreshing: isAnyRefreshing,
      justSwitched,
      justReset,
      justChangedCompanion,
      companionSwapCount,
      privacyMode: settings.privacyMode,
      hoveredIntent,
      pokeStreak,
      hourOfDay: new Date().getHours(),
    }),
    [
      settings.companion,
      accounts,
      activeAccount,
      isAnyRefreshing,
      justSwitched,
      justReset,
      justChangedCompanion,
      companionSwapCount,
      settings.privacyMode,
      hoveredIntent,
      pokeStreak,
    ]
  );

  const mood: CompanionMood = initialized ? computeCompanionMood(ctx) : 'idle';
  const moodMeta = getMoodHudMeta(mood, settings.companion);
  const dialogue = getCompanionDialogue(mood, ctx, companionClickCount);

  const readySlots = useMemo(
    () =>
      accounts.filter((a) => {
        if (a.status === 'relogin') return false;
        if (!a.quota) return true;
        const p = a.quota.primary?.remainingPercent ?? 100;
        const s = a.quota.secondary?.remainingPercent ?? 100;
        return a.quota.ordinaryUsageAllowed && p > 0 && s > 0;
      }).length,
    [accounts]
  );

  const avgPrimary = useMemo(() => {
    const withQ = accounts.filter((a) => a.quota?.primary != null);
    if (withQ.length === 0) return null;
    const sum = withQ.reduce((acc, a) => acc + (a.quota?.primary?.remainingPercent ?? 0), 0);
    return Math.round(sum / withQ.length);
  }, [accounts]);

  const totalResetCredits = useMemo(
    () => accounts.reduce((sum, a) => sum + getResetCreditsCount(a.quota), 0),
    [accounts]
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (settings.reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rawX.set(nx * -15);
    rawY.set(ny * -8);
    bgRawX.set(nx * 20);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
    bgRawX.set(0);
  };

  const handlePoke = (e: React.MouseEvent<HTMLDivElement>) => {
    const nextStreak = pokeStreak + 1;
    pokeCompanion();
    if (settings.reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sparkCount = nextStreak >= 5 ? 14 : 8;
    const batch = Array.from({ length: sparkCount }, (_, i) => {
      const angle = (Math.PI * 2 * i) / sparkCount + Math.random() * 0.4;
      const dist = (nextStreak >= 5 ? 44 : 32) + Math.random() * 34;
      return {
        id: Date.now() + i + Math.random(),
        x,
        y,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        color: i % 2 === 0 ? comp.accent : comp.secondary,
      };
    });
    setSparks((prev) => [...prev.slice(-18), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setSparks((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 580);

    const serenTags = ['☕', '...', '✦', 'zzz', 'hm?'];
    const miraTags = ['⚡', '!?', '★', 'gg!', 'хей!'];
    const tagText =
      nextStreak >= 5
        ? `${nextStreak}× ${settings.companion === 'seren' ? '☕' : '⚡'}`
        : (settings.companion === 'seren' ? serenTags : miraTags)[
            (companionClickCount + nextStreak) % 5
          ];
    const tagId = Date.now() + Math.random();
    setFloatingTags((prev) => [
      ...prev.slice(-4),
      { id: tagId, x, y: Math.max(40, y - 16), text: tagText, color: comp.accent },
    ]);
    setTimeout(() => {
      setFloatingTags((prev) => prev.filter((t) => t.id !== tagId));
    }, 760);
  };

  const prettyShortcut = (settings.globalShortcut || '').replace('CommandOrControl', 'Ctrl');

  return (
    <aside
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="bg-hud-scanlines relative flex h-full w-[386px] shrink-0 flex-col justify-between overflow-hidden border-l border-[#222233] bg-[#0B0B12]"
    >
      {/* Dynamic Character Aura */}
      <div
        className="animate-aura pointer-events-none absolute -right-14 top-16 h-80 w-80 rounded-full blur-[95px] transition-colors duration-500"
        style={{ backgroundColor: `${moodMeta.color}36` }}
      />
      <div
        className="pointer-events-none absolute -left-20 bottom-20 h-64 w-64 rounded-full blur-[85px] transition-colors duration-500"
        style={{ backgroundColor: comp.bgTint }}
      />

      {/* Giant kinetic typography backdrop */}
      <motion.div
        style={{ x: bgX }}
        className="pointer-events-none absolute inset-x-0 top-14 select-none overflow-hidden px-4"
      >
        <div className="font-display text-[68px] font-black leading-[0.84] tracking-tighter text-white/[0.045]">
          {comp.enName}
        </div>
        <div
          className="mt-1 font-display text-[26px] font-black leading-[0.95] tracking-tight transition-colors duration-500"
          style={{ color: `${comp.accent}18` }}
        >
          {comp.code}
        </div>
      </motion.div>

      {/* Top Bar: Companion Switcher (SEREN ⇄ MIRA) + Mood Equalizer */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-3.5">
        {/* Dual Companion Selector Pill */}
        <div className="flex items-center gap-1 rounded-xs border border-[#26263A] bg-[#10101A]/95 p-0.5 backdrop-blur-sm">
          {(['seren', 'mira'] as CompanionId[]).map((cid) => {
            const c = COMPANIONS[cid];
            const active = settings.companion === cid;
            return (
              <button
                key={cid}
                onClick={() => void selectCompanion(cid)}
                onMouseEnter={() => sfx.playHover()}
                className={`relative flex items-center gap-1.5 rounded-xs px-2.5 py-1 font-display text-[10px] font-extrabold tracking-wider transition cursor-pointer ${
                  active ? 'text-white' : 'text-[#7E7E9C] hover:text-[#D5D5EC]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="companionPill"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-xs"
                    style={{
                      backgroundColor: `${c.accent}22`,
                      boxShadow: `inset 0 0 0 1px ${c.accent}88`,
                    }}
                  />
                )}
                <span
                  className="relative z-10 h-4 w-4 overflow-hidden rounded-full ring-1"
                  style={{
                    backgroundColor: '#13131E',
                    ['--tw-ring-color' as string]: active ? c.accent : '#34344C',
                  }}
                >
                  <img
                    src={c.sprites.idle}
                    alt={c.name}
                    className="h-full w-full scale-[2.2] object-cover object-[50%_18%]"
                  />
                </span>
                <span className="relative z-10">{c.enName}</span>
              </button>
            );
          })}
        </div>

        {/* Status dot + Reactive Equalizer */}
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: moodMeta.color,
              boxShadow: `0 0 10px ${moodMeta.color}`,
            }}
          />
          <div className="flex h-4 items-end gap-[2px]" title={moodMeta.tag}>
            {EQ_HEIGHTS.map((h, i) => (
              <span
                key={i}
                className={settings.reducedMotion ? 'w-[2px] rounded-xs' : 'animate-eq-bar w-[2px] rounded-xs'}
                style={{
                  height: `${Math.max(25, h)}%`,
                  backgroundColor: i % 3 === 0 ? comp.accent : moodMeta.color,
                  opacity: 0.78,
                  animationDelay: `${i * 0.09}s`,
                  ['--eq-dur' as string]: `${(moodMeta.eqSpeed * (0.85 + (i % 4) * 0.14)).toFixed(2)}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Center: Living Character Canvas */}
      <div
        onClick={handlePoke}
        title={`Кликни по ${comp.name}`}
        className="relative z-10 flex flex-1 cursor-pointer items-end justify-center overflow-hidden px-1"
      >
        {/* Subtle skewed frame behind character */}
        <div
          className="pointer-events-none absolute bottom-6 left-1/2 h-[76%] w-[84%] -translate-x-1/2 -skew-x-6 border border-white/[0.07] bg-gradient-to-b from-white/[0.03] via-transparent to-transparent transition-colors duration-500"
          style={{
            boxShadow: `inset 0 1px 0 ${comp.accent}55, 0 0 48px ${comp.accent}14`,
          }}
        />

        {/* Click spark particles */}
        {sparks.map((s) => (
          <motion.span
            key={s.id}
            initial={{ x: s.x, y: s.y, opacity: 1, scale: 1 }}
            animate={{ x: s.x + s.dx, y: s.y + s.dy, opacity: 0, scale: 0.2 }}
            transition={{ duration: 0.52, ease: 'easeOut' }}
            className="pointer-events-none absolute left-0 top-0 z-30 h-2 w-2 rotate-45"
            style={{ backgroundColor: s.color, boxShadow: `0 0 8px ${s.color}` }}
          />
        ))}

        {/* Floating click reaction tags */}
        {floatingTags.map((t) => (
          <motion.span
            key={t.id}
            initial={{ x: t.x - 10, y: t.y, opacity: 0, scale: 0.7 }}
            animate={{ x: t.x - 10, y: t.y - 38, opacity: [0, 1, 0], scale: 1.05 }}
            transition={{ duration: 0.72, ease: 'easeOut' }}
            style={{ color: t.color, textShadow: `0 0 10px ${t.color}AA` }}
            className="pointer-events-none absolute left-0 top-0 z-30 select-none font-mono-tech text-xs font-extrabold"
          >
            {t.text}
          </motion.span>
        ))}

        {/* Character Sprite with instant crossfade + living breath */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${settings.companion}-${mood}`}
            style={{ x: charX, y: charY }}
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            whileTap={{ scale: 0.978, y: 3 }}
            className="relative flex h-full w-full items-end justify-center pt-2"
          >
            <img
              src={comp.sprites[mood]}
              alt={`${comp.name} — оператор GPT Manager`}
              draggable={false}
              className={`h-[100%] max-h-[545px] w-auto select-none object-contain object-bottom drop-shadow-[0_18px_38px_rgba(0,0,0,0.85)] ${
                settings.reducedMotion ? '' : 'animate-eris-breath'
              }`}
            />
          </motion.div>
        </AnimatePresence>

        {/* Bottom blend */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0B0B12] via-[#0B0B12]/45 to-transparent" />
      </div>

      {/* Bottom HUD Deck: Dialogue Bubble + Telemetry + Big Switch CTA */}
      <div className="relative z-20 flex flex-col gap-2.5 px-4 pb-3.5">
        {/* Dialogue Box */}
        <motion.div
          key={`${settings.companion}-${dialogue}`}
          initial={{ opacity: 0.65, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
          onClick={handlePoke}
          className="clip-chamfer-sm relative cursor-pointer overflow-hidden border border-[#2C2C42] bg-[#13131E]/95 px-3.5 py-3 backdrop-blur-md"
        >
          <div
            className="absolute inset-y-0 left-0 w-[3px] transition-colors duration-300"
            style={{ backgroundColor: moodMeta.color }}
          />
          <div className="mb-1 flex items-center justify-between pl-1">
            <div className="flex items-center gap-2">
              <span
                className="font-display text-xs font-extrabold tracking-wider transition-colors"
                style={{ color: comp.accent }}
              >
                {comp.name.toUpperCase()}
              </span>
              <span className="font-mono-tech text-[10px] text-[#9298B4]">{moodMeta.tag}</span>
            </div>
            <span className="font-mono-tech text-[10px] text-[#868CA8]">
              {hoveredIntent ? 'live' : 'клик'}
            </span>
          </div>
          <p className="min-h-[38px] pl-1 text-[13px] leading-relaxed text-[#EEF0FA]">{dialogue}</p>
        </motion.div>

        {/* Mini Fleet Telemetry */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xs border border-[#26283B] bg-[#12131E] px-2.5 py-2 text-center">
            <div className="font-mono-tech text-[10px] text-[#9298B4]">СЛОТОВ</div>
            <div className="mt-0.5 font-display text-[15px] font-extrabold text-white">
              {accounts.length}
            </div>
          </div>
          <div className="rounded-xs border border-[#26283B] bg-[#12131E] px-2.5 py-2 text-center">
            <div className="font-mono-tech text-[10px] text-[#9298B4]">ЖИВЫХ</div>
            <div className="mt-0.5 font-display text-[15px] font-extrabold text-[#34D399]">
              {readySlots}
            </div>
          </div>
          <div className="rounded-xs border border-[#26283B] bg-[#12131E] px-2.5 py-2 text-center">
            <div className="font-mono-tech text-[10px] text-[#9298B4]">
              {totalResetCredits > 0 ? 'СБРОСЫ' : 'СР. 5Ч'}
            </div>
            {totalResetCredits > 0 ? (
              <div
                title={`Доступно сбросов лимита по всем слотам: ${totalResetCredits} · Средний 5ч запас: ${avgPrimary ?? '—'}%`}
                className="mt-0.5 font-display text-[15px] font-extrabold text-[#7DD3FC]"
              >
                ↻ {totalResetCredits}
              </div>
            ) : (
              <div className="mt-0.5 font-display text-[15px] font-extrabold text-[#F59E0B]">
                {avgPrimary != null ? `${avgPrimary}%` : '—'}
              </div>
            )}
          </div>
        </div>

        {/* Secondary Quick-Switch Trigger (keeps Active Hero CTA as #1 visual anchor) */}
        {accounts.length > 1 ? (
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => void smartSwitch()}
              onMouseEnter={() => {
                sfx.playHover();
                setHoveredIntent({ kind: 'switch_cta' });
              }}
              onMouseLeave={() => setHoveredIntent(null)}
              disabled={switchingId !== null}
              style={{
                borderColor: `${comp.accent}77`,
                backgroundColor: `${comp.accent}18`,
                color: '#F5F6FA',
              }}
              className="clip-chamfer-sm group relative flex h-10 w-full items-center justify-center gap-2 overflow-hidden border font-display text-xs font-extrabold tracking-wider transition hover:brightness-125 active:scale-[0.985] disabled:opacity-50 cursor-pointer"
            >
              <Zap
                className="h-4 w-4 transition-transform group-hover:rotate-12"
                style={{ color: comp.accent, fill: comp.accent }}
              />
              <span>{switchingId ? 'ПЕРЕКЛЮЧАЮ...' : 'КИНУТЬ ЛУЧШИЙ СЛОТ'}</span>
            </button>
            {prettyShortcut && (
              <div className="flex items-center justify-center gap-1.5 font-mono-tech text-[11px] text-[#9298B4]">
                <Keyboard className="h-3 w-3" style={{ color: comp.accent }} />
                <span>Глобальный хоткей:</span>
                <span className="rounded-xs border border-white/12 bg-[#141624] px-1.5 py-0.5 text-[#E2E6F5]">
                  {prettyShortcut}
                </span>
                {shortcutRegistered && (
                  <span style={{ color: comp.accent }}>●</span>
                )}
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => setAddModalOpen(true)}
            onMouseEnter={() => {
              sfx.playHover();
              setHoveredIntent({ kind: 'add_btn' });
            }}
            onMouseLeave={() => setHoveredIntent(null)}
            style={{
              backgroundColor: comp.accent,
              color: comp.ctaText,
              boxShadow: `0 0 24px ${comp.accent}44`,
            }}
            className="clip-chamfer-sm flex h-11 w-full items-center justify-center gap-2 font-display text-xs font-extrabold tracking-wider transition hover:brightness-110 active:scale-[0.985] cursor-pointer"
          >
            {accounts.length === 0 ? (
              <>
                <Sparkles className="h-4 w-4" />
                <span>ДОБАВИТЬ ПЕРВЫЙ СЛОТ</span>
              </>
            ) : (
              <>
                <Flame className="h-4 w-4" />
                <span>ДОБАВИТЬ ЗАПАСНОЙ СЛОТ</span>
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
};
