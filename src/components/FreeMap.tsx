import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { LiveMapProps } from './LiveMap';

function pin(color: string, label: string) {
  return L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center"><span style="transform:rotate(45deg);color:#fff;font:700 12px system-ui">${label}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 28],
  });
}
const dot = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.25)"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

export function FreeMap(props: LiveMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    if (!el.current || map.current) return;
    const p = propsRef.current;
    const m = L.map(el.current, { zoomControl: false }).setView(
      [p.modeCenter.lat, p.modeCenter.lng],
      p.modeCenter.zoom || 13,
    );
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Esri, HERE, Garmin, OpenStreetMap',
      maxZoom: 19,
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      const cur = propsRef.current;
      if (cur.pickingOnMap && cur.onMapPick) cur.onMapPick(e.latlng.lat, e.latlng.lng);
    });
    map.current = m;
    setTimeout(() => m.invalidateSize(), 100);
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [];
    if (props.gpsLive) {
      L.marker([props.userGps.lat, props.userGps.lng], { icon: dot }).addTo(g);
      pts.push([props.userGps.lat, props.userGps.lng]);
    }
    if (props.pickup) {
      L.marker([props.pickup.lat, props.pickup.lng], { icon: pin('#00A651', 'A') }).addTo(g);
      pts.push([props.pickup.lat, props.pickup.lng]);
    }
    if (props.dropoff) {
      L.marker([props.dropoff.lat, props.dropoff.lng], { icon: pin('#dc2626', 'B') }).addTo(g);
      pts.push([props.dropoff.lat, props.dropoff.lng]);
    }
    if (props.driverPoint) {
      L.marker([props.driverPoint.lat, props.driverPoint.lng], { icon: pin('#111827', '●') })
        .addTo(g)
        .bindTooltip(props.driverPoint.label || '');
      pts.push([props.driverPoint.lat, props.driverPoint.lng]);
    }
    (props.nearbyDrivers || []).forEach((d: any) => {
      const lat = d.lat ?? d.location?.lat ?? d.gps?.lat;
      const lng = d.lng ?? d.location?.lng ?? d.gps?.lng;
      if (typeof lat === 'number' && typeof lng === 'number') {
        L.marker([lat, lng], { icon: pin('#00A651', '●') }).addTo(g);
      }
    });
    const from = props.routeFrom || props.pickup;
    const to = props.routeTo || props.dropoff;
    if (from && to) {
      const line = L.polyline(
        [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ],
        { color: '#00A651', weight: 5, opacity: 0.85 },
      ).addTo(g);
      fetch(
        `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`,
      )
        .then((r) => r.json())
        .then((j) => {
          const coords = j?.routes?.[0]?.geometry?.coordinates;
          if (coords?.length) line.setLatLngs(coords.map((c: number[]) => [c[1], c[0]]));
        })
        .catch(() => {});
    }
    if (pts.length > 1) {
      m.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: [40, 90],
        paddingBottomRight: [40, (props.bottomPaddingPx || 280) + 30],
      });
    } else if (pts.length === 1) {
      m.setView(pts[0], Math.max(m.getZoom(), 14));
    }
  }, [props]);

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full" style={{ zIndex: 0 }} />
      {props.pickingOnMap && (
        <div className="pointer-events-none absolute left-1/2 top-24 z-[500] -translate-x-1/2 rounded-full bg-neutral-950/85 px-4 py-2 text-xs font-bold text-white">
          {props.mapPickInstruction}
        </div>
      )}
      <button
        type="button"
        aria-label={props.recenterLabel}
        onClick={() => {
          if (props.onRecenter) props.onRecenter();
          const p = propsRef.current;
          const target = p.gpsLive ? p.userGps : p.modeCenter;
          map.current?.setView([target.lat, target.lng], 15);
        }}
        className="absolute bottom-40 right-4 z-[500] flex h-12 w-12 items-center justify-center rounded-full bg-white text-neutral-950 shadow-lg ring-1 ring-black/10 active:scale-95"
      >
        <LocateFixed className={`h-6 w-6 ${props.gpsLive ? 'text-blue-600' : 'text-neutral-700'}`} />
      </button>
    </div>
  );
}
