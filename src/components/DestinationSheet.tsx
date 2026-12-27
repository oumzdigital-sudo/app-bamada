import {
  Building2,
  ChevronRight,
  Compass,
  Crosshair,
  Home,
  Landmark,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  Plane,
  Search,
  ShoppingBag,
  Store,
  Sun,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CANARY_ISLAND_CONFIGS, type AppModeConfig } from '../config';
import { formatDistance, haversineKm } from '../data/locations';
import type { CanaryIsland, LandmarkIconName, LatLngPoint, Neighborhood } from '../types';
import { logButtonAction } from '../utils/alerts';

interface DestinationSheetProps {
  mode: 'pickup' | 'dropoff';
  config: AppModeConfig;
  referencePoint: { lat: number; lng: number };
  onSelect: (point: LatLngPoint) => void;
  onUseGps?: () => void;
  onPickOnMap?: () => void;
  onClose: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface RemotePlaceResult {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
}

function LandmarkIcon({ name }: { name: LandmarkIconName }) {
  const cls = 'h-6 w-6';
  switch (name) {
    case 'building':
      return <Building2 className={cls} />;
    case 'landmark':
      return <Landmark className={cls} />;
    case 'shopping':
      return <ShoppingBag className={cls} />;
    case 'trees':
      return <Trees className={cls} />;
    case 'plane':
      return <Plane className={cls} />;
    case 'home':
      return <Home className={cls} />;
    case 'compass':
      return <Compass className={cls} />;
    case 'waves':
      return <Waves className={cls} />;
    case 'sun':
      return <Sun className={cls} />;
    case 'store':
      return <Store className={cls} />;
    case 'navigation':
    default:
      return <Navigation className={cls} />;
  }
}

export function DestinationSheet({
  mode,
  config,
  referencePoint,
  onSelect,
  onUseGps,
  onPickOnMap,
  onClose,
}: DestinationSheetProps) {
  const { t, neighborhoods, cityLabel, speechLang, mapCenter, fallbackPickup } = config;
  const isEs = config.language === 'es';
  const [queryText, setQueryText] = useState('');
  const [remotePlaces, setRemotePlaces] = useState<RemotePlaceResult[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const items: Neighborhood[] = useMemo(() => {
    const cleaned = queryText.trim().toLowerCase();
    if (!cleaned) return neighborhoods;
    return neighborhoods.filter(
      (n) =>
        n.label.toLowerCase().includes(cleaned) ||
        n.subtitle.toLowerCase().includes(cleaned)
    );
  }, [neighborhoods, queryText]);

  // Live address / POI search via OpenStreetMap Nominatim scoped to the active city
  useEffect(() => {
    const trimmed = queryText.trim();
    if (trimmed.length < 3) {
      setRemotePlaces([]);
      setSearchingPlaces(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingPlaces(true);
      try {
        const islandCfg =
          config.mode === 'espana'
            ? CANARY_ISLAND_CONFIGS[cityLabel as CanaryIsland] ??
              CANARY_ISLAND_CONFIGS['Gran Canaria']
            : null;
        const viewbox = islandCfg ? islandCfg.viewbox : '-8.12,12.73,-7.86,12.52';
        const scopedQuery = islandCfg
          ? `${trimmed}, ${islandCfg.label}, Islas Canarias`
          : `${trimmed}, Bamako, Mali`;
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&viewbox=${viewbox}&bounded=1&accept-language=${config.language}&q=${encodeURIComponent(scopedQuery)}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
          setRemotePlaces([]);
          return;
        }
        const raw = (await res.json()) as Array<{
          place_id?: number | string;
          display_name?: string;
          name?: string;
          lat?: string;
          lon?: string;
        }>;
        const parsed: RemotePlaceResult[] = raw
          .map((item, idx) => {
            const lat = Number(item.lat);
            const lng = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const full = item.display_name || trimmed;
            const parts = full.split(',').map((s) => s.trim()).filter(Boolean);
            const label = (item.name || parts[0] || trimmed).slice(0, 80);
            const subtitle = parts.slice(1, 3).join(', ') || cityLabel;
            return {
              id: `nom-${item.place_id ?? idx}`,
              label,
              subtitle,
              lat,
              lng,
            };
          })
          .filter((x): x is RemotePlaceResult => x !== null);
        setRemotePlaces(parsed);
      } catch {
        // Offline or aborted: custom destination fallback remains available
      } finally {
        setSearchingPlaces(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [queryText, config.mode, config.language, cityLabel]);

  const buildCustomDestinationPoint = (labelText: string): LatLngPoint => {
    const clean = labelText.trim().slice(0, 120);
    const distFromCenter = haversineKm(
      referencePoint.lat,
      referencePoint.lng,
      mapCenter.lat,
      mapCenter.lng
    );
    const targetLat =
      distFromCenter < 0.35 ? referencePoint.lat + 0.014 : mapCenter.lat;
    const targetLng =
      distFromCenter < 0.35 ? referencePoint.lng - 0.012 : mapCenter.lng;
    return {
      lat: targetLat,
      lng: targetLng,
      label: clean,
      city: fallbackPickup.city,
    };
  };

  const handleEnterSubmit = () => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    if (items.length > 0) {
      const top = items[0];
      onSelect({
        lat: top.lat,
        lng: top.lng,
        label: top.label,
        city: top.city,
      });
      return;
    }
    if (remotePlaces.length > 0) {
      const topRemote = remotePlaces[0];
      onSelect({
        lat: topRemote.lat,
        lng: topRemote.lng,
        label: topRemote.label,
        city: fallbackPickup.city,
      });
      return;
    }
    if (trimmed.length >= 2) {
      onSelect(buildCustomDestinationPoint(trimmed));
    }
  };

  const toggleVoiceSearch = () => {
    setVoiceNotice(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNotice(t.voiceUnavailable);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = speechLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript ?? '';
        setQueryText(spoken);
        const lowered = spoken.toLowerCase();
        const match = neighborhoods.find((n) =>
          lowered.includes(n.label.toLowerCase())
        );
        if (match) {
          onSelect({
            lat: match.lat,
            lng: match.lng,
            label: match.label,
            city: match.city,
          });
        }
      };
      rec.onerror = () => {
        setVoiceNotice(t.voiceNotHeard);
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setVoiceNotice(t.voiceStartError);
      setIsListening(false);
    }
  };

  const trimmedQuery = queryText.trim();

  return (
    <div className="absolute inset-0 z-[700] flex flex-col bg-white">
      {/* Header */}
      <div className="pt-safe border-b border-neutral-200 px-4 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-neutral-950">
              {mode === 'dropoff' ? t.whereGoingTitle : t.pickupPointTitle}
            </h2>
            <p className="text-sm font-bold text-[#008A43]">{cityLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Cerrar selector (${mode})`);
              onClose();
            }}
            aria-label={t.close}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Search + big voice button */}
        <div className="mt-4 flex items-center gap-2.5">
          <div className="flex h-14 flex-1 items-center gap-3 rounded-2xl bg-neutral-100 px-4 focus-within:ring-2 focus-within:ring-[#00A651]">
            <Search className="h-5 w-5 shrink-0 text-neutral-500" />
            <input
              type="text"
              autoFocus
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleEnterSubmit();
                }
              }}
              placeholder={
                isEs
                  ? 'Buscar calle, lugar o barrio...'
                  : 'Chercher une rue, un lieu ou quartier...'
              }
              className="w-full bg-transparent text-base font-medium text-neutral-950 placeholder:text-neutral-500 focus:outline-none"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Limpiar búsqueda destino');
                  setQueryText('');
                }}
                aria-label={t.clearDestination}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200 text-neutral-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              logButtonAction('Buscar destino por voz');
              toggleVoiceSearch();
            }}
            aria-label={t.voiceListening}
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-bold transition-transform active:scale-95 ${
              isListening
                ? 'bg-[#00A651] text-white shadow-lg ring-4 ring-[#00A651]/25'
                : 'bg-neutral-950 text-[#FCD116]'
            }`}
          >
            {isListening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>
        </div>

        {isListening && (
          <p className="mt-2.5 text-base font-semibold text-[#00A651]">
            {t.voiceListening}
          </p>
        )}
        {voiceNotice && (
          <p className="mt-2.5 text-base font-medium text-amber-700">{voiceNotice}</p>
        )}
      </div>

      {/* Scrollable places & neighborhood buttons strictly matching active mode */}
      <div className="pb-safe flex-1 overflow-y-auto px-4 pb-8 pt-3">
        {mode === 'pickup' && onUseGps && (
          <button
            type="button"
            onClick={() => {
              logButtonAction('Elegir mi posición GPS como origen');
              onUseGps();
            }}
            className="mb-2 flex min-h-[64px] w-full items-center gap-4 rounded-2xl bg-blue-50 px-4 py-3 text-left transition-transform active:scale-[0.99]"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Crosshair className="h-6 w-6" />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-bold text-neutral-950">
                {t.myGpsTitle}
              </span>
              <span className="block text-base text-blue-700">
                {t.myGpsSubtitle}
              </span>
            </span>
            <ChevronRight className="h-5 w-5 text-blue-600" />
          </button>
        )}

        {mode === 'dropoff' && onPickOnMap && (
          <button
            type="button"
            onClick={() => {
              logButtonAction('Elegir destino en el mapa');
              onPickOnMap();
            }}
            className="mb-2 flex min-h-[64px] w-full items-center gap-4 rounded-2xl bg-emerald-50 px-4 py-3 text-left transition-transform active:scale-[0.99]"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#00A651] text-white">
              <MapPin className="h-6 w-6" />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-bold text-neutral-950">
                {t.pickOnMapTitle}
              </span>
              <span className="block text-base text-[#008A43]">
                {t.pickOnMapSubtitle}
              </span>
            </span>
            <ChevronRight className="h-5 w-5 text-[#00A651]" />
          </button>
        )}

        {/* Always-clickable custom destination option when user types anything */}
        {trimmedQuery.length >= 2 &&
          !items.some((i) => i.label.toLowerCase() === trimmedQuery.toLowerCase()) && (
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Elegir destino escrito: ${trimmedQuery}`);
              onSelect(buildCustomDestinationPoint(trimmedQuery));
            }}
            className="mb-2 flex min-h-[64px] w-full items-center gap-4 rounded-2xl border-2 border-[#00A651] bg-emerald-50/60 px-4 py-3 text-left transition-transform active:scale-[0.99]"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral-950 text-[#FCD116]">
              <Navigation className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-lg font-extrabold text-neutral-950">
                {isEs
                  ? `Usar destino: «${trimmedQuery}»`
                  : `Utiliser : «${trimmedQuery}»`}
              </span>
              <span className="block text-sm font-semibold text-[#008A43]">
                {cityLabel}
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#00A651]" />
          </button>
        )}

        {searchingPlaces && (
          <div className="flex items-center gap-2 px-1 py-2 text-sm font-semibold text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#00A651]" />
            <span>{isEs ? 'Buscando direcciones...' : 'Recherche d’adresses...'}</span>
          </div>
        )}

        {remotePlaces.length > 0 && (
          <div className="mb-2 divide-y divide-neutral-100 rounded-2xl border border-neutral-200 px-3">
            {remotePlaces.map((place) => {
              const dist = haversineKm(
                referencePoint.lat,
                referencePoint.lng,
                place.lat,
                place.lng
              );
              const showDist = dist <= 120;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => {
                    logButtonAction(`Elegir dirección (${mode}): ${place.label}`);
                    onSelect({
                      lat: place.lat,
                      lng: place.lng,
                      label: place.label,
                      city: fallbackPickup.city,
                    });
                  }}
                  className="flex min-h-[64px] w-full items-center gap-3.5 py-2.5 text-left transition-colors active:bg-neutral-100"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#008A43]">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold text-neutral-950">
                      {place.label}
                    </span>
                    <span className="block truncate text-sm text-neutral-500">
                      {place.subtitle}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-neutral-600">
                    {showDist ? formatDistance(dist) : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="divide-y divide-neutral-100">
          {items.map((place) => {
            const dist = haversineKm(
              referencePoint.lat,
              referencePoint.lng,
              place.lat,
              place.lng
            );
            const showDist = dist <= 120;
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  logButtonAction(`Elegir barrio (${mode}): ${place.label}`);
                  onSelect({
                    lat: place.lat,
                    lng: place.lng,
                    label: place.label,
                    city: place.city,
                  });
                }}
                className="flex min-h-[68px] w-full items-center gap-4 py-3 text-left transition-colors active:bg-neutral-100"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900">
                  <LandmarkIcon name={place.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-bold text-neutral-950">
                    {place.label}
                  </span>
                  <span className="block truncate text-base text-neutral-500">
                    {place.subtitle}
                  </span>
                </span>
                <span className="shrink-0 text-base font-semibold tabular-nums text-neutral-600">
                  {showDist ? formatDistance(dist) : ''}
                </span>
              </button>
            );
          })}
        </div>

        {items.length === 0 && remotePlaces.length === 0 && !searchingPlaces && trimmedQuery.length < 2 && (
          <div className="py-12 text-center text-base text-neutral-500">
            {t.noNeighborhoodFound} « {queryText} ».
          </div>
        )}
      </div>
    </div>
  );
}
