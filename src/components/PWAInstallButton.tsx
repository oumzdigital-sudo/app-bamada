import { Download, Share, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import type { ModeTranslations } from '../config';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { logButtonAction } from '../utils/alerts';

export function PWAInstallButton({
  t,
  compact = false,
}: {
  t: ModeTranslations;
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          logButtonAction('Instalar PWA');
          void install();
        }}
        className={
          compact
            ? 'flex h-11 items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 text-sm font-bold text-white shadow-md whitespace-nowrap shrink-0 active:scale-95'
            : 'flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-neutral-950 px-5 text-base font-bold text-white transition-transform active:scale-[0.98]'
        }
      >
        <Download className="h-5 w-5 text-[#FCD116]" />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            logButtonAction('Mostrar guía iOS');
            setShowIOSGuide(true);
          }}
          className={
            compact
              ? 'flex h-11 items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 text-sm font-bold text-white shadow-md whitespace-nowrap shrink-0 active:scale-95'
              : 'flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-neutral-950 px-5 text-base font-bold text-white transition-transform active:scale-[0.98]'
          }
        >
          <Share className="h-5 w-5 text-[#FCD116]" />
          <span>{t.installIos}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-[400px] rounded-3xl bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-extrabold text-neutral-950">
                  {t.iosGuideTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Cerrar guía iOS');
                    setShowIOSGuide(false);
                  }}
                  aria-label={t.close}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-base text-neutral-700">
                {t.iosSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Entendido guía iOS');
                  setShowIOSGuide(false);
                }}
                className="mt-6 h-14 w-full rounded-2xl bg-[#00A651] text-base font-bold text-white"
              >
                {t.gotIt}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({ label }: { label: string }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="pt-safe absolute inset-x-4 top-2 z-[950] flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white shadow-2xl ring-2 ring-white/25">
      <WifiOff className="h-5 w-5 shrink-0" />
      <span>{label}</span>
    </div>
  );
}
