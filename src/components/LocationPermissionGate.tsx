import { MapPin, Navigation, X } from 'lucide-react';
import { useState } from 'react';
import type { AppMode, GpsStatus } from '../types';

export function LocationPermissionGate({
  appMode,
  status,
  permission,
  onRequest,
}: {
  appMode: AppMode;
  status: GpsStatus;
  permission: string;
  onRequest: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (status === 'live' || dismissed) return null;
  if (permission === 'granted' && status === 'locating') return null;
  const fr = appMode !== 'espana';
  const denied = permission === 'denied';
  return (
    <div className="absolute inset-x-3 bottom-24 z-[950] rounded-3xl bg-neutral-950 p-4 text-white shadow-2xl ring-1 ring-white/15">
      <button
        type="button"
        aria-label={fr ? 'Fermer' : 'Cerrar'}
        onClick={() => setDismissed(true)}
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-8">
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00A651]">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/40" />
          <MapPin className="relative h-6 w-6" />
        </span>
        <div>
          <p className="text-base font-extrabold">
            {fr ? 'Active ta localisation' : 'Activa tu ubicación'}
          </p>
          <p className="mt-1 text-sm leading-snug text-white/75">
            {denied
              ? fr
                ? 'La localisation est bloquée. Autorise-la dans les réglages de ton téléphone pour Bamada, puis réessaie.'
                : 'La ubicación está bloqueada. Permítela en los ajustes de tu teléfono para Bamada y vuelve a intentarlo.'
              : fr
                ? 'Bamada utilise ta position pour te montrer les chauffeurs près de toi et fixer ton point de départ.'
                : 'Bamada usa tu posición para mostrarte los chóferes cercanos y fijar tu punto de recogida.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRequest}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] py-3.5 text-base font-extrabold text-white active:scale-[0.98]"
      >
        <Navigation className="h-5 w-5" />
        {fr ? 'Partager ma position' : 'Compartir mi ubicación'}
      </button>
    </div>
  );
}
