// src/services/ai.service.ts

import { backendUrl } from '../lib/api';
import { getStoredSession } from '../lib/sessionStorage';

export type AIItemKind = 'product' | 'service';

export type AISellerKind = 'shop' | 'provider' | 'individual' | 'institution';

export type AISeller = {
  id: string;
  shopId?: string | null;
  name: string;
  kind: AISellerKind;
  avatarUrl?: string | null;
  logoUrl?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  area?: string | null;
  city?: string | null;
  description?: string | null;
  isVerified?: boolean;
  phone?: string | null;
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number | null;
};

export type AIItem = {
  id: string;
  kind: AIItemKind;
  title: string;
  description?: string | null;
  price?: number | null;
  currency: string;
  priceType?: string | null;
  imageUrl?: string | null;
  images: string[];
  category?: string | null;
  area?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  inStock?: boolean;
  distanceKm?: number | null;
  seller?: AISeller | null;
  specifications?: Record<string, unknown>;
  video?: string | null;
  videoThumbnail?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type AIContext = {
  screen?: string;
  itemId?: string;
  itemKind?: AIItemKind;
  query?: string;
  userName?: string;
  location?: {
    latitude?: number;
    longitude?: number;
    city?: string | null;
    area?: string | null;
  } | null;
};

export type AIHistoryTurn = {
  role: 'user' | 'assistant';
  content: string;
};

export type AIStreamHandlers = {
  onStatus?: (stage: string) => void;
  onToken?: (text: string) => void;
  onItems?: (items: AIItem[]) => void;
  onSellers?: (sellers: AISeller[]) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
};

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function streamAIChat(params: {
  message: string;
  history?: AIHistoryTurn[];
  context?: AIContext;
  handlers: AIStreamHandlers;
}): Promise<() => void> {
  const { message, history = [], context, handlers } = params;

  let session = null;
  try {
    session = await getStoredSession();
  } catch {
    session = null;
  }

  const xhr = new XMLHttpRequest();
  xhr.open('POST', backendUrl('/ai/chat'));
  xhr.setRequestHeader('Content-Type', 'application/json');
  xhr.setRequestHeader('Accept', 'text/event-stream');
  if (session?.access_token) {
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
  }

  let consumed = 0;
  let buffer = '';
  let finished = false;
  let sawError = false;

  const fail = (text: string) => {
    if (finished) return;
    sawError = true;
    finished = true;
    handlers.onError?.(text);
  };

  const dispatch = (event: string, raw: string) => {
    if (!raw) return;
    const data = safeJson(raw);
    if (!data || typeof data !== 'object') return;
    const payload = data as Record<string, any>;

    if (event === 'token' && typeof payload.text === 'string') {
      handlers.onToken?.(payload.text);
      return;
    }
    if (event === 'status' && typeof payload.stage === 'string') {
      handlers.onStatus?.(payload.stage);
      return;
    }
    if (event === 'items' && Array.isArray(payload.items)) {
      handlers.onItems?.(payload.items as AIItem[]);
      return;
    }
    if (event === 'sellers' && Array.isArray(payload.sellers)) {
      handlers.onSellers?.(payload.sellers as AISeller[]);
      return;
    }
    if (event === 'error' && typeof payload.message === 'string') {
      fail(payload.message);
      return;
    }
    if (event === 'done') {
      if (!finished) {
        finished = true;
        handlers.onDone?.();
      }
    }
  };

  const processBuffer = () => {
    let separator = buffer.indexOf('\n\n');
    while (separator !== -1) {
      const block = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      let event = 'message';
      const dataLines: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      dispatch(event, dataLines.join('\n'));
      separator = buffer.indexOf('\n\n');
    }
  };

  xhr.onprogress = () => {
    const text = xhr.responseText ?? '';
    if (text.length <= consumed) return;
    buffer += text.slice(consumed).replace(/\r\n/g, '\n');
    consumed = text.length;
    processBuffer();
  };

  xhr.onload = () => {
    if (xhr.responseText) {
      buffer += xhr.responseText.slice(consumed).replace(/\r\n/g, '\n');
      consumed = xhr.responseText.length;
      if (buffer.trim() && !buffer.endsWith('\n\n')) buffer += '\n\n';
      processBuffer();
    }

    if (xhr.status >= 400) {
      const parsed = safeJson(xhr.responseText ?? '') as
        | { error?: string; message?: string }
        | null;
      fail(
        parsed?.error ||
          parsed?.message ||
          `Muno AI request failed (${xhr.status}).`
      );
      return;
    }

    if (!finished && !sawError) {
      finished = true;
      handlers.onDone?.();
    }
  };

  xhr.onerror = () => {
    fail('Could not reach Muno AI. Check your connection and try again.');
  };

  xhr.ontimeout = () => {
    fail('Muno AI took too long to respond. Please try again.');
  };

  xhr.send(
    JSON.stringify({
      message,
      history,
      context,
    })
  );

  return () => {
    finished = true;
    try {
      xhr.abort();
    } catch {
      /* noop */
    }
  };
}
