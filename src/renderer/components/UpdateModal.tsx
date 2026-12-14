import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpCircle,
  Download,
  ExternalLink,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';
import { COMPANIONS } from '../data/companions';
import { sfx } from '../utils/sound';

function formatMb(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdateModal: React.FC = () => {
  const {
    updateModalOpen,
    availableUpdate,
    updateProgress,
    settings,
    setUpdateModalOpen,
    startUpdateDownload,
    cancelUpdateDownload,
  } = useManagerStore();

  const comp = COMPANIONS[settings.companion];
  const isBusy =
    updateProgress.state === 'downloading' ||
    updateProgress.state === 'verifying' ||
    updateProgress.state === 'applying';

  if (!availableUpdate) return null;

  const isPortableFlow = Boolean(availableUpdate.isPortable && availableUpdate.portableUrl);
  const targetSize = isPortableFlow
    ? availableUpdate.portableSize
    : availableUpdate.setupSize || availableUpdate.portableSize;
  const hasDirectBinary = Boolean(availableUpdate.portableUrl || availableUpdate.setupUrl);

  const companionLine =
    updateProgress.state === 'downloading'
      ? settings.companion === 'seren'
        ? `Качаю свежую сборку (${updateProgress.percent}%). Сейф с аккаунтами не трону.`
        : `Тяну билд с GitHub на полной скорости — уже ${updateProgress.percent}%!`
      : updateProgress.state === 'applying'
      ? settings.companion === 'seren'
        ? 'Файл проверен. Сейчас аккуратно перезапущу пульт.'
        : 'Готово! Подменяю билд и перезапускаюсь — не моргай!'
      : settings.companion === 'seren'
      ? 'Все твои слоты в сейфе останутся на месте. Могу скачать и обновить пульт сама.'
      : 'Заберу свежий билд с GitHub и сама обновлю программу — даже браузер открывать не надо!';

  const handleClose = () => {
    if (updateProgress.state === 'applying') return;
    if (updateProgress.state === 'downloading') {
      void cancelUpdateDownload();
    }
    setUpdateModalOpen(false);
  };

  return (
    <AnimatePresence>
      {updateModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="clip-chamfer relative flex w-full max-w-[700px] overflow-hidden border border-[#303048] bg-[#101018] shadow-[0_24px_70px_rgba(0,0,0,0.85)]"
          >
            {/* Top accent hairline */}
            <div
              className="absolute inset-x-0 top-0 h-[2px]"
              style={{
                background: `linear-gradient(90deg, ${comp.accent} 0%, ${comp.accent}44 58%, transparent 100%)`,
              }}
            />

            {/* Left: Companion visual column */}
            <div className="relative hidden w-56 shrink-0 flex-col justify-between overflow-hidden border-r border-[#222234] bg-[#0B0B12] sm:flex">
              <div
                className="pointer-events-none absolute -left-10 top-10 h-56 w-56 rounded-full blur-[70px]"
                style={{ backgroundColor: comp.bgTint }}
              />
              <div className="relative z-10 px-4 pt-4">
                <div
                  className="font-mono-tech text-[9px] font-bold tracking-[0.2em]"
                  style={{ color: comp.accent }}
                >
                  {comp.enName} // UPDATER
                </div>
              </div>

              <div className="relative z-10 flex flex-1 items-end justify-center px-1 pt-2">
                <img
                  src={isBusy ? comp.sprites.scanning : comp.sprites.hyped}
                  alt={comp.name}
                  draggable={false}
                  className="max-h-[290px] w-auto object-contain object-bottom drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
                />
              </div>

              <div className="relative z-10 border-t border-[#1E1E2E] bg-[#0E0E16]/95 p-3">
                <div
                  className="font-display text-[10px] font-extrabold tracking-wider"
                  style={{ color: comp.accent }}
                >
                  {comp.name.toUpperCase()}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#D8D8EC]">{companionLine}</p>
              </div>
            </div>

            {/* Right: Release details & download progress */}
            <div className="flex flex-1 flex-col p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div
                    className="flex items-center gap-2 font-mono-tech text-[11px] font-bold tracking-[0.2em]"
                    style={{ color: comp.accent }}
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                    GITHUB RELEASE // NEW BUILD
                  </div>
                  <h2 className="mt-1 flex items-center gap-2 font-display text-lg font-extrabold text-white">
                    <span className="text-[#9298B4]">v{availableUpdate.currentVersion}</span>
                    <ArrowRight className="h-4 w-4" style={{ color: comp.accent }} />
                    <span className="text-white">v{availableUpdate.latestVersion}</span>
                  </h2>
                </div>

                <button
                  onClick={handleClose}
                  disabled={updateProgress.state === 'applying'}
                  className="flex h-8 w-8 items-center justify-center rounded-xs border border-[#28283D] bg-[#181826] text-[#9A9AB5] transition hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Build mode & size strip */}
              <div className="mt-3 flex flex-wrap items-center gap-2 font-mono-tech text-[10px]">
                <span className="rounded-xs border border-[#2C2C44] bg-[#151522] px-2 py-0.5 text-[#D8D8EC]">
                  {isPortableFlow ? 'PORTABLE · автозамена .exe' : 'SETUP · запуск установщика'}
                </span>
                {targetSize && (
                  <span className="rounded-xs border border-[#2C2C44] bg-[#151522] px-2 py-0.5 text-[#9A9AB5]">
                    {formatMb(targetSize)}
                  </span>
                )}
              </div>

              {/* Changelog preview */}
              {availableUpdate.releaseNotes && (
                <div className="mt-4 max-h-40 overflow-y-auto rounded-xs border border-[#242438] bg-[#0B0B12] p-3 text-xs leading-relaxed text-[#CFCFE3] whitespace-pre-line">
                  {availableUpdate.releaseNotes}
                </div>
              )}

              {/* Live download progress */}
              {isBusy && (
                <div className="mt-4 rounded-xs border border-[#2A2A42] bg-[#13131F] p-3">
                  <div className="flex items-center justify-between font-mono-tech text-[11px]">
                    <span className="flex items-center gap-2 text-white">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: comp.accent }} />
                      {updateProgress.state === 'downloading'
                        ? 'Скачивание сборки...'
                        : updateProgress.state === 'verifying'
                        ? 'Проверка целостности файла...'
                        : updateProgress.message || 'Применяю обновление...'}
                    </span>
                    <span className="font-bold" style={{ color: comp.accent }}>
                      {updateProgress.percent}%
                    </span>
                  </div>

                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-xs bg-[#09090F]">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${Math.max(4, updateProgress.percent)}%`,
                        background: `linear-gradient(90deg, ${comp.accent}CC 0%, ${comp.accent} 100%)`,
                      }}
                    />
                  </div>

                  {updateProgress.totalBytes > 0 && (
                    <div className="mt-1.5 flex justify-between font-mono-tech text-[10px] text-[#8E8EAA]">
                      <span>
                        {formatMb(updateProgress.receivedBytes)} / {formatMb(updateProgress.totalBytes)}
                      </span>
                      <span>GitHub Releases CDN</span>
                    </div>
                  )}
                </div>
              )}

              {updateProgress.state === 'error' && updateProgress.message && (
                <div className="mt-3 rounded-xs border border-[#FF3B6B]/45 bg-[#FF3B6B]/10 px-3 py-2 font-mono-tech text-[11px] text-[#FF8AA8]">
                  ⚠ {updateProgress.message}
                </div>
              )}

              {/* Vault safety note */}
              <div className="mt-4 flex items-center gap-2 text-xs text-[#9AA0BA]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" />
                <span>Все аккаунты и токены в %APPDATA%\GPT-Manager сохраняются автоматически.</span>
              </div>

              {/* Actions */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  onClick={() => {
                    sfx.playClick();
                    void window.gptManager.openExternal(availableUpdate.releaseUrl);
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-xs border border-[#2C2C44] bg-[#161624] px-3 text-xs font-medium text-[#C8C8DF] transition hover:border-[#424260] hover:text-white cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Открыть на GitHub
                </button>

                <div className="flex items-center gap-2">
                  {updateProgress.state === 'downloading' ? (
                    <button
                      onClick={() => void cancelUpdateDownload()}
                      className="h-9 rounded-xs border border-[#FF3B6B]/50 bg-[#FF3B6B]/15 px-3.5 text-xs font-semibold text-[#FF7E9E] transition hover:bg-[#FF3B6B] hover:text-white cursor-pointer"
                    >
                      Отменить
                    </button>
                  ) : (
                    hasDirectBinary && (
                      <button
                        onClick={() => void startUpdateDownload()}
                        disabled={isBusy}
                        style={{
                          backgroundColor: comp.accent,
                          color: comp.ctaText,
                          boxShadow: `0 0 22px ${comp.accent}55`,
                        }}
                        className="clip-chamfer-sm flex h-9 items-center gap-2 px-4 font-display text-[11px] font-extrabold tracking-wide transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {isPortableFlow ? 'СКАЧАТЬ И ПЕРЕЗАПУСТИТЬ' : 'СКАЧАТЬ И УСТАНОВИТЬ'}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
