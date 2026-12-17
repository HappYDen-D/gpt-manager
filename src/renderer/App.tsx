import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Layers, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useManagerStore } from './store/useManagerStore';
import { COMPANIONS } from './data/companions';
import { TitleBar } from './components/TitleBar';
import { ActiveSlotBanner } from './components/ActiveSlotBanner';
import { AccountCard } from './components/AccountCard';
import { FleetAnalytics } from './components/FleetAnalytics';
import { CompanionStage } from './components/CompanionStage';
import { AddAccountModal } from './components/AddAccountModal';
import { UpdateModal } from './components/UpdateModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SwitchCutIn } from './components/SwitchCutIn';
import { ToastStack } from './components/ToastStack';
import { sfx } from './utils/sound';

export const App: React.FC = () => {
  const {
    initialized,
    accounts,
    activeAccountId,
    cliActiveAccountId,
    activeTab,
    settings,
    searchQuery,
    sortBy,
    shortcutRegistered,
    addModalOpen,
    settingsOpen,
    updateModalOpen,
    init,
    setActiveTab,
    setSearchQuery,
    setSortBy,
    setAddModalOpen,
    setSettingsOpen,
    setUpdateModalOpen,
    setHoveredIntent,
    refreshAll,
  } = useManagerStore();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const searchInputRef = useRef<HTMLInputElement>(null);
  const comp = COMPANIONS[settings.companion];

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void init().then((fn) => {
      cleanup = fn;
    });
    const tick = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      clearInterval(tick);
      cleanup?.();
    };
  }, [init]);

  // In-app tactical keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.key === 'Escape') {
        if (addModalOpen) setAddModalOpen(false);
        if (settingsOpen) setSettingsOpen(false);
        if (updateModalOpen) setUpdateModalOpen(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        void refreshAll();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setAddModalOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('slots');
        setTimeout(() => searchInputRef.current?.focus(), 30);
      } else if (!inInput && e.key === '/') {
        e.preventDefault();
        setActiveTab('slots');
        setTimeout(() => searchInputRef.current?.focus(), 30);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addModalOpen, settingsOpen, updateModalOpen, refreshAll, setAddModalOpen, setSettingsOpen, setUpdateModalOpen, setActiveTab]);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) ?? null,
    [accounts, activeAccountId]
  );

  const cliAccount = useMemo(
    () => accounts.find((a) => a.id === cliActiveAccountId) ?? null,
    [accounts, cliActiveAccountId]
  );

  const activePrimaryRem = activeAccount?.quota?.primary?.remainingPercent ?? null;
  const isSearching = searchQuery.trim().length > 0;

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? accounts.filter(
          (a) =>
            a.label.toLowerCase().includes(q) ||
            a.email.toLowerCase().includes(q) ||
            a.note.toLowerCase().includes(q) ||
            a.planType.toLowerCase().includes(q)
        )
      : accounts.filter((a) => a.id !== activeAccountId);

    list.sort((a, b) => {
      if (a.id === activeAccountId) return -1;
      if (b.id === activeAccountId) return 1;
      if (settings.cliSplitEnabled) {
        if (a.id === cliActiveAccountId) return -1;
        if (b.id === cliActiveAccountId) return 1;
      }
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;

      if (sortBy === 'label') return a.label.localeCompare(b.label, 'ru');
      if (sortBy === 'expiring') {
        const aExp = a.subscriptionUntil ? Date.parse(a.subscriptionUntil) : Number.POSITIVE_INFINITY;
        const bExp = b.subscriptionUntil ? Date.parse(b.subscriptionUntil) : Number.POSITIVE_INFINITY;
        const aVal = Number.isFinite(aExp) ? aExp : Number.POSITIVE_INFINITY;
        const bVal = Number.isFinite(bExp) ? bExp : Number.POSITIVE_INFINITY;
        if (aVal !== bVal) return aVal - bVal;
      }

      const ap = a.quota?.primary?.remainingPercent ?? -1;
      const bp = b.quota?.primary?.remainingPercent ?? -1;
      const as = a.quota?.secondary?.remainingPercent ?? -1;
      const bs = b.quota?.secondary?.remainingPercent ?? -1;

      if (sortBy === 'primary') return bp - ap;
      if (sortBy === 'secondary') return bs - as;

      const aMin = ap >= 0 && as >= 0 ? Math.min(ap, as) : Math.max(ap, as);
      const bMin = bp >= 0 && bs >= 0 ? Math.min(bp, bs) : Math.max(bp, bs);
      if (bMin !== aMin) return bMin - aMin;
      return bp - ap;
    });

    return list;
  }, [accounts, activeAccountId, cliActiveAccountId, settings.cliSplitEnabled, searchQuery, sortBy]);

  const reserveCount = activeAccount ? Math.max(0, accounts.length - 1) : accounts.length;
  const prettyShortcut = (settings.globalShortcut || '').replace('CommandOrControl', 'Ctrl');

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#090A0F] text-[#F5F6FA]"
      style={{
        backgroundImage: `radial-gradient(circle at 84% 18%, ${comp.bgTint}, transparent 42%), linear-gradient(to right, rgba(255, 255, 255, 0.022) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.022) 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 36px 36px, 36px 36px',
      }}
    >
      <TitleBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Main Left/Center Workspace */}
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto px-5 py-4">
          {/* Active Slot HERO Banner */}
          <ActiveSlotBanner account={activeAccount} cliAccount={cliAccount} nowMs={nowMs} />

          {/* Toolbar */}
          <div className="mt-4 flex shrink-0 flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 rounded-xs border border-[#26283B] bg-[#11121C] p-1">
              {[
                {
                  id: 'slots' as const,
                  label: activeAccount && !isSearching ? 'РЕЗЕРВ' : 'СЛОТЫ',
                  count: activeAccount && !isSearching ? reserveCount : accounts.length,
                  icon: Layers,
                },
                { id: 'fleet' as const, label: 'ФЛОТ И ЛОГ', count: null, icon: Activity },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`relative flex items-center gap-1.5 rounded-xs px-3 py-1.5 font-display text-[11px] font-bold tracking-wider transition cursor-pointer ${
                      active ? 'text-white' : 'text-[#9297B2] hover:text-[#E2E6F5]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mainTabPill"
                        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                        className="absolute inset-0 rounded-xs bg-[#1C1E2E]"
                        style={{ boxShadow: `inset 0 0 0 1px ${comp.accent}66` }}
                      />
                    )}
                    <Icon
                      className="relative z-10 h-3.5 w-3.5"
                      style={active ? { color: comp.accent } : undefined}
                    />
                    <span className="relative z-10">{t.label}</span>
                    {t.count != null && (
                      <span
                        className="relative z-10 font-mono-tech text-[11px]"
                        style={{ color: active ? comp.accent : '#8E94AE' }}
                      >
                        [{t.count}]
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'slots' && (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#868CA8]" />
                    <input
                      ref={searchInputRef}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Поиск (Ctrl+K)..."
                      className="h-9 w-40 rounded-xs border border-[#282A3F] bg-[#12131E] pl-8 pr-2.5 text-xs text-white placeholder-[#8288A4] outline-none transition focus:w-48 focus:border-white/35"
                    />
                  </div>

                  <div className="flex h-9 items-center gap-1.5 rounded-xs border border-[#282A3F] bg-[#12131E] px-2.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#868CA8]" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="bg-transparent font-mono-tech text-xs text-[#D8DCED] outline-none cursor-pointer"
                    >
                      <option value="smart" className="bg-[#12131E]">Лучший запас</option>
                      <option value="primary" className="bg-[#12131E]">По 5ч окну</option>
                      <option value="secondary" className="bg-[#12131E]">По 7д лимиту</option>
                      <option value="expiring" className="bg-[#12131E]">Скоро истекут</option>
                      <option value="label" className="bg-[#12131E]">По имени</option>
                    </select>
                  </div>
                </>
              )}

              <button
                onClick={() => setAddModalOpen(true)}
                onMouseEnter={() => {
                  sfx.playHover();
                  setHoveredIntent({ kind: 'add_btn' });
                }}
                onMouseLeave={() => setHoveredIntent(null)}
                className="clip-chamfer-sm flex h-9 items-center gap-1.5 border border-white/18 bg-white/[0.08] px-3.5 font-display text-[11px] font-bold text-white transition hover:border-white/35 hover:bg-white/[0.15] active:scale-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                ДОБАВИТЬ
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <AnimatePresence mode="wait">
            {activeTab === 'fleet' ? (
              <FleetAnalytics key="fleet" nowMs={nowMs} />
            ) : !initialized ? (
              <div key="skeleton" className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-44 animate-pulse rounded-xs border border-[#222234] bg-[#12121B]/70"
                  />
                ))}
              </div>
            ) : filteredAccounts.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xs border border-dashed border-[#2C2F46] bg-[#10111A]/65 p-8 text-center"
              >
                <img
                  src={comp.sprites.welcome}
                  alt={comp.name}
                  className="h-36 w-auto object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.75)]"
                />
                <div
                  className="mt-2 font-mono-tech text-[11px] tracking-[0.2em]"
                  style={{ color: comp.accent }}
                >
                  {isSearching ? 'NO MATCHES' : accounts.length === 0 ? 'EMPTY SWITCHBOARD' : 'RESERVE POOL EMPTY'}
                </div>
                <div className="mt-1 font-display text-base font-bold text-white">
                  {isSearching
                    ? 'Ничего не найдено по фильтру'
                    : accounts.length === 0
                    ? 'Добавь свои аккаунты ChatGPT'
                    : 'Добавь запасной аккаунт для свитча'}
                </div>
                <p className="mt-1.5 max-w-md text-[13px] text-[#9FA5BF]">
                  {isSearching
                    ? 'Попробуй очистить строку поиска.'
                    : accounts.length === 0
                    ? 'После добавления ты сможешь отслеживать 5ч и 7д лимиты на каждом слоте и переключать Codex одним кликом.'
                    : 'Основной слот уже закреплён сверху. Закинь ещё один аккаунт — и сможешь мгновенно переключаться, когда 5ч окно закончится.'}
                </p>
                {!isSearching && (
                  <button
                    onClick={() => setAddModalOpen(true)}
                    style={{ backgroundColor: comp.accent, color: comp.ctaText }}
                    className="clip-chamfer-sm mt-4 flex items-center gap-2 px-5 py-2.5 font-display text-xs font-extrabold transition hover:brightness-110 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    {accounts.length === 0 ? 'ПОДКЛЮЧИТЬ АККАУНТ' : 'ДОБАВИТЬ ЗАПАСНОЙ СЛОТ'}
                  </button>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="grid"
                layout
                className="mt-4 grid grid-cols-1 gap-4 pb-5 xl:grid-cols-2"
              >
                <AnimatePresence mode="popLayout">
                  {filteredAccounts.map((acc) => (
                    <AccountCard
                      key={acc.id}
                      account={acc}
                      isActive={acc.id === activeAccountId}
                      isCliActive={Boolean(settings.cliSplitEnabled && acc.id === cliActiveAccountId)}
                      activePrimaryRem={activePrimaryRem}
                      nowMs={nowMs}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Right Showcase Stage: SEREN ⇄ MIRA */}
        {!settings.compactMode && <CompanionStage activeAccount={activeAccount} />}
      </div>

      {/* Bottom Tactical Status Footer */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[#1F2132] bg-[#0B0C12] px-4 font-mono-tech text-[11px] text-[#8E94AE]">
        <div className="flex items-center gap-4">
          <span>
            <strong className="text-[#CBD0E4]">Ctrl+R</strong> обновить
          </span>
          <span>
            <strong className="text-[#CBD0E4]">Ctrl+N</strong> добавить
          </span>
          <span>
            <strong className="text-[#CBD0E4]">Ctrl+K</strong> поиск
          </span>
        </div>
        <div className="flex items-center gap-4">
          {prettyShortcut && (
            <span>
              Авто-свитч:{' '}
              <strong style={{ color: shortcutRegistered ? comp.accent : '#FB7185' }}>
                {prettyShortcut}
              </strong>
            </span>
          )}
          <span className="text-[#787E99]">v2.4.0</span>
        </div>
      </footer>

      {/* Overlays */}
      <AddAccountModal />
      <UpdateModal />
      <SettingsDrawer />
      <SwitchCutIn />
      <ToastStack />
    </div>
  );
};
