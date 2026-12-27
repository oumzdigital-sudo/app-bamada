import { useCallback, useEffect, useState } from 'react';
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
    setErrorMessage(null);
  }, []);

  const handleError = useCallback((err: GeolocationPositionError) => {
    setStatus((prev) => (prev === 'live' ? 'live' : 'fallback'));
    if (err.code === err.PERMISSION_DENIED) {
      setErrorMessage('GPS denied');
    } else {
      setErrorMessage('GPS weak');
    }
  }, []);

  const refreshPosition = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('fallback');
      return;
    }
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 2000,
    });
  }, [handleError, handleSuccess]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('fallback');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 4000,
    });

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [handleError, handleSuccess]);

  return {
    position,
    status,
    errorMessage,
    refreshPosition,
  };
}
