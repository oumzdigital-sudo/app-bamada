import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  CalendarClock,
  Heart,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BAMAKO_NEIGHBORHOODS, type AppModeConfig } from '../config';
import {
  DEFAULT_DRIVER_AVATAR,
  formatDistance,
  haversineKm,
} from '../data/locations';
import { db } from '../firebase';
import type {
  DirectMessage,
  DirectThread,
  FavoriteDriver,
  GpsPosition,
  Ride,
  RideMessage,
  UserMode,
  UserProfile,
} from '../types';
import { logButtonAction } from '../utils/alerts';
import { buildDirectThreadId } from '../utils/theme';

interface MessagesViewProps {
  config: AppModeConfig;
  role: UserMode;
  currentUid: string;
  currentName: string;
  activeRide: Ride | null;
  rideHistory: Ride[];
  nearbyDrivers?: UserProfile[];
  userGps?: GpsPosition;
  favoriteDrivers?: FavoriteDriver[];
  initialDirectDriver?: FavoriteDriver | null;
  onClearInitialDirectDriver?: () => void;
  onGoHome: () => void;
}

export function MessagesView({
  config,
  role,
  currentUid,
  currentName,
  activeRide,
  rideHistory,
  nearbyDrivers = [],
  userGps,
  favoriteDrivers = [],
  initialDirectDriver = null,
  onClearInitialDirectDriver,
  onGoHome,
}: MessagesViewProps) {
  const { t, mode } = config;
  const isDriver = role === 'driver';
  const isEs = mode === 'espana';

  // Active in-ride chat state
  const [messages, setMessages] = useState<RideMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const markedReadIdsRef = useRef<Set<string>>(new Set());

  // Direct passenger-driver threads (for future trips)
  const [threads, setThreads] = useState<DirectThread[]>([]);
  const [selectedDirect, setSelectedDirect] = useState<{
    threadId: string;
    passengerId: string;
    driverId: string;
    passengerName: string;
    driverName: string;
    driverPhoto: string;
    driverPlate: string;
    driverPhone?: string;
  } | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [directDraft, setDirectDraft] = useState('');
  const [directSending, setDirectSending] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const directBottomRef = useRef<HTMLDivElement | null>(null);
  const markedDirectReadRef = useRef<Set<string>>(new Set());

  // Scheduled pickup composer inside direct chat
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [schedDate, setSchedDate] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [schedTime, setSchedTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:00`;
  });
  const [schedPickup, setSchedPickup] = useState('');
  const [schedDropoff, setSchedDropoff] = useState('');
  const [schedError, setSchedError] = useState<string | null>(null);

  const activeChatRide =
    activeRide && activeRide.status !== 'searching' ? activeRide : null;

  const favoriteIds = useMemo(
    () => new Set(favoriteDrivers.map((d) => d.driverId)),
    [favoriteDrivers]
  );

  // Open direct chat automatically when launched from TripsView
  useEffect(() => {
    if (!initialDirectDriver || isDriver) return;
    const threadId = buildDirectThreadId(currentUid, initialDirectDriver.driverId);
    setSelectedDirect({
      threadId,
      passengerId: currentUid,
      driverId: initialDirectDriver.driverId,
      passengerName: currentName || (isEs ? 'Pasajero' : 'Passager'),
      driverName: initialDirectDriver.driverName,
      driverPhoto: initialDirectDriver.driverPhoto || '',
      driverPlate: initialDirectDriver.driverPlate || '',
      driverPhone: initialDirectDriver.driverPhone || '',
    });
    onClearInitialDirectDriver?.();
  }, [initialDirectDriver, isDriver, currentUid, currentName, isEs, onClearInitialDirectDriver]);

  // Listen to user's direct conversation threads
  useEffect(() => {
    if (!currentUid) {
      setThreads([]);
      return;
    }
    const field = isDriver ? 'driverId' : 'passengerId';
    const q = query(
      collection(db, 'directThreads'),
      where(field, '==', currentUid),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DirectThread, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.lastMessageAt?.toMillis() ?? 0) - (a.lastMessageAt?.toMillis() ?? 0)
          );
        setThreads(list);
      },
      (err) => {
        console.warn('Direct threads listener error:', err);
      }
    );
  }, [currentUid, isDriver]);

  // Listen to messages inside selected direct thread
  useEffect(() => {
    if (!selectedDirect) {
      setDirectMessages([]);
      return;
    }
    const q = query(
      collection(db, 'directThreads', selectedDirect.threadId, 'messages'),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DirectMessage, 'id'>),
          }))
          .sort(
            (a, b) =>
              (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)
          );
        setDirectMessages(list);
      },
      () => {
        // Thread may not exist yet before the first message is sent
        setDirectMessages([]);
      }
    );
  }, [selectedDirect?.threadId]);

  // Mark incoming direct messages as read
  useEffect(() => {
    if (!selectedDirect) return;
    for (const msg of directMessages) {
      if (
        msg.senderId !== currentUid &&
        !msg.isRead &&
        !markedDirectReadRef.current.has(msg.id)
      ) {
        markedDirectReadRef.current.add(msg.id);
        void updateDoc(
          doc(db, 'directThreads', selectedDirect.threadId, 'messages', msg.id),
          { isRead: true }
        ).catch(() => {
          markedDirectReadRef.current.delete(msg.id);
        });
      }
    }
  }, [directMessages, currentUid, selectedDirect]);

  useEffect(() => {
    directBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [directMessages.length]);

  // Active in-ride messages listener
  useEffect(() => {
    if (!activeChatRide || selectedDirect) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'rides', activeChatRide.id, 'messages'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RideMessage, 'id'>),
          }))
          .sort(
            (a, b) =>
              (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)
          );
        setMessages(list);
      },
      (err) => {
        console.error('MessagesView listener error:', err);
      }
    );
    return () => unsub();
  }, [activeChatRide?.id, selectedDirect]);

  // Mark incoming active-ride messages as read
  useEffect(() => {
    if (!activeChatRide || selectedDirect) return;
    for (const msg of messages) {
      if (
        msg.senderId !== currentUid &&
        !msg.isRead &&
        !markedReadIdsRef.current.has(msg.id)
      ) {
        markedReadIdsRef.current.add(msg.id);
        void updateDoc(doc(db, 'rides', activeChatRide.id, 'messages', msg.id), {
          isRead: true,
        }).catch(() => {
          markedReadIdsRef.current.delete(msg.id);
        });
      }
    }
  }, [messages, currentUid, activeChatRide, selectedDirect]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (rawText: string) => {
    if (!activeChatRide) return;
    const text = rawText.trim().slice(0, 280);
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await addDoc(collection(db, 'rides', activeChatRide.id, 'messages'), {
        rideId: activeChatRide.id,
        senderId: currentUid,
        senderName: currentName.slice(0, 80) || 'User',
        text,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      console.error('MessagesView send error:', err);
      setSendError(t.backendErrorBanner);
    } finally {
      setSending(false);
    }
  };

  const sendDirectMessage = async (rawText: string) => {
    if (!selectedDirect) return;
    const text = rawText.trim().slice(0, 280);
    if (!text || directSending) return;
    setDirectSending(true);
    setDirectError(null);
    try {
      const threadRef = doc(db, 'directThreads', selectedDirect.threadId);
      const threadSnap = await getDoc(threadRef);
      if (!threadSnap.exists()) {
        await setDoc(threadRef, {
          threadId: selectedDirect.threadId,
          passengerId: selectedDirect.passengerId,
          driverId: selectedDirect.driverId,
          passengerName: selectedDirect.passengerName.slice(0, 80) || 'Passager',
          driverName: selectedDirect.driverName.slice(0, 80) || 'Chauffeur',
          driverPhoto: selectedDirect.driverPhoto.slice(0, 90000),
          driverPlate: selectedDirect.driverPlate.slice(0, 24),
          lastMessageText: text,
          lastMessageSenderId: currentUid,
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(threadRef, {
          passengerName: selectedDirect.passengerName.slice(0, 80) || 'Passager',
          driverName: selectedDirect.driverName.slice(0, 80) || 'Chauffeur',
          driverPhoto: selectedDirect.driverPhoto.slice(0, 90000),
          driverPlate: selectedDirect.driverPlate.slice(0, 24),
          lastMessageText: text,
          lastMessageSenderId: currentUid,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await addDoc(
        collection(db, 'directThreads', selectedDirect.threadId, 'messages'),
        {
          threadId: selectedDirect.threadId,
          senderId: currentUid,
          senderName: currentName.slice(0, 80) || 'User',
          text,
          isRead: false,
          createdAt: serverTimestamp(),
        }
      );
      setDirectDraft('');
    } catch (err) {
      console.error('Direct message send error:', err);
      setDirectError(t.backendErrorBanner);
    } finally {
      setDirectSending(false);
    }
  };

  // Deduplicated past drivers for quick start inside Messages tab
  const quickDrivers = useMemo(() => {
    if (isDriver) return [];
    const map = new Map<string, FavoriteDriver>();
    for (const f of favoriteDrivers) {
      map.set(f.driverId, f);
    }
    for (const r of rideHistory) {
      if (!r.driverId || !r.driverName) continue;
      if (!map.has(r.driverId)) {
        map.set(r.driverId, {
          driverId: r.driverId,
          driverName: r.driverName,
          driverPhoto: r.driverPhoto || '',
          driverPlate: r.driverPlate || '',
          driverModel: r.driverModel || '',
          driverColor: r.driverColor || '',
          driverRating: r.driverRating || 4.9,
          driverPhone: r.driverPhone || '',
          lastRideId: r.id,
          tripsCount: 1,
        });
      }
    }
    return Array.from(map.values()).slice(0, 10);
  }, [isDriver, favoriteDrivers, rideHistory]);

  const onlineDriversSorted = useMemo(() => {
    if (isDriver) return [];
    const originLat = userGps?.lat ?? config.mapCenter.lat;
    const originLng = userGps?.lng ?? config.mapCenter.lng;
    return nearbyDrivers
      .filter((d) => d.isOnline)
      .map((d) => {
        const hasCoords =
          typeof d.lastLat === 'number' &&
          typeof d.lastLng === 'number' &&
          Math.abs(d.lastLat) > 0.001 &&
          Math.abs(d.lastLng) > 0.001;
        const distanceKm = hasCoords
          ? haversineKm(originLat, originLng, d.lastLat, d.lastLng)
          : null;
        return { driver: d, distanceKm };
      })
      .sort((a, b) => {
        const aFree = a.driver.availabilityStatus !== 'ocupado';
        const bFree = b.driver.availabilityStatus !== 'ocupado';
        if (aFree !== bFree) return aFree ? -1 : 1;
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        return 0;
      });
  }, [nearbyDrivers, isDriver, userGps?.lat, userGps?.lng, config.mapCenter.lat, config.mapCenter.lng]);

  const handleSendScheduledPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchedError(null);
    if (!schedDate || !schedTime) {
      setSchedError(
        isEs
          ? 'Selecciona una fecha y una hora.'
          : 'Choisissez une date et une heure.'
      );
      return;
    }
    if (!schedPickup.trim()) {
      setSchedError(
        isEs
          ? 'Indica el punto de recogida.'
          : 'Indiquez le lieu de prise en charge.'
      );
      return;
    }
    const [y, m, d] = schedDate.split('-');
    const niceDate = y && m && d ? `${d}/${m}/${y}` : schedDate;
    const pickupText = schedPickup.trim().slice(0, 70);
    const dropoffText = schedDropoff.trim().slice(0, 70);
    const lines = isEs
      ? [
          'Recogida solicitada',
          `Fecha: ${niceDate} a las ${schedTime}`,
          `Recogida: ${pickupText}`,
          ...(dropoffText ? [`Destino: ${dropoffText}`] : []),
          '¿Puedes confirmar tu disponibilidad?',
        ]
      : [
          'Prise en charge souhaitée',
          `Date : ${niceDate} à ${schedTime}`,
          `Départ : ${pickupText}`,
          ...(dropoffText ? [`Destination : ${dropoffText}`] : []),
          'Pouvez-vous confirmer votre disponibilité ?',
        ];
    logButtonAction('Enviar propuesta de recogida programada');
    await sendDirectMessage(lines.join('\n'));
    setShowScheduleForm(false);
    setSchedPickup('');
    setSchedDropoff('');
  };

  const directQuickReplies = isDriver
    ? isEs
      ? [
          'Confirmado para la hora indicada',
          'Propongo otro horario',
          'Sí, estoy disponible',
          '¿En qué punto exacto te recojo?',
        ]
      : [
          'Confirmé pour l’heure demandée',
          'Je propose un autre horaire',
          'Bonjour, je suis disponible',
          'Quel est le point exact ?',
        ]
    : isEs
      ? [
          'Hola, ¿disponible para una recogida?',
          '¿A qué precio me haces el trayecto?',
          'Gracias por confirmar',
        ]
      : [
          'Bonjour, disponible pour une prise en charge ?',
          'Quel est votre tarif pour ce trajet ?',
          'Merci pour la confirmation',
        ];

  // 1. Direct message thread view
  if (selectedDirect) {
    const contactName = isDriver
      ? selectedDirect.passengerName
      : selectedDirect.driverName;
    const isFav = !isDriver && favoriteIds.has(selectedDirect.driverId);

    return (
      <div className="flex h-full w-full flex-col bg-white">
        <header className="pt-safe flex shrink-0 items-center gap-3 border-b border-neutral-100 bg-white px-4 pb-3.5 pt-4">
          <button
            type="button"
            onClick={() => setSelectedDirect(null)}
            aria-label={t.backBtn}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <img
            src={(!isDriver && selectedDirect.driverPhoto) || DEFAULT_DRIVER_AVATAR}
            alt={contactName}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
            }}
            className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-neutral-200"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-base font-extrabold text-neutral-950">
                {contactName}
              </h1>
              {isFav && (
                <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
              )}
            </div>
            <p className="truncate text-xs font-semibold text-[#008A43]">
              {isEs
                ? 'Mensaje directo · próximo viaje'
                : 'Message direct · prochaine course'}
            </p>
          </div>
          {!isDriver && selectedDirect.driverPhone && (
            <a
              href={`tel:${selectedDirect.driverPhone}`}
              aria-label={t.call}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#00A651] active:scale-95"
            >
              <Phone className="h-5 w-5" />
            </a>
          )}
        </header>

        {directError && (
          <div className="bg-red-600 px-4 py-2 text-center text-xs font-extrabold text-white">
            {directError}
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-neutral-50 p-4">
          {directMessages.length === 0 && (
            <p className="pt-10 text-center text-sm font-medium text-neutral-500">
              {isEs
                ? 'Escribe a este conductor para coordinar un próximo viaje.'
                : 'Écris à ce chauffeur pour organiser une prochaine course.'}
            </p>
          )}
          {directMessages.map((msg) => {
            const mine = msg.senderId === currentUid;
            const isProposal =
              msg.text.startsWith('Prise en charge souhaitée') ||
              msg.text.startsWith('Recogida solicitada');
            return (
              <div
                key={msg.id}
                className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm font-medium leading-relaxed ${
                    isProposal
                      ? mine
                        ? 'border-2 border-[#00A651] bg-[#00A651] text-white shadow-sm'
                        : 'border-2 border-[#00A651]/40 bg-emerald-50 text-neutral-950 shadow-sm'
                      : mine
                        ? 'bg-[#00A651] text-white'
                        : 'bg-white text-neutral-950 shadow-sm ring-1 ring-black/5'
                  }`}
                >
                  {isProposal && (
                    <div
                      className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide ${
                        mine ? 'text-white/90' : 'text-[#008A43]'
                      }`}
                    >
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                      <span>{isEs ? 'Cita acordada' : 'Rendez-vous'}</span>
                    </div>
                  )}
                  {msg.text}
                </div>
              </div>
            );
          })}
          <div ref={directBottomRef} />
        </div>

        {showScheduleForm && (
          <form
            onSubmit={(e) => void handleSendScheduledPickup(e)}
            className="shrink-0 space-y-2.5 border-t border-emerald-200 bg-emerald-50/70 px-4 py-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#008A43]">
                <CalendarClock className="h-4 w-4 shrink-0" />
                <span>
                  {isEs
                    ? 'Programar recogida con este conductor'
                    : 'Planifier une prise en charge'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowScheduleForm(false);
                  setSchedError(null);
                }}
                aria-label="Fermer"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-neutral-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="h-10 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
              <input
                type="time"
                required
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                className="h-10 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                list="bamako-schedule-places"
                value={schedPickup}
                onChange={(e) => setSchedPickup(e.target.value)}
                maxLength={70}
                placeholder={
                  isEs ? 'Lugar de recogida (ej. ACI 2000)' : 'Lieu de départ (ex : ACI 2000)'
                }
                className="h-10 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
              <input
                type="text"
                list="bamako-schedule-places"
                value={schedDropoff}
                onChange={(e) => setSchedDropoff(e.target.value)}
                maxLength={70}
                placeholder={
                  isEs ? 'Destino (opcional)' : 'Destination (optionnel)'
                }
                className="h-10 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>
            <datalist id="bamako-schedule-places">
              {BAMAKO_NEIGHBORHOODS.map((n) => (
                <option key={n.id} value={n.label} />
              ))}
            </datalist>

            {schedError && (
              <p className="text-[11px] font-bold text-red-600">{schedError}</p>
            )}

            <button
              type="submit"
              disabled={directSending}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#00A651] text-xs font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {isEs ? 'Enviar propuesta de hora' : 'Envoyer la proposition'}
              </span>
            </button>
          </form>
        )}

        <div className="no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto border-t border-neutral-200 bg-white px-4 py-2">
          {!isDriver && (
            <button
              type="button"
              onClick={() => {
                setShowScheduleForm((v) => !v);
                setSchedError(null);
              }}
              className={`flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold active:scale-95 ${
                showScheduleForm
                  ? 'bg-[#00A651] text-white'
                  : 'border border-emerald-300 bg-emerald-50 text-[#008A43]'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              <span>{isEs ? 'Acordar hora' : 'Planifier'}</span>
            </button>
          )}
          {directQuickReplies.map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => void sendDirectMessage(reply)}
              className="h-10 shrink-0 whitespace-nowrap rounded-xl bg-neutral-100 px-3 text-xs font-bold text-neutral-900 active:bg-neutral-200"
            >
              {reply}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            logButtonAction('Enviar mensaje directo conductor');
            void sendDirectMessage(directDraft);
          }}
          className="flex shrink-0 items-center gap-2 border-t border-neutral-100 bg-white px-4 py-2.5"
        >
          <input
            type="text"
            value={directDraft}
            onChange={(e) => setDirectDraft(e.target.value)}
            placeholder={
              isEs ? 'Escribe un mensaje…' : 'Écris un message…'
            }
            className="h-12 flex-1 rounded-2xl bg-neutral-100 px-4 text-sm text-neutral-950 focus:outline-none focus:ring-2 focus:ring-[#00A651]"
          />
          <button
            type="submit"
            disabled={!directDraft.trim() || directSending}
            aria-label={t.message}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#00A651] text-white disabled:opacity-40"
          >
            <Send className="h-5 w-5" />
          </button>
        </form>
      </div>
    );
  }

  const quickReplies = isDriver ? t.driverQuickReplies : t.passengerQuickReplies;
  const otherName = activeChatRide
    ? isDriver
      ? activeChatRide.passengerName
      : activeChatRide.driverName
    : '';
  const otherPhone =
    activeChatRide && !isDriver ? activeChatRide.driverPhone : '';

  return (
    <div className="flex h-full w-full flex-col bg-white">
      <header className="pt-safe flex shrink-0 items-center justify-between border-b border-neutral-100 bg-white px-5 pb-3.5 pt-4">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-neutral-950">
            {t.navMessages}
          </h1>
          {activeChatRide && (
            <p className="truncate text-xs font-semibold text-[#008A43]">
              {otherName || (isDriver ? t.rolePassenger : t.roleDriver)} ·{' '}
              {activeChatRide.pickupLabel} → {activeChatRide.dropoffLabel}
            </p>
          )}
        </div>

        {activeChatRide && otherPhone ? (
          <a
            href={`tel:${otherPhone}`}
            onClick={() => logButtonAction('Llamar desde pestaña Mensajes')}
            aria-label={t.call}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#00A651] active:scale-95"
          >
            <Phone className="h-5 w-5" />
          </a>
        ) : (
          <span className="rounded-lg bg-neutral-100 px-2.5 py-1 text-xs font-extrabold text-neutral-600">
            {activeChatRide ? t.liveMessagesSubtitle : config.cityLabel}
          </span>
        )}
      </header>

      {activeChatRide ? (
        <>
          {sendError && (
            <div className="bg-red-600 px-4 py-2 text-center text-xs font-extrabold text-white">
              {sendError}
            </div>
          )}

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-neutral-50 p-4">
            {messages.length === 0 && (
              <p className="pt-10 text-center text-sm font-medium text-neutral-500">
                {t.chatEmptyHint}
              </p>
            )}
            {messages.map((msg) => {
              const mine = msg.senderId === currentUid;
              return (
                <div
                  key={msg.id}
                  className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm font-medium ${
                      mine
                        ? 'bg-[#00A651] text-white'
                        : 'bg-white text-neutral-950 shadow-sm ring-1 ring-black/5'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto border-t border-neutral-200 bg-white px-4 py-2">
            {quickReplies.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => {
                  logButtonAction(`Mensaje rápido: ${reply}`);
                  void sendMessage(reply);
                }}
                className="h-10 shrink-0 whitespace-nowrap rounded-xl bg-neutral-100 px-3 text-sm font-semibold text-neutral-900 active:bg-neutral-200"
              >
                {reply}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              logButtonAction('Enviar mensaje desde pestaña Mensajes');
              void sendMessage(draft);
            }}
            className="flex shrink-0 items-center gap-2 border-t border-neutral-100 bg-white px-4 py-2.5"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t.chatPlaceholder}
              className="h-12 flex-1 rounded-2xl bg-neutral-100 px-4 text-sm text-neutral-950 focus:outline-none focus:ring-2 focus:ring-[#00A651]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label={t.message}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#00A651] text-white disabled:opacity-40"
            >
              <Send className="h-5 w-5" />
            </button>
          </form>
        </>
      ) : activeRide?.status === 'searching' ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-[#00A651]">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-neutral-950">
            {t.searchingTitle}
          </h2>
          <p className="mt-1 text-sm text-neutral-500">{t.searchingHint}</p>
          <button
            type="button"
            onClick={() => {
              logButtonAction('Ir a Inicio desde Mensajes');
              onGoHome();
            }}
            className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-6 text-sm font-extrabold text-white active:scale-[0.98]"
          >
            <Home className="h-4 w-4" />
            <span>{t.navHome}</span>
          </button>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-5">
          {threads.length > 0 && (
            <div className="mb-6">
              <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
                {isEs ? 'Conversaciones directas' : 'Messages directs'}
              </p>
              <div className="mt-2 divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
                {threads.map((th) => {
                  const title = isDriver ? th.passengerName : th.driverName;
                  const isFav = !isDriver && favoriteIds.has(th.driverId);
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() =>
                        setSelectedDirect({
                          threadId: th.threadId,
                          passengerId: th.passengerId,
                          driverId: th.driverId,
                          passengerName: th.passengerName,
                          driverName: th.driverName,
                          driverPhoto: th.driverPhoto,
                          driverPlate: th.driverPlate,
                        })
                      }
                      className="flex w-full items-center gap-3 p-3.5 text-left active:bg-neutral-50"
                    >
                      <img
                        src={(!isDriver && th.driverPhoto) || DEFAULT_DRIVER_AVATAR}
                        alt={title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            DEFAULT_DRIVER_AVATAR;
                        }}
                        className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-neutral-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-neutral-950">
                            {title}
                          </p>
                          {isFav && (
                            <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
                          )}
                        </div>
                        <p className="truncate text-xs text-neutral-500">
                          {th.lastMessageText ||
                            (isEs ? 'Abrir conversación' : 'Ouvrir la discussion')}
                        </p>
                      </div>
                      <MessageCircle className="h-4 w-4 shrink-0 text-[#00A651]" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!isDriver && quickDrivers.length > 0 && (
            <div className="mb-6">
              <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
                {isEs
                  ? 'Favoritos y antiguos conductores'
                  : 'Favoris & anciens chauffeurs'}
              </p>
              <div className="mt-2 divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
                {quickDrivers.map((d) => {
                  const isFav = favoriteIds.has(d.driverId);
                  return (
                    <button
                      key={d.driverId}
                      type="button"
                      onClick={() =>
                        setSelectedDirect({
                          threadId: buildDirectThreadId(currentUid, d.driverId),
                          passengerId: currentUid,
                          driverId: d.driverId,
                          passengerName: currentName || (isEs ? 'Pasajero' : 'Passager'),
                          driverName: d.driverName,
                          driverPhoto: d.driverPhoto,
                          driverPlate: d.driverPlate,
                          driverPhone: d.driverPhone,
                        })
                      }
                      className="flex w-full items-center gap-3 p-3.5 text-left active:bg-neutral-50"
                    >
                      <img
                        src={d.driverPhoto || DEFAULT_DRIVER_AVATAR}
                        alt={d.driverName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            DEFAULT_DRIVER_AVATAR;
                        }}
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-neutral-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-neutral-950">
                            {d.driverName}
                          </p>
                          {isFav && (
                            <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
                          )}
                        </div>
                        <p className="truncate text-xs text-neutral-500">
                          {d.driverPlate ||
                            d.driverModel ||
                            (isEs ? 'Escribir para próximo viaje' : 'Écrire pour une course')}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-[#008A43]">
                        {isEs ? 'Escribir' : 'Écrire'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!isDriver && onlineDriversSorted.length > 0 && (
            <div className="mb-6">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#008A43]">
                  {isEs
                    ? 'Conductores disponibles ahora'
                    : 'Chauffeurs disponibles maintenant'}
                </p>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-[#008A43]">
                  {onlineDriversSorted.length}
                </span>
              </div>
              <div className="mt-2 divide-y divide-neutral-100 rounded-2xl border border-emerald-200 bg-white">
                {onlineDriversSorted.map(({ driver: d, distanceKm }) => {
                  const isFree = d.availabilityStatus !== 'ocupado';
                  return (
                    <button
                      key={d.uid}
                      type="button"
                      onClick={() =>
                        setSelectedDirect({
                          threadId: buildDirectThreadId(currentUid, d.uid),
                          passengerId: currentUid,
                          driverId: d.uid,
                          passengerName: currentName || (isEs ? 'Pasajero' : 'Passager'),
                          driverName: d.displayName || (isEs ? 'Conductor' : 'Chauffeur'),
                          driverPhoto: d.photoUrl || '',
                          driverPlate: d.vehiclePlate || '',
                        })
                      }
                      className="flex w-full items-center gap-3 p-3.5 text-left active:bg-emerald-50/40"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={d.photoUrl || DEFAULT_DRIVER_AVATAR}
                          alt={d.displayName}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              DEFAULT_DRIVER_AVATAR;
                          }}
                          className="h-10 w-10 rounded-full object-cover ring-1 ring-emerald-200"
                        />
                        <span
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${
                            isFree ? 'bg-[#00A651]' : 'bg-amber-500'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-neutral-950">
                            {d.displayName || (isEs ? 'Conductor' : 'Chauffeur')}
                          </p>
                          {d.driverVerified && (
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#00A651]" />
                          )}
                        </div>
                        <p className="flex items-center gap-1.5 truncate text-xs text-neutral-500">
                          <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                            <Star className="h-3 w-3 fill-[#FCD116] text-[#FCD116]" />
                            {Number(d.rating || 4.9).toFixed(1)}
                          </span>
                          {distanceKm !== null && (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-[#008A43]">
                              <MapPin className="h-3 w-3" />
                              {formatDistance(distanceKm)}
                            </span>
                          )}
                          {d.vehiclePlate && <span>· {d.vehiclePlate}</span>}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#00A651] px-2.5 py-1.5 text-[11px] font-extrabold text-white">
                        <CalendarClock className="h-3.5 w-3.5" />
                        <span>{isEs ? 'Chatear' : 'Planifier'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {threads.length === 0 && quickDrivers.length === 0 && onlineDriversSorted.length === 0 && (
            <div className="rounded-3xl border border-neutral-200 bg-neutral-50/60 px-6 py-9 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-neutral-400 shadow-sm ring-1 ring-neutral-200">
                <MessageCircle className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-neutral-700">
                {t.noActiveMessagesHint}
              </p>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Ir a Inicio desde Mensajes vacío');
                  onGoHome();
                }}
                className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-6 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
              >
                <Home className="h-4 w-4" />
                <span>{t.navHome}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
