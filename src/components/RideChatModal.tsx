import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppModeConfig } from '../config';
import { db } from '../firebase';
import type { RideMessage } from '../types';
import { logButtonAction } from '../utils/alerts';

interface RideChatModalProps {
  rideId: string;
  config: AppModeConfig;
  messages: RideMessage[];
  currentUid: string;
  currentName: string;
  otherName: string;
  isDriver: boolean;
  onClose: () => void;
}

export function RideChatModal({
  rideId,
  config,
  messages,
  currentUid,
  currentName,
  otherName,
  isDriver,
  onClose,
}: RideChatModalProps) {
  const { t } = config;
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const markedReadIdsRef = useRef<Set<string>>(new Set());

  // Mark incoming messages as read immediately when chat is open
  useEffect(() => {
    for (const msg of messages) {
      if (
        msg.senderId !== currentUid &&
        !msg.isRead &&
        !markedReadIdsRef.current.has(msg.id)
      ) {
        markedReadIdsRef.current.add(msg.id);
        void updateDoc(doc(db, 'rides', rideId, 'messages', msg.id), {
          isRead: true,
        }).catch(() => {
          markedReadIdsRef.current.delete(msg.id);
        });
      }
    }
  }, [messages, currentUid, rideId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim().slice(0, 280);
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    const path = `rides/${rideId}/messages`;
    try {
      await addDoc(collection(db, path), {
        rideId,
        senderId: currentUid,
        senderName: currentName.slice(0, 80) || 'User',
        text,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      console.error('Chat message send failed:', err);
      setSendError(t.backendErrorBanner);
    } finally {
      setSending(false);
    }
  };

  const quickReplies = isDriver ? t.driverQuickReplies : t.passengerQuickReplies;

  return (
    <div className="absolute inset-0 z-[750] flex flex-col bg-white">
      <div className="pt-safe flex items-center justify-between border-b border-neutral-200 px-4 pb-3.5">
        <div>
          <h3 className="text-xl font-extrabold text-neutral-950">
            {otherName || (isDriver ? t.rolePassenger : t.roleDriver)}
          </h3>
          <p className="text-base text-neutral-500">{t.liveMessagesSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            logButtonAction('Cerrar chat');
            onClose();
          }}
          aria-label={t.close}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-900"
        >
          <X className="h-6 w-6" />
        </button>
      </div>

      {sendError && (
        <div className="bg-red-600 px-4 py-2 text-center text-xs font-extrabold text-white">
          {sendError}
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto bg-neutral-50 p-4">
        {messages.length === 0 && (
          <p className="pt-10 text-center text-base text-neutral-500">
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
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-base font-medium ${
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

      <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-neutral-200 bg-white px-4 py-2.5">
        {quickReplies.map((reply) => (
          <button
            key={reply}
            type="button"
            onClick={() => {
              logButtonAction(`Mensaje rápido: ${reply}`);
              void sendMessage(reply);
            }}
            className="h-11 shrink-0 rounded-xl bg-neutral-100 px-3.5 text-base font-semibold text-neutral-900 active:bg-neutral-200 whitespace-nowrap"
          >
            {reply}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          logButtonAction('Enviar mensaje chat');
          void sendMessage(draft);
        }}
        className="pb-safe flex items-center gap-2.5 border-t border-neutral-100 bg-white px-4 pt-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.chatPlaceholder}
          className="h-14 flex-1 rounded-2xl bg-neutral-100 px-4 text-base text-neutral-950 focus:outline-none focus:ring-2 focus:ring-[#00A651]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label={t.message}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#00A651] text-white disabled:opacity-40"
        >
          <Send className="h-6 w-6" />
        </button>
      </form>
    </div>
  );
}
