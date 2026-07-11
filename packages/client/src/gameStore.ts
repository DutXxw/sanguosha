import { create } from 'zustand';
import { Card, GamePrompt } from './socketClient';

export interface PlayerState {
  id: string;
  name: string;
  heroId: string;
  faction: string;
  hp: number;
  maxHp: number;
  hand: Card[];
  equip?: Card[];
  judgeCards: Card[];
  isCurrentPlayer: boolean;
}

export interface GameStore {
  players: PlayerState[];
  phase: string;
  currentPlayerId: string;
  pendingPrompt: GamePrompt | null;
  error: string | null;
  selectedPlayerId: string | null;
  setPlayers: (players: PlayerState[]) => void;
  addPlayer: (player: PlayerState) => void;
  updatePlayer: (playerId: string, updates: Partial<PlayerState>) => void;
  setPhase: (phase: string) => void;
  setCurrentPlayerId: (currentPlayerId: string) => void;
  setPendingPrompt: (prompt: GamePrompt | null) => void;
  setError: (error: string | null) => void;
  selectPlayer: (playerId: string | null) => void;
  // Player actions
  playCard: (cardId: string, targetIds: string[]) => void;
  discardCard: (cardId: string) => void;
  respondCard: (cardId: string) => void;
  useSkill: (skillId: string, targetIds: string[]) => void;
  pass: () => void;
  // Prompt responses
  handlePromptResponse: (cardId?: string, targetIds?: string[]) => void;
  cancelPrompt: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  players: [],
  phase: 'prepare',
  currentPlayerId: '',
  pendingPrompt: null,
  error: null,
  selectedPlayerId: null,

  setPlayers: (players) => set({ players }),

  addPlayer: (player) =>
    set((state) => ({
      players: [...state.players, player],
    })),

  updatePlayer: (playerId, updates) =>
    set((state) => ({
      players: state.players.map((p) =>
        p.id === playerId ? { ...p, ...updates } : p
      ),
    })),

  setPhase: (phase) => set({ phase }),

  setCurrentPlayerId: (currentPlayerId) => set({ currentPlayerId }),

  setPendingPrompt: (prompt) => set({ pendingPrompt: prompt }),

  setError: (error) => set({ error }),

  selectPlayer: (playerId) => set({ selectedPlayerId: playerId }),

  // Player actions
  playCard: (cardId, targetIds) => {
    const { pendingPrompt } = get();
    if (!pendingPrompt) return;

    if (pendingPrompt.type === 'playCard' || pendingPrompt.type === 'respondCard') {
      get().handlePromptResponse(cardId, targetIds);
    }
  },

  discardCard: (cardId) => {
    const { pendingPrompt } = get();
    if (!pendingPrompt) return;

    if (pendingPrompt.type === 'discard') {
      get().setPendingPrompt(null);
    }
  },

  respondCard: (cardId) => {
    const { pendingPrompt } = get();
    if (!pendingPrompt) return;

    if (pendingPrompt.type === 'respondCard') {
      get().handlePromptResponse(cardId, []);
    }
  },

  useSkill: (skillId, targetIds) => {
    const { pendingPrompt } = get();
    if (!pendingPrompt) return;

    if (pendingPrompt.type === 'useSkill') {
      get().handlePromptResponse(undefined, targetIds);
    }
  },

  pass: () => {
    get().handlePromptResponse();
  },

  // Prompt responses
  handlePromptResponse: (cardId?: string, targetIds?: string[]) => {
    const { pendingPrompt } = get();
    if (!pendingPrompt || pendingPrompt.type === 'discard') return;

    setTimeout(() => {
      get().setPendingPrompt(null);
    }, 500);

    if (pendingPrompt.type === 'playCard') {
      get().playCard(cardId!, targetIds || []);
    } else if (pendingPrompt.type === 'respondCard') {
      get().respondCard(cardId!);
    } else if (pendingPrompt.type === 'useSkill') {
      get().useSkill('skill_placeholder', targetIds || []);
    } else if (pendingPrompt.type === 'chooseTarget') {
      get().playCard(cardId!, targetIds || []);
    }
  },

  cancelPrompt: () => {
    set({ pendingPrompt: null, error: null });
  },
}));

export const getPlayerById = (players: PlayerState[], playerId: string): PlayerState | undefined => {
  return players.find((p) => p.id === playerId);
};
