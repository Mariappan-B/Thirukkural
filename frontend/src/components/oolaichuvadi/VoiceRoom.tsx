'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ConnectionState,
  Room,
  RoomEvent
} from 'livekit-client';
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Volume2
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import type {
  VoiceConnectionState,
  VoiceStatusResponse,
  VoiceTokenResponse
} from '@/lib/types';
import { PalmLeafCard } from './PalmLeafCard';

function micErrorMessageKey(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone access was denied. Allow microphone permission in your browser and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found on this device. You can still join to listen.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is busy or unavailable. Close other apps using it and try again.';
  }
  return 'Could not start your microphone. You can still join to listen.';
}

export function VoiceRoom({ circleId }: { circleId: string }) {
  const { t, errorKey } = useI18n();
  const [status, setStatus] = useState<VoiceStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<VoiceConnectionState>('idle');
  const [micEnabled, setMicEnabled] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [micBusy, setMicBusy] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const mountedRef = useRef(true);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const result = await apiFetch<VoiceStatusResponse>(
        `/api/circles/${circleId}/voice/status`
      );
      if (mountedRef.current) setStatus(result);
    } catch (err) {
      if (mountedRef.current) {
        setStatusError(
          err instanceof ApiError
            ? errorKey(err.message)
            : 'Could not check voice room availability.'
        );
      }
    } finally {
      if (mountedRef.current) setStatusLoading(false);
    }
  }, [circleId, errorKey]);

  useEffect(() => {
    mountedRef.current = true;
    void loadStatus();
    return () => {
      mountedRef.current = false;
      const room = roomRef.current;
      roomRef.current = null;
      if (room) {
        void room.disconnect().catch(() => undefined);
      }
    };
  }, [loadStatus]);

  const teardownRoom = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      await room.disconnect().catch(() => undefined);
    }
  }, []);

  const updateParticipants = useCallback((room: Room) => {
    if (!mountedRef.current) return;
    setParticipantCount(room.numParticipants);
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setConnectionState('connecting');
    try {
      const tokenInfo = await apiFetch<VoiceTokenResponse>(
        `/api/circles/${circleId}/voice/token`,
        { method: 'POST' }
      );

      await teardownRoom();
      const room = new Room({
        adaptiveStream: true,
        dynacast: true
      });
      roomRef.current = room;

      room.on(RoomEvent.Connected, () => {
        if (!mountedRef.current) return;
        setConnectionState('connected');
        updateParticipants(room);
        void room.startAudio().catch(() => undefined);
      });
      room.on(RoomEvent.Reconnecting, () => {
        if (mountedRef.current) setConnectionState('reconnecting');
      });
      room.on(RoomEvent.Reconnected, () => {
        if (mountedRef.current) {
          setConnectionState('connected');
          updateParticipants(room);
        }
      });
      room.on(RoomEvent.Disconnected, () => {
        if (!mountedRef.current) return;
        setConnectionState('disconnected');
        setMicEnabled(false);
        setParticipantCount(0);
      });
      room.on(RoomEvent.ParticipantConnected, () => updateParticipants(room));
      room.on(RoomEvent.ParticipantDisconnected, () => updateParticipants(room));
      room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        if (!mountedRef.current) return;
        if (state === ConnectionState.Reconnecting) setConnectionState('reconnecting');
        if (state === ConnectionState.Connected) setConnectionState('connected');
      });
      room.on(RoomEvent.MediaDevicesError, (err: Error) => {
        if (mountedRef.current) setError(micErrorMessageKey(err));
      });

      await room.connect(tokenInfo.url, tokenInfo.token, {
        autoSubscribe: true
      });

      if (!mountedRef.current) {
        await room.disconnect().catch(() => undefined);
        return;
      }
      setConnectionState('connected');
      updateParticipants(room);
      void room.startAudio().catch(() => undefined);

      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        if (mountedRef.current) setMicEnabled(true);
      } catch (micErr) {
        if (mountedRef.current) {
          setMicEnabled(false);
          setError(micErrorMessageKey(micErr));
        }
      }
    } catch (err) {
      await teardownRoom();
      if (!mountedRef.current) return;
      setMicEnabled(false);
      setParticipantCount(0);
      setConnectionState('error');
      if (err instanceof ApiError) {
        if (err.code === 'VOICE_NOT_CONFIGURED') {
          setError('Voice rooms are not configured on this server yet. Add LiveKit credentials on the backend to enable live audio.');
        } else if (err.status === 403) {
          setError('You do not have access to this private reading circle.');
        } else {
          setError(errorKey(err.message));
        }
      } else {
        setError('Could not connect to the voice room. Check your connection and try again.');
      }
    }
  }, [circleId, errorKey, teardownRoom, updateParticipants]);

  const disconnect = useCallback(async () => {
    await teardownRoom();
    if (!mountedRef.current) return;
    setConnectionState('disconnected');
    setMicEnabled(false);
    setParticipantCount(0);
  }, [teardownRoom]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    setMicBusy(true);
    setError(null);
    try {
      const next = !micEnabled;
      await room.localParticipant.setMicrophoneEnabled(next);
      if (mountedRef.current) setMicEnabled(next);
    } catch (err) {
      if (mountedRef.current) {
        setMicEnabled(false);
        setError(micErrorMessageKey(err));
      }
    } finally {
      if (mountedRef.current) setMicBusy(false);
    }
  }, [micEnabled]);

  const inRoom =
    connectionState === 'connected' || connectionState === 'reconnecting';

  return (
    <PalmLeafCard variant="surface" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-semibold text-manuscript-ink inline-flex items-center gap-2">
            <Headphones className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
            {t('Private Circle Voice')}
          </h2>
          <p className="text-xs text-manuscript-muted mt-1">
            {t('Live audio for active members of this private circle only. Audio is never recorded or stored.')}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card px-2 py-1 text-[11px] text-manuscript-muted">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t('No recording')}
        </span>
      </div>

      {statusLoading ? (
        <p className="text-xs text-manuscript-muted inline-flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          {t('Checking voice room…')}
        </p>
      ) : statusError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-manuscript-dark">
          <span>{t(statusError)}</span>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface px-2.5 py-1.5 font-medium cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t('Try again')}
          </button>
        </div>
      ) : status && !status.configured ? (
        <div className="rounded-sm border border-dashed border-manuscript-border bg-manuscript-bg/50 px-4 py-3 text-xs text-manuscript-muted leading-relaxed">
          <p className="font-medium text-manuscript-ink mb-1">
            {t('Voice rooms are not configured on this server yet. Add LiveKit credentials on the backend to enable live audio.')}
          </p>
          <p>
            {t('Until credentials are set, voice joining stays disabled instead of pretending to connect.')}
          </p>
        </div>
      ) : status?.configured ? (
        <div className="space-y-3">
          {error ? (
            <div
              role="alert"
              className="rounded-sm border border-manuscript-dark bg-manuscript-card px-3 py-2 text-xs text-manuscript-dark"
            >
              {t(error)}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {!inRoom && connectionState !== 'connecting' ? (
              <button
                type="button"
                onClick={() => void connect()}
                className="inline-flex items-center justify-center gap-2 rounded-sm border border-manuscript-dark bg-manuscript-accent hover:bg-manuscript-dark px-4 py-2.5 text-sm font-medium text-manuscript-surface cursor-pointer min-h-11"
              >
                {connectionState === 'disconnected' || connectionState === 'error' ? (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                )}
                {connectionState === 'disconnected' || connectionState === 'error'
                  ? t('Reconnect to Voice')
                  : t('Join Voice Room')}
              </button>
            ) : null}

            {connectionState === 'connecting' ? (
              <span
                role="status"
                className="inline-flex items-center gap-2 rounded-sm border border-manuscript-border bg-manuscript-card px-4 py-2.5 text-sm text-manuscript-dark"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t('Connecting to voice room…')}
              </span>
            ) : null}

            {inRoom ? (
              <>
                <span
                  role="status"
                  className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-2 text-xs font-medium ${
                    connectionState === 'reconnecting'
                      ? 'border-manuscript-border bg-manuscript-card text-manuscript-dark'
                      : 'border-manuscript-dark bg-manuscript-surface text-manuscript-dark'
                  }`}
                >
                  {connectionState === 'reconnecting' ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      {t('Reconnecting…')}
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
                      {t('Connected · {count} in room', { count: participantCount })}
                    </>
                  )}
                </span>
                <button
                  type="button"
                  disabled={micBusy || connectionState !== 'connected'}
                  onClick={() => void toggleMic()}
                  aria-pressed={micEnabled}
                  className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 text-xs font-medium text-manuscript-dark cursor-pointer disabled:opacity-60 min-h-11"
                >
                  {micEnabled ? (
                    <Mic className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  ) : (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  )}
                  {micEnabled ? t('Mute microphone') : t('Unmute microphone')}
                </button>
                <button
                  type="button"
                  onClick={() => void disconnect()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-manuscript-dark bg-manuscript-card hover:bg-manuscript-dark hover:text-manuscript-surface px-3 py-2 text-xs font-medium text-manuscript-dark cursor-pointer min-h-11"
                >
                  <PhoneOff className="h-4 w-4" aria-hidden="true" />
                  {t('Leave Voice Room')}
                </button>
              </>
            ) : null}
          </div>

          {connectionState === 'disconnected' ? (
            <p className="text-xs text-manuscript-muted">
              {t('You left the voice room. Reconnect whenever you are ready.')}
            </p>
          ) : null}
        </div>
      ) : null}
    </PalmLeafCard>
  );
}
