import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import { Flame, Sparkles, Zap } from 'lucide-react';
import type { AccountProfile, ErisMood } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import { computeErisMood, ERIS_MOOD_META, getErisDialogue } from '../data/erisDialogues';

import erisIdle from '../assets/eris/eris_idle.png';
import erisHyped from '../assets/eris/eris_hyped.png';
import erisTease from '../assets/eris/eris_tease.png';
import erisBurned from '../assets/eris/eris_burned.png';
import erisScanning from '../assets/eris/eris_scanning.png';
import erisWelcome from '../assets/eris/eris_welcome.png';

const SPRITE_MAP: Record<ErisMood, string> = {
  idle: erisIdle,
  hyped: erisHyped,
  tease: erisTease,
  burned: erisBurned,
  scanning: erisScanning,
  welcome: erisWelcome,
};

interface SparkParticle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
}

interface ErisStageProps {
  activeAccount: AccountProfile | null;
}

export const ErisStage: React.FC<ErisStageProps> = ({ activeAccount }) => {
  const {
    initialized,
    accounts,
    isRefreshingAll,
    refreshingIds,
    justSwitchedUntil,
    erisClickCount,
    switchingId,
    settings,
    pokeEris,
    smartSwitch,
    setAddModalOpen,
  } = useManagerStore();

  const stageRef = useRef<HTMLDivElement>(null);
  const [sparks, setSparks] = useState<SparkParticle[]>([]);

  // Preload all 6 Eris sprites once for zero-flicker mood transitions
  useEffect(() => {
    Object.values(SPRITE_MAP).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // 2.5D subtle cursor parallax
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const charX = useSpring(rawX, { stiffness: 120, damping: 20 });
  const charY = useSpring(rawY, { stiffness: 120, damping: 20 });
  const bgX = useSpring(useMotionValue(0), { stiffness: 80, damping: 24 });

  const isAnyRefreshing = isRefreshingAll || Object.keys(refreshingIds).length > 0;
  const justSwitched = justSwitchedUntil > Date.now();

  const ctx = useMemo(
    () => ({
      accounts,
      activeAccount,
      isRefreshing: isAnyRefreshing,
      justSwitched,
    }),
    [accounts, activeAccount, isAnyRefreshing, justSwitched]
  );

  const mood: ErisMood = initialized ? computeErisMood(ctx) : 'idle';
  const moodMeta = ERIS_MOOD_META[mood];
  const dialogue = getErisDialogue(mood, ctx, erisClickCount);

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

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (settings.reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rawX.set(nx * -18);
    rawY.set(ny * -10);
    bgX.set(nx * 24);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
    bgX.set(0);
  };

  const handlePoke = (e: React.MouseEvent<HTMLDivElement>) => {
    pokeEris();
    if (settings.reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const batch = Array.from({ length: 7 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.4;
      const dist = 34 + Math.random() * 32;
      return {
        id: Date.now() + i + Math.random(),
        x,
        y,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        color: i % 2 === 0 ? '#FF2A5F' : '#C8FF2E',
      };
    });
    setSparks((prev) => [...prev.slice(-14), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setSparks((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 600);
  };

  return (
    <aside
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex h-full w-[370px] shrink-0 flex-col justify-between overflow-hidden border-l border-[#222233] bg-[#0B0B12]"
    >
      {/* Back diagonal glow & ambient mood aura */}
      <div
        className="animate-aura pointer-events-none absolute -right-16 top-16 h-80 w-80 rounded-full blur-[90px]"
        style={{ backgroundColor: `${moodMeta.color}33` }}
      />
      <div className="pointer-events-none absolute -left-20 bottom-20 h-64 w-64 rounded-full bg-[#FF2A5F]/15 blur-[80px]" />

      {/* Giant kinetic typography backdrop */}
      <motion.div
        style={{ x: bgX }}
        className="pointer-events-none absolute inset-x-0 top-14 select-none overflow-hidden px-4"
      >
        <div className="font-display text-[68px] font-black leading-[0.86] tracking-tighter text-white/[0.045]">
          ERIS
        </div>
        <div className="mt-1 font-display text-[40px] font-black leading-[0.9] tracking-tighter text-[#FF2A5F]/[0.07]">
          0xFF // 09
        </div>
      </motion.div>

      {/* Top HUD Header */}
      <div className="relative z-20 flex items-center justify-between px-5 pt-4">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: moodMeta.color,
              boxShadow: `0 0 10px ${moodMeta.color}`,
            }}
          />
          <span className="font-mono-tech text-[10px] font-bold tracking-[0.2em] text-[#B8B8D4]">
            {moodMeta.tag}
          </span>
        </div>

        <span className="rounded-xs border border-[#28283C] bg-[#141420]/90 px-2 py-0.5 font-mono-tech text-[10px] text-[#FF5C85]">
          UNIT // ERIS
        </span>
      </div>

      {/* Center: Interactive Character Canvas */}
      <div
        onClick={handlePoke}
        title="Кликни по Эрис"
        className="relative z-10 flex flex-1 cursor-pointer items-end justify-center overflow-hidden px-3"
      >
        {/* Diagonal stylized plate behind Eris */}
        <div
          className="pointer-events-none absolute bottom-10 left-1/2 h-[72%] w-[78%] -translate-x-1/2 -skew-x-6 border border-white/[0.07] bg-gradient-to-b from-white/[0.03] to-transparent"
          style={{
            boxShadow: `inset 0 1px 0 ${moodMeta.color}44`,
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

        {/* Character Sprite with smooth mood crossfade + poke spring */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mood}
            style={{ x: charX, y: charY }}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            whileTap={{ scale: 0.975, y: 4 }}
            className="relative flex h-full w-full items-end justify-center pt-2"
          >
            <img
              src={SPRITE_MAP[mood]}
              alt="Эрис — оператор GPT Manager"
              draggable={false}
              className="h-full max-h-[530px] w-auto select-none object-contain object-bottom drop-shadow-[0_18px_36px_rgba(0,0,0,0.8)]"
            />
          </motion.div>
        </AnimatePresence>

        {/* Subtle bottom fade so she merges cleanly into the HUD deck */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0B0B12] via-[#0B0B12]/55 to-transparent" />
      </div>

      {/* Bottom HUD Deck: Dialogue Bubble + Telemetry + Big Switch CTA */}
      <div className="relative z-20 flex flex-col gap-3 px-4 pb-4">
        {/* Dialogue Box */}
        <motion.div
          key={`${mood}-${erisClickCount}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handlePoke}
          className="clip-chamfer-sm relative cursor-pointer border border-[#2C2C42] bg-[#13131E]/95 p-3.5 backdrop-blur-md"
        >
          <div className="mb-1 flex items-center justify-between">
            <span className="font-display text-[11px] font-extrabold tracking-wider text-[#FF2A5F]">
              ЭРИС
            </span>
            <span className="font-mono-tech text-[9px] text-[#6B6B87]">нажми для реплики</span>
          </div>
          <p className="text-xs leading-relaxed text-[#E9E9F5]">{dialogue}</p>
        </motion.div>

        {/* Mini Fleet Telemetry */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xs border border-[#222234] bg-[#11111A] px-2.5 py-2 text-center">
            <div className="font-mono-tech text-[9px] text-[#7A7A96]">СЛОТОВ</div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-white">
              {accounts.length}
            </div>
          </div>
          <div className="rounded-xs border border-[#222234] bg-[#11111A] px-2.5 py-2 text-center">
            <div className="font-mono-tech text-[9px] text-[#7A7A96]">ЖИВЫХ</div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-[#C8FF2E]">
              {readySlots}
            </div>
          </div>
          <div className="rounded-xs border border-[#222234] bg-[#11111A] px-2.5 py-2 text-center">
            <div className="font-mono-tech text-[9px] text-[#7A7A96]">СР. 5Ч</div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-[#FFB800]">
              {avgPrimary != null ? `${avgPrimary}%` : '—'}
            </div>
          </div>
        </div>

        {/* Primary Action CTA */}
        {accounts.length > 1 ? (
          <button
            onClick={() => void smartSwitch()}
            disabled={switchingId !== null}
            className="clip-chamfer-sm group relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden bg-[#FF2A5F] font-display text-xs font-extrabold tracking-wider text-white shadow-[0_0_28px_rgba(255,42,95,0.42)] transition hover:bg-[#ff4070] active:scale-[0.985] disabled:opacity-50 cursor-pointer"
          >
            <Zap className="h-4 w-4 fill-white transition-transform group-hover:rotate-12" />
            <span>{switchingId ? 'ПЕРЕКЛЮЧАЮ...' : 'КИНУТЬ ЛУЧШИЙ СЛОТ'}</span>
          </button>
        ) : (
          <button
            onClick={() => setAddModalOpen(true)}
            className="clip-chamfer-sm flex h-11 w-full items-center justify-center gap-2 bg-[#C8FF2E] font-display text-xs font-extrabold tracking-wider text-[#09090D] shadow-[0_0_24px_rgba(200,255,46,0.3)] transition hover:bg-[#d7ff61] active:scale-[0.985] cursor-pointer"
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
