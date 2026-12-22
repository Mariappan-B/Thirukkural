import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { VoiceRoom } from '@/components/oolaichuvadi/VoiceRoom';

const livekit = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;
  const listeners = new Map<string, Listener[]>();
  const room = {
    numParticipants: 1,
    localParticipant: {
      setMicrophoneEnabled: vi.fn(async () => undefined)
    },
    connect: vi.fn(async () => {
      emit('connected');
    }),
    disconnect: vi.fn(async () => {
      emit('disconnected');
    }),
    startAudio: vi.fn(async () => undefined),
    on: vi.fn((event: string, listener: Listener) => {
      const existing = listeners.get(event) ?? [];
      existing.push(listener);
      listeners.set(event, existing);
    }),
    emit(event: string, ...args: unknown[]) {
      for (const listener of listeners.get(event) ?? []) listener(...args);
    }
  };

  function emit(event: string, ...args: unknown[]) {
    room.emit(event, ...args);
  }

  function reset() {
    listeners.clear();
    room.numParticipants = 1;
    room.localParticipant.setMicrophoneEnabled.mockReset();
    room.localParticipant.setMicrophoneEnabled.mockImplementation(async () => undefined);
    room.connect.mockReset();
    room.connect.mockImplementation(async () => {
      emit('connected');
    });
    room.disconnect.mockReset();
    room.disconnect.mockImplementation(async () => {
      emit('disconnected');
    });
    room.startAudio.mockReset();
    room.startAudio.mockImplementation(async () => undefined);
    room.on.mockClear();
  }

  const RoomMock = vi.fn(function RoomMock() {
    return room;
  });

  return { room, RoomMock, emit, reset };
});

vi.mock('livekit-client', () => ({
  Room: livekit.RoomMock,
  RoomEvent: {
    Connected: 'connected',
    Reconnecting: 'reconnecting',
    Reconnected: 'reconnected',
    Disconnected: 'disconnected',
    ParticipantConnected: 'participantConnected',
    ParticipantDisconnected: 'participantDisconnected',
    ConnectionStateChanged: 'connectionStateChanged',
    MediaDevicesError: 'mediaDevicesError'
  },
  ConnectionState: {
    Connected: 'connected',
    Reconnecting: 'reconnecting'
  }
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    stats: null,
    setSessionUser: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn()
  })
}));

const apiState = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return {
    ApiError,
    status: null as unknown,
    token: null as unknown,
    statusError: null as unknown,
    tokenError: null as unknown,
    calls: [] as Array<{ url: string; options?: RequestInit }>
  };
});

vi.mock('@/lib/api', () => ({
  ApiError: apiState.ApiError,
  apiFetch: async (url: string, options?: RequestInit) => {
    apiState.calls.push({ url, options });
    if (url.endsWith('/voice/status')) {
      if (apiState.statusError) throw apiState.statusError;
      return apiState.status;
    }
    if (url.endsWith('/voice/token')) {
      if (apiState.tokenError) throw apiState.tokenError;
      return apiState.token;
    }
    throw new Error(`Unexpected request: ${url}`);
  }
}));

const configuredStatus = {
  configured: true,
  provider: 'livekit' as const,
  recordingEnabled: false,
  circle: { id: 'circle-1', name: 'Olaichuvadi Readers' },
  message: null
};

const tokenInfo = {
  url: 'wss://voice.example.livekit.cloud',
  token: 'signed-jwt-token',
  roomName: 'circle-circle-1',
  expiresAt: '2026-12-01T05:00:00.000Z',
  canPublish: true,
  canSubscribe: true,
  recordingEnabled: false
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('thirukkural.language', 'en');
  livekit.reset();
  livekit.RoomMock.mockClear();
  apiState.calls = [];
  apiState.status = configuredStatus;
  apiState.token = tokenInfo;
  apiState.statusError = null;
  apiState.tokenError = null;
});

afterEach(() => cleanup());

async function renderRoom() {
  await act(async () => {
    render(
      <I18nProvider>
        <VoiceRoom circleId="circle-1" />
      </I18nProvider>
    );
  });
}

describe('Private circle voice room', () => {
  it('shows an honest unconfigured state and never requests a token', async () => {
    apiState.status = {
      configured: false,
      provider: 'livekit',
      recordingEnabled: false,
      circle: null,
      message: null
    };
    await renderRoom();
    await waitFor(() =>
      expect(
        screen.getByText(
          'Voice rooms are not configured on this server yet. Add LiveKit credentials on the backend to enable live audio.'
        )
      ).toBeInTheDocument()
    );
    expect(
      screen.getByText(
        'Until credentials are set, voice joining stays disabled instead of pretending to connect.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('No recording')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Join Voice Room/ })).not.toBeInTheDocument();
    expect(apiState.calls.some((call) => call.url.endsWith('/voice/token'))).toBe(false);
  });

  it('joins with a server-issued token, toggles the microphone, handles reconnect states, and leaves cleanly', async () => {
    await renderRoom();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Voice Room' })).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Join Voice Room' }));

    await waitFor(() => expect(screen.getByText('Connected · 1 in room')).toBeInTheDocument());
    const tokenCall = apiState.calls.find((call) => call.url === '/api/circles/circle-1/voice/token');
    expect(tokenCall?.options?.method).toBe('POST');
    expect(livekit.RoomMock).toHaveBeenCalledWith({ adaptiveStream: true, dynacast: true });
    expect(livekit.room.connect).toHaveBeenCalledWith(tokenInfo.url, tokenInfo.token, {
      autoSubscribe: true
    });
    expect(livekit.room.localParticipant.setMicrophoneEnabled).toHaveBeenCalledWith(true);
    expect(livekit.room.startAudio).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Mute microphone' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Unmute microphone' })).toBeInTheDocument()
    );
    expect(livekit.room.localParticipant.setMicrophoneEnabled).toHaveBeenLastCalledWith(false);

    act(() => livekit.emit('reconnecting'));
    expect(screen.getByText('Reconnecting…')).toBeInTheDocument();
    act(() => livekit.emit('reconnected'));
    expect(screen.getByText('Connected · 1 in room')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Leave Voice Room' }));
    await waitFor(() =>
      expect(
        screen.getByText('You left the voice room. Reconnect whenever you are ready.')
      ).toBeInTheDocument()
    );
    expect(livekit.room.disconnect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Reconnect to Voice' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reconnect to Voice' }));
    await waitFor(() => expect(screen.getByText('Connected · 1 in room')).toBeInTheDocument());
    expect(
      apiState.calls.filter((call) => call.url === '/api/circles/circle-1/voice/token')
    ).toHaveLength(2);
  });

  it('stays connected as a listener when microphone permission is denied', async () => {
    await renderRoom();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Voice Room' })).toBeInTheDocument()
    );

    const denied = new Error('denied');
    denied.name = 'NotAllowedError';
    livekit.room.localParticipant.setMicrophoneEnabled.mockRejectedValueOnce(denied);

    fireEvent.click(screen.getByRole('button', { name: 'Join Voice Room' }));

    await waitFor(() =>
      expect(
        screen.getByText(
          'Microphone access was denied. Allow microphone permission in your browser and try again.'
        )
      ).toBeInTheDocument()
    );
    expect(screen.getByText('Connected · 1 in room')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unmute microphone' })).toBeInTheDocument();
  });

  it('reports token access failures without faking a connection', async () => {
    apiState.tokenError = new apiState.ApiError(
      503,
      'VOICE_NOT_CONFIGURED',
      'Voice rooms are not configured on this server yet.'
    );
    await renderRoom();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Voice Room' })).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Join Voice Room' }));
    await waitFor(() =>
      expect(
        screen.getByText(
          'Voice rooms are not configured on this server yet. Add LiveKit credentials on the backend to enable live audio.'
        )
      ).toBeInTheDocument()
    );
    expect(screen.getByRole('button', { name: 'Reconnect to Voice' })).toBeInTheDocument();

    apiState.tokenError = new apiState.ApiError(
      403,
      'CIRCLE_MEMBERSHIP_REQUIRED',
      'You must be an active member of this circle.'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reconnect to Voice' }));
    await waitFor(() =>
      expect(
        screen.getByText('You do not have access to this private reading circle.')
      ).toBeInTheDocument()
    );
    expect(screen.queryByText(/Connected ·/)).not.toBeInTheDocument();
  });

  it('disconnects the LiveKit room when the component unmounts', async () => {
    await renderRoom();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Voice Room' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Join Voice Room' }));
    await waitFor(() => expect(screen.getByText('Connected · 1 in room')).toBeInTheDocument());

    cleanup();
    expect(livekit.room.disconnect).toHaveBeenCalled();
  });
});
