import { useCallback, useEffect, useRef, useState } from 'react';
import { getConfigByMode, getStoredAppMode } from '../config';
import type { AppMode, GpsPosition, GpsStatus } from '../types';

export function useGeolocation(appMode?: AppMode) {
  const initialMode = appMode ?? getStoredAppMode();
  const initialCfg = getConfigByMode(initialMode);

  const [position, setPosition] = useState<GpsPosition>({
    lat: initialCfg.fallbackPickup.lat,
    lng: initialCfg.fallbackPickup.lng,
    accuracy: 100,
  });
  const [status, setStatus] = useState<GpsStatus>('locating');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [permission, setPermission] = useState<string>('prompt');
  const watchIdRef = useRef<number | null>(null);

  // If GPS has not locked yet and user switches region mode, update fallback coordinate
  useEffect(() => {
    if (status === 'live') return;
    const cfg = getConfigByMode(appMode ?? getStoredAppMode());
    setPosition({
      lat: cfg.fallbackPickup.lat,
      lng: cfg.fallbackPickup.lng,
      accuracy: 100,
    });
  }, [appMode, status]);

  const handleSuccess = useCallback((pos: GeolocationPosition) => {
    setPosition({
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 20),
    });
    setStatus('live');
    setPermission('granted');
    setErrorMessage(null);
  }, []);

  const handleError = useCallback((err: GeolocationPositionError) => {
    setStatus((prev) => (prev === 'live' ? 'live' : 'fallback'));
    if (err.code === err.PERMISSION_DENIED) {
      setPermission('denied');
      setErrorMessage('GPS denied');
    } else {
      setErrorMessage('GPS weak');
    }
  }, []);

  const startWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('fallback');
      return;
    }
    if (watchIdRef.current !== null) return;
    watchIdRef.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 4000,
    });
  }, [handleError, handleSuccess]);

  const refreshPosition = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('fallback');
      return;
    }
    setStatus((prev) => (prev === 'live' ? 'live' : 'locating'));
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 2000,
    });
    startWatch();
  }, [handleError, handleSuccess, startWatch]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('fallback');
      return;
    }
    let permStatus: PermissionStatus | null = null;
    const onPermChange = () => {
      if (!permStatus) return;
      setPermission(permStatus.state);
      if (permStatus.state === 'granted') startWatch();
      if (permStatus.state === 'denied') setStatus('fallback');
    };
    if ('permissions' in navigator && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((st) => {
          permStatus = st;
          setPermission(st.state);
          if (st.state === 'granted') startWatch();
          if (st.state === 'denied') setStatus('fallback');
          st.addEventListener?.('change', onPermChange);
        })
        .catch(() => startWatch());
    } else {
      // Safari/iOS without Permissions API: ask directly on entry
      startWatch();
    }
    return () => {
      permStatus?.removeEventListener?.('change', onPermChange);
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [startWatch]);

  return {
    position,
    status,
    errorMessage,
    refreshPosition,
    permission,
  };
}
