import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  InfoWindow,
  Map as GoogleMap,
  type MapMouseEvent,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  Compass,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Route as RouteIcon,
  Star,
} from 'lucide-react';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { haversineKm } from '../data/locations';
import type { AppMode, GpsPosition, LatLngPoint, UserProfile } from '../types';
import { logButtonAction } from '../utils/alerts';

export interface LiveMapProps {
  appMode: AppMode;
  modeCenter: { lat: number; lng: number; zoom: number };
  userGps: GpsPosition;
  gpsLive: boolean;
  pickup: LatLngPoint | null;
  dropoff: LatLngPoint | null;
  driverPoint?: { lat: number; lng: number; label?: string } | null;
  nearbyDrivers?: UserProfile[];
  routeFrom?: { lat: number; lng: number } | null;
  routeTo?: { lat: number; lng: number } | null;
  pickingOnMap?: boolean;
  bottomPaddingPx?: number;
  mapPickInstruction: string;
  recenterLabel: string;
  onMapPick?: (lat: number, lng: number) => void;
  onRecenter?: () => void;
}

type MapLayerType = 'roadmap' | 'hybrid' | 'terrain';

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  fromSdk: boolean;
}

interface CachedRouteData {
  path: google.maps.LatLngLiteral[];
  distanceMeters: number;
  durationMillis: number;
  viewport: google.maps.LatLngBoundsLiteral | null;
}

interface ActiveInfoState {
  key: string;
  marker?: google.maps.marker.AdvancedMarkerElement | null;
  position: google.maps.LatLngLiteral;
  badge: string;
  title: string;
  subtitle?: string;
  rating?: number;
  plate?: string;
}

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

const CUSTOM_GOOGLE_MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() ?? '';

// In-memory route cache keyed by quantized coordinates to conserve Demo Key quota
const routeCache: Record<string, CachedRouteData> = {};
const routeCacheOrder: string[] = [];

function cacheRoute(key: string, data: CachedRouteData) {
  if (!routeCache[key]) {
    routeCacheOrder.push(key);
    if (routeCacheOrder.length > 40) {
      const oldest = routeCacheOrder.shift();
      if (oldest) delete routeCache[oldest];
    }
  }
  routeCache[key] = data;
}

function quantizeCoord(value: number): string {
  return value.toFixed(3);
}

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : JSON.stringify(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

function formatDurationMinutes(durationMillis: number): string {
  const mins = Math.max(1, Math.round(durationMillis / 60000));
  return `${mins} min`;
}

function formatDistanceKm(distanceMeters: number): string {
  const km = distanceMeters / 1000;
  return km >= 10 ? `${km.toFixed(0)} km` : `${km.toFixed(1)} km`;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

interface InteractiveMarkerProps {
  position: google.maps.LatLngLiteral;
  zIndex?: number;
  title?: string;
  anchorPoint?: (typeof AdvancedMarkerAnchorPoint)[keyof typeof AdvancedMarkerAnchorPoint];
  onSelect: (marker: google.maps.marker.AdvancedMarkerElement) => void;
  children: ReactNode;
}

function InteractiveAdvancedMarker({
  position,
  zIndex,
  title,
  anchorPoint,
  onSelect,
  children,
}: InteractiveMarkerProps) {
  const markerInstanceRef =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);

  const markerRef = useCallback(
    (marker: google.maps.marker.AdvancedMarkerElement | null) => {
      markerInstanceRef.current = marker;
    },
    []
  );

  return (
    <AdvancedMarker
      ref={markerRef}
      position={position}
      zIndex={zIndex}
      title={title}
      anchorPoint={anchorPoint}
      onClick={() => {
        if (markerInstanceRef.current) {
          onSelect(markerInstanceRef.current);
        }
      }}
    >
      {children}
    </AdvancedMarker>
  );
}

interface OverlayMarkerProps {
  position: google.maps.LatLngLiteral;
  zIndex?: number;
  title?: string;
  anchorMode: 'center' | 'bottom';
  onSelect: () => void;
  children: ReactNode;
}

function OverlayMarker({
  position,
  zIndex = 0,
  title,
  anchorMode,
  onSelect,
  children,
}: OverlayMarkerProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const overlayRef = useRef<google.maps.OverlayView | null>(null);
  const posRef = useRef(position);
  posRef.current = position;

  useEffect(() => {
    if (!map || !mapsLib || typeof google === 'undefined' || !google.maps?.OverlayView) {
      setContainerEl(null);
      return;
    }

    const div = document.createElement('div');
    div.style.position = 'absolute';
    div.style.cursor = 'pointer';
    google.maps.OverlayView.preventMapHitsAndGesturesFrom(div);

    class ReactDomOverlay extends google.maps.OverlayView {
      onAdd() {
        const panes = this.getPanes();
        panes?.overlayMouseTarget.appendChild(div);
      }

      draw() {
        const projection = this.getProjection();
        if (!projection) return;
        const point = projection.fromLatLngToDivPixel({
          lat: posRef.current.lat,
          lng: posRef.current.lng,
        });
        if (!point) return;
        div.style.left = `${point.x}px`;
        div.style.top = `${point.y}px`;
      }

      onRemove() {
        if (div.parentNode) {
          div.parentNode.removeChild(div);
        }
      }
    }

    const overlay = new ReactDomOverlay();
    overlay.setMap(map);
    overlayRef.current = overlay;
    setContainerEl(div);

    return () => {
      setContainerEl(null);
      overlay.setMap(null);
      if (overlayRef.current === overlay) {
        overlayRef.current = null;
      }
    };
  }, [map, mapsLib]);

  useEffect(() => {
    if (!containerEl) return;
    containerEl.style.zIndex = String(zIndex);
    containerEl.style.transform =
      anchorMode === 'bottom' ? 'translate(-50%, -100%)' : 'translate(-50%, -50%)';
    overlayRef.current?.draw();
  }, [containerEl, position.lat, position.lng, zIndex, anchorMode]);

  if (!containerEl) return null;

  return createPortal(
    <div
      role="button"
      tabIndex={0}
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      {children}
    </div>,
    containerEl
  );
}

interface AdaptiveMapMarkerProps {
  useAdvanced: boolean;
  position: google.maps.LatLngLiteral;
  zIndex?: number;
  title?: string;
  anchorMode?: 'center' | 'bottom';
  onSelect: (marker?: google.maps.marker.AdvancedMarkerElement | null) => void;
  children: ReactNode;
}

function AdaptiveMapMarker({
  useAdvanced,
  position,
  zIndex,
  title,
  anchorMode = 'center',
  onSelect,
  children,
}: AdaptiveMapMarkerProps) {
  if (useAdvanced) {
    return (
      <InteractiveAdvancedMarker
        position={position}
        zIndex={zIndex}
        title={title}
        anchorPoint={
          anchorMode === 'bottom'
            ? AdvancedMarkerAnchorPoint.BOTTOM
            : AdvancedMarkerAnchorPoint.CENTER
        }
        onSelect={(marker) => onSelect(marker)}
      >
        {children}
      </InteractiveAdvancedMarker>
    );
  }

  return (
    <OverlayMarker
      position={position}
      zIndex={zIndex}
      title={title}
      anchorMode={anchorMode}
      onSelect={() => onSelect(null)}
    >
      {children}
    </OverlayMarker>
  );
}

interface RouteOverlayProps {
  fromLat: number | null;
  fromLng: number | null;
  toLat: number | null;
  toLng: number | null;
  bottomPaddingPx: number;
  fitTrigger: number;
  onRouteSummary: (summary: RouteSummary | null) => void;
}

function RouteOverlay({
  fromLat,
  fromLng,
  toLat,
  toLng,
  bottomPaddingPx,
  fitTrigger,
  onRouteSummary,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onRouteSummaryRef = useRef(onRouteSummary);
  onRouteSummaryRef.current = onRouteSummary;

  const fitBoundsWithPadding = useCallback(
    (
      points: google.maps.LatLngLiteral[],
      boundsLiteral?: google.maps.LatLngBoundsLiteral | null
    ) => {
      if (!map || typeof google === 'undefined' || !google.maps) return;
      const bounds = new google.maps.LatLngBounds();
      if (boundsLiteral) {
        bounds.extend({ lat: boundsLiteral.north, lng: boundsLiteral.east });
        bounds.extend({ lat: boundsLiteral.south, lng: boundsLiteral.west });
      }
      points.forEach((pt) => bounds.extend(pt));

      const mapDiv = map.getDiv();
      const mapHeight = mapDiv?.clientHeight || 600;
      const safeBottom = Math.min(
        Math.max(88, bottomPaddingPx + 42),
        Math.max(100, mapHeight - 170)
      );
      const safeTop = Math.min(115, Math.max(56, Math.floor(mapHeight * 0.16)));

      map.fitBounds(bounds, {
        top: safeTop,
        right: 64,
        bottom: safeBottom,
        left: 36,
      });

      const listener = google.maps.event.addListenerOnce(map, 'idle', () => {
        const z = map.getZoom();
        if (typeof z === 'number' && z > 16) {
          map.setZoom(16);
        }
      });
      window.setTimeout(() => {
        google.maps.event.removeListener(listener);
      }, 1500);
    },
    [map, bottomPaddingPx]
  );

  const clearPolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  }, []);

  const drawSolidRoute = useCallback(
    (path: google.maps.LatLngLiteral[]) => {
      if (!map || path.length < 2) return;
      clearPolylines();
      const casing = new google.maps.Polyline({
        path,
        strokeColor: '#064E3B',
        strokeOpacity: 0.32,
        strokeWeight: 10,
        geodesic: true,
        zIndex: 40,
      });
      const main = new google.maps.Polyline({
        path,
        strokeColor: '#00A651',
        strokeOpacity: 0.96,
        strokeWeight: 5.5,
        geodesic: true,
        zIndex: 45,
      });
      casing.setMap(map);
      main.setMap(map);
      polylinesRef.current = [casing, main];
    },
    [map, clearPolylines]
  );

  const drawDashedFallback = useCallback(
    (a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral) => {
      if (!map) return;
      clearPolylines();
      const dashed = new google.maps.Polyline({
        path: [a, b],
        strokeOpacity: 0,
        geodesic: true,
        zIndex: 42,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 0.9,
              strokeColor: '#00A651',
              strokeWeight: 4,
              scale: 3.5,
            },
            offset: '0',
            repeat: '16px',
          },
        ],
      });
      dashed.setMap(map);
      polylinesRef.current = [dashed];
    },
    [map, clearPolylines]
  );

  const hasCoords =
    fromLat !== null && fromLng !== null && toLat !== null && toLng !== null;
  const originKey = hasCoords ? `${quantizeCoord(fromLat)},${quantizeCoord(fromLng)}` : '';
  const destKey = hasCoords ? `${quantizeCoord(toLat)},${quantizeCoord(toLng)}` : '';

  useEffect(() => {
    if (!hasCoords || fromLat === null || fromLng === null || toLat === null || toLng === null) {
      clearPolylines();
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteSummaryRef.current(null);
      return;
    }

    const originPt = { lat: fromLat, lng: fromLng };
    const destPt = { lat: toLat, lng: toLng };

    // Estimate straight-road summary immediately so HUD stays responsive
    const straightKm = Math.max(0.3, haversineKm(fromLat, fromLng, toLat, toLng));
    const estDistanceMeters = Math.round(straightKm * 1250);
    const estDurationMillis = Math.max(120000, Math.round((straightKm * 1.25 / 26) * 3600000));

    if (!map) return;

    const requestKey = `${originKey}->${destKey}:DRIVING`;
    const cached = routeCache[requestKey];
    if (cached && cached.path.length >= 2) {
      lastFetchedKeyRef.current = requestKey;
      drawSolidRoute(cached.path);
      fitBoundsWithPadding(cached.path, cached.viewport);
      onRouteSummaryRef.current({
        distanceMeters: cached.distanceMeters,
        durationMillis: cached.durationMillis,
        fromSdk: true,
      });
      return;
    }

    // Show clean dashed line while route loads (or if routesLib is unavailable)
    drawDashedFallback(originPt, destPt);
    fitBoundsWithPadding([originPt, destPt]);
    onRouteSummaryRef.current({
      distanceMeters: estDistanceMeters,
      durationMillis: estDurationMillis,
      fromSdk: false,
    });

    if (!routesLib || lastFetchedKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originPt,
        destination: destPt,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const primaryRoute = routes?.[0];
        if (!primaryRoute) return;

        // Extract path coordinates and also validate native createPolylines()
        const sdkPolylines = primaryRoute.createPolylines();
        const extractedPath: google.maps.LatLngLiteral[] = [];
        sdkPolylines.forEach((poly) => {
          const mvcPath = poly.getPath();
          for (let i = 0; i < mvcPath.getLength(); i += 1) {
            const pt = mvcPath.getAt(i);
            extractedPath.push({ lat: pt.lat(), lng: pt.lng() });
          }
          poly.setMap(null);
        });

        const pathPoints =
          extractedPath.length >= 2
            ? extractedPath
            : (primaryRoute.path ?? []).map((p) => ({ lat: p.lat, lng: p.lng }));

        if (pathPoints.length >= 2) {
          const viewportLiteral = primaryRoute.viewport
            ? primaryRoute.viewport.toJSON()
            : null;
          const distanceMeters = primaryRoute.distanceMeters ?? estDistanceMeters;
          const durationMillis = primaryRoute.durationMillis ?? estDurationMillis;

          cacheRoute(requestKey, {
            path: pathPoints,
            distanceMeters,
            durationMillis,
            viewport: viewportLiteral,
          });

          drawSolidRoute(pathPoints);
          fitBoundsWithPadding(pathPoints, viewportLiteral);
          onRouteSummaryRef.current({
            distanceMeters,
            durationMillis,
            fromSdk: true,
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Keep lastFetchedKeyRef latched so failed requests never auto-retry
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    hasCoords,
    originKey,
    destKey,
    fromLat,
    fromLng,
    toLat,
    toLng,
    map,
    routesLib,
    clearPolylines,
    drawDashedFallback,
    drawSolidRoute,
    fitBoundsWithPadding,
  ]);

  // Re-fit bounds when user taps "Ajustar vista"
  useEffect(() => {
    if (fitTrigger === 0 || !hasCoords || fromLat === null || fromLng === null || toLat === null || toLng === null) {
      return;
    }
    const requestKey = `${originKey}->${destKey}:DRIVING`;
    const cached = routeCache[requestKey];
    if (cached && cached.path.length >= 2) {
      fitBoundsWithPadding(cached.path, cached.viewport);
    } else {
      fitBoundsWithPadding([
        { lat: fromLat, lng: fromLng },
        { lat: toLat, lng: toLng },
      ]);
    }
  }, [fitTrigger, hasCoords, originKey, destKey, fromLat, fromLng, toLat, toLng, fitBoundsWithPadding]);

  useEffect(() => {
    return () => {
      clearPolylines();
    };
  }, [clearPolylines]);

  return null;
}

function MapViewportInner({
  appMode,
  modeCenter,
  userGps,
  gpsLive,
  pickup,
  dropoff,
  driverPoint,
  nearbyDrivers = [],
  routeFrom,
  routeTo,
  pickingOnMap = false,
  bottomPaddingPx = 280,
  mapPickInstruction,
  recenterLabel,
  onMapPick,
  onRecenter,
}: LiveMapProps) {
  const map = useMap();
  const markerLib = useMapsLibrary('marker');
  const apiStatus = useApiLoadingStatus();

  const [mapType, setMapType] = useState<MapLayerType>('roadmap');
  const [isTilted, setIsTilted] = useState(false);
  const [selectedInfo, setSelectedInfo] = useState<ActiveInfoState | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [advancedMarkersAvailable, setAdvancedMarkersAvailable] = useState(false);
  const [isVectorMap, setIsVectorMap] = useState(false);

  const initialMapId = useMemo<string | undefined>(() => {
    if (CUSTOM_GOOGLE_MAPS_MAP_ID) return CUSTOM_GOOGLE_MAPS_MAP_ID;
    try {
      if (window.sessionStorage.getItem('gmp_demo_map_id_unavailable') === '1') {
        return undefined;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'DEMO_MAP_ID';
  }, []);

  const hasCenteredOnLiveGpsRef = useRef(false);
  const lastModeRef = useRef<AppMode>(appMode);

  const initialCenter = useMemo(() => {
    if (
      gpsLive &&
      haversineKm(userGps.lat, userGps.lng, modeCenter.lat, modeCenter.lng) <= 120
    ) {
      return { lat: userGps.lat, lng: userGps.lng };
    }
    return { lat: modeCenter.lat, lng: modeCenter.lng };
    // Compute initial camera center on mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track whether the active Map ID supports AdvancedMarkerElement and Vector 3D tilt
  useEffect(() => {
    if (!map) {
      setAdvancedMarkersAvailable(false);
      setIsVectorMap(false);
      return;
    }

    const syncCapabilities = () => {
      let demoUnavailable = false;
      if (!CUSTOM_GOOGLE_MAPS_MAP_ID) {
        try {
          demoUnavailable =
            window.sessionStorage.getItem('gmp_demo_map_id_unavailable') === '1';
        } catch {
          demoUnavailable = false;
        }
      }

      const caps = map.getMapCapabilities?.();
      setAdvancedMarkersAvailable(
        !demoUnavailable && Boolean(caps?.isAdvancedMarkersAvailable)
      );

      const renderingType = map.getRenderingType?.();
      setIsVectorMap(
        typeof google !== 'undefined' &&
          Boolean(google.maps?.RenderingType) &&
          renderingType === google.maps.RenderingType.VECTOR
      );
    };

    syncCapabilities();
    const capListener = map.addListener('mapcapabilities_changed', syncCapabilities);
    const renderListener = map.addListener('renderingtype_changed', syncCapabilities);
    window.addEventListener('gmp-mapid-unavailable', syncCapabilities);

    return () => {
      capListener?.remove();
      renderListener?.remove();
      window.removeEventListener('gmp-mapid-unavailable', syncCapabilities);
    };
  }, [map]);

  // Notify global Tier 1 handler if Maps API authentication/billing fails
  useEffect(() => {
    if (apiStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [apiStatus]);

  // Close InfoWindow if anchored marker disconnects or underlying target is cleared
  useEffect(() => {
    if (!selectedInfo) return;
    if (selectedInfo.marker && !selectedInfo.marker.isConnected) {
      setSelectedInfo(null);
      return;
    }
    if (selectedInfo.key === 'pickup' && !pickup) {
      setSelectedInfo(null);
    } else if (selectedInfo.key === 'dropoff' && !dropoff) {
      setSelectedInfo(null);
    } else if (selectedInfo.key === 'active-driver' && !driverPoint) {
      setSelectedInfo(null);
    }
  }, [selectedInfo, pickup, dropoff, driverPoint, nearbyDrivers]);

  // Re-center map smoothly when switching between España and Bamako
  useEffect(() => {
    if (!map) return;
    if (lastModeRef.current !== appMode) {
      lastModeRef.current = appMode;
      hasCenteredOnLiveGpsRef.current = false;
      setSelectedInfo(null);
      map.setCenter({ lat: modeCenter.lat, lng: modeCenter.lng });
      map.setZoom(modeCenter.zoom);
      if (isTilted) {
        map.moveCamera({ tilt: 0, heading: 0 });
        setIsTilted(false);
      }
    }
  }, [map, appMode, modeCenter.lat, modeCenter.lng, modeCenter.zoom, isTilted]);

  // Auto-center once on real live GPS if within active mode city bounds
  useEffect(() => {
    if (!map || !gpsLive || hasCenteredOnLiveGpsRef.current || dropoff) return;
    const dist = haversineKm(
      userGps.lat,
      userGps.lng,
      modeCenter.lat,
      modeCenter.lng
    );
    if (dist <= 120) {
      hasCenteredOnLiveGpsRef.current = true;
      map.panTo({ lat: userGps.lat, lng: userGps.lng });
      map.setZoom(15);
    }
  }, [map, gpsLive, userGps.lat, userGps.lng, modeCenter.lat, modeCenter.lng, dropoff]);

  // Smoothly focus selected pickup when dropoff is not yet selected
  useEffect(() => {
    if (!map || !pickup || dropoff) return;
    map.panTo({ lat: pickup.lat, lng: pickup.lng });
  }, [map, pickup, dropoff]);

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      setSelectedInfo(null);
      if (pickingOnMap && ev.detail.latLng && onMapPick) {
        onMapPick(ev.detail.latLng.lat, ev.detail.latLng.lng);
      }
    },
    [pickingOnMap, onMapPick]
  );

  const handleRecenterClick = () => {
    logButtonAction('Recentrar mapa GPS');
    onRecenter?.();
    if (!map) return;
    if (
      gpsLive &&
      haversineKm(userGps.lat, userGps.lng, modeCenter.lat, modeCenter.lng) <= 120
    ) {
      map.panTo({ lat: userGps.lat, lng: userGps.lng });
      map.setZoom(15);
    } else {
      map.panTo({ lat: modeCenter.lat, lng: modeCenter.lng });
      map.setZoom(modeCenter.zoom);
    }
  };

  const handleZoomStep = (delta: number) => {
    logButtonAction(delta > 0 ? 'Acercar mapa (+)' : 'Alejar mapa (-)');
    if (!map) return;
    const current = map.getZoom() ?? modeCenter.zoom;
    const next = Math.min(20, Math.max(4, current + delta));
    map.setZoom(next);
  };

  const handleToggleTilt = () => {
    logButtonAction(isTilted ? 'Vista mapa 2D' : 'Vista mapa 3D inclinada');
    const next = !isTilted;
    setIsTilted(next);
    if (!map) return;
    map.moveCamera({
      tilt: next ? 45 : 0,
      heading: next ? 25 : 0,
    });
  };

  const handleChangeMapType = (nextType: MapLayerType) => {
    logButtonAction(`Cambiar capa mapa: ${nextType}`);
    setMapType(nextType);
    if (nextType === 'terrain' && isTilted) {
      setIsTilted(false);
      map?.moveCamera({ tilt: 0, heading: 0 });
    }
  };

  const fromLat = routeFrom?.lat ?? pickup?.lat ?? null;
  const fromLng = routeFrom?.lng ?? pickup?.lng ?? null;
  const toLat = routeTo?.lat ?? dropoff?.lat ?? null;
  const toLng = routeTo?.lng ?? dropoff?.lng ?? null;

  const controlsBottomPx = Math.max(18, bottomPaddingPx + 14);
  const labels =
    appMode === 'espana'
      ? {
          roadmap: 'Mapa',
          hybrid: 'Satélite',
          terrain: 'Relieve',
          gpsTitle: 'Tu ubicación GPS',
          gpsSub: gpsLive ? `Señal precisa (±${Math.round(userGps.accuracy)} m)` : 'Ubicación aproximada',
          pickupBadge: 'Recogida',
          dropoffBadge: 'Destino',
          driverBadge: 'Conductor activo',
          nearbyDriverBadge: 'Conductor disponible',
          tiltLabel: 'Alternar vista 3D inclinada',
          zoomInLabel: 'Acercar mapa',
          zoomOutLabel: 'Alejar mapa',
          fitRouteLabel: 'Ajustar vista de ruta',
        }
      : {
          roadmap: 'Plan',
          hybrid: 'Satellite',
          terrain: 'Relief',
          gpsTitle: 'Votre position GPS',
          gpsSub: gpsLive ? `Signal précis (±${Math.round(userGps.accuracy)} m)` : 'Position estimée',
          pickupBadge: 'Départ',
          dropoffBadge: 'Destination',
          driverBadge: 'Chauffeur en cours',
          nearbyDriverBadge: 'Chauffeur disponible',
          tiltLabel: 'Vue 3D inclinée',
          zoomInLabel: 'Zoomer',
          zoomOutLabel: 'Dézoomer',
          fitRouteLabel: 'Ajuster la vue',
        };

  const canUseAdvancedMarkers = Boolean(markerLib) && advancedMarkersAvailable;

  return (
    <div className="relative isolate z-0 h-full w-full overflow-hidden bg-[#EAECE9]">
      <div className={`h-full w-full ${pickingOnMap ? 'cursor-crosshair' : ''}`}>
        <GoogleMap
          mapId={initialMapId}
          defaultCenter={initialCenter}
          defaultZoom={modeCenter.zoom}
          mapTypeId={mapType}
          gestureHandling="greedy"
          disableDefaultUI
          clickableIcons={!pickingOnMap}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={handleMapClick}
          className="h-full w-full"
          style={{ width: '100%', height: '100%' }}
        >
          {/* Live GPS Beacon Marker */}
          <AdaptiveMapMarker
            useAdvanced={canUseAdvancedMarkers}
            position={{ lat: userGps.lat, lng: userGps.lng }}
            zIndex={900}
            title={labels.gpsTitle}
            anchorMode="center"
            onSelect={(marker) => {
              logButtonAction('Inspeccionar marcador GPS');
              setSelectedInfo({
                key: 'gps',
                marker,
                position: { lat: userGps.lat, lng: userGps.lng },
                badge: gpsLive ? 'GPS LIVE' : 'GPS',
                title: labels.gpsTitle,
                subtitle: labels.gpsSub,
              });
            }}
          >
            <div className="relative h-11 w-11 cursor-pointer">
              <div className="gps-pulse-ring" />
              <div className="gps-blue-core" />
            </div>
          </AdaptiveMapMarker>

          {/* Pickup Marker */}
          {pickup && (
            <AdaptiveMapMarker
              useAdvanced={canUseAdvancedMarkers}
              position={{ lat: pickup.lat, lng: pickup.lng }}
              zIndex={600}
              title={pickup.label}
              anchorMode="center"
              onSelect={(marker) => {
                logButtonAction('Inspeccionar punto de recogida');
                setSelectedInfo({
                  key: 'pickup',
                  marker,
                  position: { lat: pickup.lat, lng: pickup.lng },
                  badge: labels.pickupBadge,
                  title: pickup.label,
                  subtitle: `${pickup.lat.toFixed(4)}, ${pickup.lng.toFixed(4)}`,
                });
              }}
            >
              <div className="flex cursor-pointer flex-col items-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-white bg-neutral-950 shadow-[0_6px_16px_rgba(0,0,0,0.4)] transition-transform hover:scale-110">
                  <div className="h-2.5 w-2.5 rounded-full bg-[#FCD116]" />
                </div>
              </div>
            </AdaptiveMapMarker>
          )}

          {/* Dropoff Marker */}
          {dropoff && (
            <AdaptiveMapMarker
              useAdvanced={canUseAdvancedMarkers}
              position={{ lat: dropoff.lat, lng: dropoff.lng }}
              zIndex={750}
              title={dropoff.label}
              anchorMode="bottom"
              onSelect={(marker) => {
                logButtonAction('Inspeccionar destino');
                setSelectedInfo({
                  key: 'dropoff',
                  marker,
                  position: { lat: dropoff.lat, lng: dropoff.lng },
                  badge: labels.dropoffBadge,
                  title: dropoff.label,
                  subtitle: routeSummary
                    ? `${formatDistanceKm(routeSummary.distanceMeters)} · ~${formatDurationMinutes(routeSummary.durationMillis)}`
                    : `${dropoff.lat.toFixed(4)}, ${dropoff.lng.toFixed(4)}`,
                });
              }}
            >
              <div className="flex cursor-pointer flex-col items-center">
                <div className="mb-1 max-w-[140px] truncate rounded-lg bg-neutral-950/90 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-md backdrop-blur">
                  {dropoff.label}
                </div>
                <div className="flex h-9 w-9 -rotate-45 items-center justify-center rounded-full rounded-bl-none border-[3px] border-white bg-[#00A651] shadow-[0_8px_20px_rgba(0,166,81,0.5)]">
                  <div className="h-2.5 w-2.5 rotate-45 rounded-full bg-white" />
                </div>
              </div>
            </AdaptiveMapMarker>
          )}

          {/* Active Assigned Driver Marker */}
          {driverPoint && (driverPoint.lat !== 0 || driverPoint.lng !== 0) && (
            <AdaptiveMapMarker
              useAdvanced={canUseAdvancedMarkers}
              position={{ lat: driverPoint.lat, lng: driverPoint.lng }}
              zIndex={950}
              title={driverPoint.label || labels.driverBadge}
              anchorMode="center"
              onSelect={(marker) => {
                logButtonAction('Inspeccionar conductor asignado');
                setSelectedInfo({
                  key: 'active-driver',
                  marker,
                  position: { lat: driverPoint.lat, lng: driverPoint.lng },
                  badge: labels.driverBadge,
                  title: driverPoint.label || 'Bamada Driver',
                  subtitle: routeSummary
                    ? `ETA ~${formatDurationMinutes(routeSummary.durationMillis)} · ${formatDistanceKm(routeSummary.distanceMeters)}`
                    : undefined,
                });
              }}
            >
              <div className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-[3px] border-[#FCD116] bg-neutral-950 text-white shadow-[0_8px_22px_rgba(0,0,0,0.45)] transition-transform hover:scale-110">
                <Navigation className="h-5 w-5 fill-[#FCD116] text-[#FCD116]" />
              </div>
            </AdaptiveMapMarker>
          )}

          {/* Nearby Online Drivers (Interactive) */}
          {nearbyDrivers.map((drv) => {
            if (drv.lastLat === 0 && drv.lastLng === 0) return null;
            const isMoto = drv.vehicleType === 'moto';
            return (
              <AdaptiveMapMarker
                key={drv.uid}
                useAdvanced={canUseAdvancedMarkers}
                position={{ lat: drv.lastLat, lng: drv.lastLng }}
                zIndex={520}
                title={drv.displayName}
                anchorMode="center"
                onSelect={(marker) => {
                  logButtonAction('Inspeccionar conductor cercano', drv.displayName);
                  setSelectedInfo({
                    key: `drv-${drv.uid}`,
                    marker,
                    position: { lat: drv.lastLat, lng: drv.lastLng },
                    badge: labels.nearbyDriverBadge,
                    title: drv.displayName,
                    subtitle: [drv.vehicleBrand, drv.vehicleModel, drv.vehicleColor]
                      .filter(Boolean)
                      .join(' · '),
                    rating: drv.rating,
                    plate: drv.vehiclePlate,
                  });
                }}
              >
                <div className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#FCD116] bg-neutral-950 text-[#FCD116] shadow-md transition-transform hover:scale-110">
                  {isMoto ? (
                    <Bike className="h-4 w-4" />
                  ) : (
                    <Car className="h-4 w-4" />
                  )}
                </div>
              </AdaptiveMapMarker>
            );
          })}

          {/* Shared Interactive InfoWindow (marker-anchored or coordinate-anchored fallback) */}
          {selectedInfo && (
            <InfoWindow
              anchor={
                selectedInfo.marker && selectedInfo.marker.isConnected
                  ? selectedInfo.marker
                  : undefined
              }
              position={
                selectedInfo.marker && selectedInfo.marker.isConnected
                  ? undefined
                  : selectedInfo.position
              }
              pixelOffset={
                selectedInfo.marker && selectedInfo.marker.isConnected
                  ? [0, -6]
                  : [0, -22]
              }
              maxWidth={240}
              onCloseClick={() => setSelectedInfo(null)}
            >
              <div className="min-w-[160px] space-y-1 text-neutral-950">
                <span className="inline-block rounded-md bg-[#00A651]/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#008A43]">
                  {selectedInfo.badge}
                </span>
                <p className="text-sm font-extrabold leading-tight text-neutral-950">
                  {selectedInfo.title}
                </p>
                {selectedInfo.subtitle && (
                  <p className="text-xs font-medium text-neutral-600">
                    {selectedInfo.subtitle}
                  </p>
                )}
                {(selectedInfo.rating !== undefined || selectedInfo.plate) && (
                  <div className="flex items-center gap-2 pt-0.5 text-xs font-bold">
                    {selectedInfo.rating !== undefined && (
                      <span className="inline-flex items-center gap-0.5 text-neutral-900">
                        <Star className="h-3.5 w-3.5 fill-[#FCD116] text-[#FCD116]" />
                        {selectedInfo.rating.toFixed(1)}
                      </span>
                    )}
                    {selectedInfo.plate && (
                      <span className="rounded bg-neutral-950 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#FCD116]">
                        {selectedInfo.plate}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </InfoWindow>
          )}

          {/* Modern Routes API Polyline & Viewport Sync */}
          <RouteOverlay
            fromLat={fromLat}
            fromLng={fromLng}
            toLat={toLat}
            toLng={toLng}
            bottomPaddingPx={bottomPaddingPx}
            fitTrigger={fitTrigger}
            onRouteSummary={setRouteSummary}
          />
        </GoogleMap>
      </div>

      {/* Picking On Map Instruction Banner */}
      {pickingOnMap && (
        <div className="pointer-events-none absolute inset-x-4 top-24 z-[400] flex justify-center">
          <div className="flex items-center gap-2 rounded-2xl bg-neutral-950 px-4 py-2.5 text-sm font-bold text-white shadow-xl ring-1 ring-white/15">
            <MapPin className="h-4 w-4 shrink-0 text-[#00A651]" />
            <span>{mapPickInstruction}</span>
          </div>
        </div>
      )}

      {/* Bottom-Left Route Summary + Interactive Map Layer Switcher */}
      <div
        style={{ bottom: `${controlsBottomPx}px` }}
        className="absolute left-3 z-[400] flex flex-col items-start gap-2"
      >
        {routeSummary && (
          <button
            type="button"
            onClick={() => {
              logButtonAction('Reencuadrar ruta en mapa');
              setFitTrigger((n) => n + 1);
            }}
            aria-label={labels.fitRouteLabel}
            className="flex min-h-[38px] items-center gap-2 rounded-xl bg-neutral-950/92 px-3 py-1.5 text-xs font-extrabold text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md transition-transform active:scale-95"
          >
            <RouteIcon className="h-3.5 w-3.5 text-[#00A651]" />
            <span className="tabular-nums">
              {formatDistanceKm(routeSummary.distanceMeters)}
            </span>
            <span className="text-neutral-400">·</span>
            <span className="tabular-nums text-[#FCD116]">
              ~{formatDurationMinutes(routeSummary.durationMillis)}
            </span>
          </button>
        )}

        <div
          role="group"
          aria-label="Tipo de mapa"
          className="flex items-center gap-0.5 rounded-2xl bg-white/95 p-1 shadow-lg ring-1 ring-black/10 backdrop-blur-md"
        >
          <span className="hidden items-center pl-1.5 pr-1 text-neutral-500 sm:flex">
            <Layers className="h-3.5 w-3.5" />
          </span>
          {(['roadmap', 'hybrid', 'terrain'] as const).map((layer) => {
            const active = mapType === layer;
            return (
              <button
                key={layer}
                type="button"
                onClick={() => handleChangeMapType(layer)}
                className={`min-h-[34px] whitespace-nowrap rounded-xl px-2.5 text-xs font-extrabold transition-colors ${
                  active
                    ? 'bg-neutral-950 text-white shadow-sm'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {labels[layer]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-Right Interactive Camera Rail: 3D Tilt, Zoom +/-, GPS Recenter */}
      <div
        style={{ bottom: `${controlsBottomPx}px` }}
        className="absolute right-3 z-[400] flex flex-col items-center gap-2"
      >
        {isVectorMap && mapType !== 'terrain' && (
          <button
            type="button"
            onClick={handleToggleTilt}
            aria-label={labels.tiltLabel}
            aria-pressed={isTilted}
            className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xs font-black shadow-lg ring-1 transition-all active:scale-95 ${
              isTilted
                ? 'bg-[#00A651] text-white ring-[#008A43]'
                : 'bg-white/95 text-neutral-900 ring-black/10'
            }`}
          >
            {isTilted ? (
              <Compass className="h-5 w-5" />
            ) : (
              <span>3D</span>
            )}
          </button>
        )}

        <div className="flex flex-col overflow-hidden rounded-2xl bg-white/95 shadow-lg ring-1 ring-black/10 backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleZoomStep(1)}
            aria-label={labels.zoomInLabel}
            className="flex h-11 w-11 items-center justify-center border-b border-neutral-200 text-neutral-900 transition-colors active:bg-neutral-100"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(-1)}
            aria-label={labels.zoomOutLabel}
            className="flex h-11 w-11 items-center justify-center text-neutral-900 transition-colors active:bg-neutral-100"
          >
            <Minus className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleRecenterClick}
          aria-label={recenterLabel}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-neutral-950 shadow-lg ring-1 ring-black/10 transition-transform active:scale-95"
        >
          <LocateFixed
            className={`h-6 w-6 ${gpsLive ? 'text-blue-600' : 'text-neutral-700'}`}
          />
        </button>
      </div>
    </div>
  );
}

export function LiveMap(props: LiveMapProps) {
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-100 px-6 text-center text-neutral-800">
        <MapPin className="h-10 w-10 text-[#00A651]" />
        <p className="mt-3 text-base font-extrabold">
          Google Maps Platform requiere una clave API configurada
        </p>
        <p className="mt-1 text-xs text-neutral-600">
          Configura VITE_GOOGLE_MAPS_API_KEY para mostrar el mapa interactivo.
        </p>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language={props.appMode === 'espana' ? 'es' : 'fr'}
      region={props.appMode === 'espana' ? 'ES' : 'ML'}
      libraries={['maps', 'marker', 'routes']}
    >
      <MapViewportInner {...props} />
    </APIProvider>
  );
}
