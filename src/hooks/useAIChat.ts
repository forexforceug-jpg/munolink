// src/hooks/useAIChat.ts

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  streamAIChat,
  type AIContext,
  type AIHistoryTurn,
  type AIItem,
  type AISeller,
} from '../services/ai.service';

export type AIChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  items: AIItem[];
  sellers: AISeller[];
  status: 'streaming' | 'done' | 'error';
  error?: string;
};

let messageCounter = 0;

function makeId(): string {
  messageCounter += 1;
  return `ai-${Date.now()}-${messageCounter}`;
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return existing;
  const map = new Map(existing.map((entry) => [entry.id, entry]));
  for (const entry of incoming) {
    if (entry?.id) map.set(entry.id, entry);
  }
  return [...map.values()];
}

export function useAIChat(params: { context?: AIContext; enabled?: boolean }) {
  const { context, enabled = true } = params;
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [status, setStatus] = useState<string>('');

  const messagesRef = useRef<AIChatMessage[]>([]);
  const contextRef = useRef<AIContext | undefined>(context);
  const cancelRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelRef.current?.();
      cancelRef.current = null;
    };
  }, []);

  const updateAssistant = useCallback(
    (id: string, updater: (message: AIChatMessage) => AIChatMessage) => {
      setMessages((previous) =>
        previous.map((message) => (message.id === id ? updater(message) : message))
      );
    },
    []
  );

  const stop = useCallback(() => {
    cancelRef.current?.();
    cancelRef.current = null;
    setIsStreaming(false);
    setStatus('');
    setMessages((previous) => {
      const last = previous[previous.length - 1];
      if (!last || last.role !== 'assistant' || last.status !== 'streaming') {
        return previous;
      }
      return previous.map((message) =>
        message.id === last.id ? { ...message, status: 'done' as const } : message
      );
    });
  }, []);

  const reset = useCallback(() => {
    cancelRef.current?.();
    cancelRef.current = null;
    setMessages([]);
    setIsStreaming(false);
    setStatus('');
  }, []);

  const send = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || !enabled || isStreaming) return;

      const history: AIHistoryTurn[] = messagesRef.current
        .filter((message) => message.status === 'done' && message.text.trim())
        .slice(-12)
        .map((message) => ({ role: message.role, content: message.text }));

      const userMessage: AIChatMessage = {
        id: makeId(),
        role: 'user',
        text,
        items: [],
        sellers: [],
        status: 'done',
      };
      const assistantId = makeId();
      const assistantMessage: AIChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        items: [],
        sellers: [],
        status: 'streaming',
      };

      setMessages((previous) => [...previous, userMessage, assistantMessage]);
      setIsStreaming(true);
      setStatus('thinking');

      try {
        const cancel = await streamAIChat({
          message: text,
          history,
          context: contextRef.current,
          handlers: {
            onStatus: (stage) => {
              if (mountedRef.current) setStatus(stage);
            },
            onToken: (token) => {
              if (!mountedRef.current) return;
              updateAssistant(assistantId, (message) => ({
                ...message,
                text: message.text + token,
              }));
            },
            onItems: (items) => {
              if (!mountedRef.current) return;
              updateAssistant(assistantId, (message) => ({
                ...message,
                items: mergeById(message.items, items),
              }));
            },
            onSellers: (sellers) => {
              if (!mountedRef.current) return;
              updateAssistant(assistantId, (message) => ({
                ...message,
                sellers: mergeById(message.sellers, sellers),
              }));
            },
            onError: (message) => {
              if (!mountedRef.current) return;
              updateAssistant(assistantId, (current) => ({
                ...current,
                status: 'error',
                error: message,
                text:
                  current.text.trim() ||
                  "I couldn't complete that request. Please try again.",
              }));
              setIsStreaming(false);
              setStatus('');
            },
            onDone: () => {
              if (!mountedRef.current) return;
              updateAssistant(assistantId, (message) => ({
                ...message,
                status: message.status === 'error' ? 'error' : 'done',
              }));
              setIsStreaming(false);
              setStatus('');
            },
          },
        });
        if (mountedRef.current) cancelRef.current = cancel;
      } catch (error) {
        if (!mountedRef.current) return;
        updateAssistant(assistantId, (message) => ({
          ...message,
          status: 'error',
          error:
            error instanceof Error ? error.message : 'Muno AI is unavailable right now.',
        }));
        setIsStreaming(false);
        setStatus('');
      }
    },
    [enabled, isStreaming, updateAssistant]
  );

  return {
    messages,
    isStreaming,
    status,
    send,
    stop,
    reset,
  };
}
