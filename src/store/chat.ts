import { create } from 'zustand';

/** How long a typing indicator stays without a fresh "typing" event. */
export const TYPING_TTL_MS = 6000;

interface ChatUiState {
  connected: boolean;
  /** Customer floating panel. */
  widgetOpen: boolean;
  /** The thread on screen right now (no toasts, auto mark-as-read). */
  activeConversationId: string | null;
  /** Customer widget: open this conversation / staff member when the panel opens. */
  pendingStaffId: string | null;
  /** Customer widget: the booking this chat is about (shows its receipt bar). */
  bookingId: string | null;
  typing: Record<string, { name: string; until: number }>;
  setConnected: (connected: boolean) => void;
  openWidget: (opts?: { staffId?: string; conversationId?: string; bookingId?: string }) => void;
  closeWidget: () => void;
  setActive: (conversationId: string | null) => void;
  setTyping: (conversationId: string, name: string, typing: boolean) => void;
  clearPendingStaff: () => void;
}

export const useChatStore = create<ChatUiState>()((set) => ({
  connected: false,
  widgetOpen: false,
  activeConversationId: null,
  pendingStaffId: null,
  bookingId: null,
  typing: {},
  setConnected: (connected) => set({ connected }),
  openWidget: (opts) =>
    set((s) => ({
      widgetOpen: true,
      pendingStaffId: opts?.staffId ?? null,
      activeConversationId: opts?.conversationId ?? s.activeConversationId,
      bookingId: opts?.bookingId ?? (opts?.conversationId ? null : s.bookingId),
    })),
  closeWidget: () => set({ widgetOpen: false, activeConversationId: null, bookingId: null }),
  setActive: (activeConversationId) => set({ activeConversationId }),
  clearPendingStaff: () => set({ pendingStaffId: null }),
  setTyping: (conversationId, name, typing) =>
    set((s) => {
      const next = { ...s.typing };
      if (typing) next[conversationId] = { name, until: Date.now() + TYPING_TTL_MS };
      else delete next[conversationId];
      return { typing: next };
    }),
}));
