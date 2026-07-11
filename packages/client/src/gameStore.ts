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
  handCount: number;
  equip?: Card[];
  judgeCards: Card[];
  isCurrentPlayer: boolean;
}

export interface GameStore {
  players: PlayerState[];
  phase: string;
  currentPlayerId: string;
  myPlayerId: string;
  promptQueue: GamePrompt[];
  error: string | null;
  selectedPlayerId: string | null;
  selectedCardId: string | null;
  setMyPlayerId: (id: string) => void;
  setPlayers: (players: PlayerState[]) => void;
  addPlayer: (player: PlayerState) => void;
  updatePlayer: (playerId: string, updates: Partial<PlayerState>) => void;
  setPhase: (phase: string) => void;
  setCurrentPlayerId: (currentPlayerId: string) => void;
  enqueuePrompt: (prompt: GamePrompt) => void;
  dequeuePrompt: () => void;
  clearPrompts: () => void;
  setError: (error: string | null) => void;
  selectPlayer: (playerId: string | null) => void;
  selectCard: (cardId: string | null) => void;
  playCard: (cardId: string, targetIds: string[]) => void;
  discardCard: (cardIds: string[]) => void;
  pass: () => void;
  resetGame: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  players: [],
  phase: 'prepare',
  currentPlayerId: '',
  myPlayerId: '',
  promptQueue: [],
  error: null,
  selectedPlayerId: null,
  selectedCardId: null,

  setMyPlayerId: (id) => set({ myPlayerId: id }),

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

  enqueuePrompt: (prompt) =>
    set((state) => ({
      promptQueue: [...state.promptQueue, prompt],
    })),

  dequeuePrompt: () =>
    set((state) => ({
      promptQueue: state.promptQueue.slice(1),
    })),

  clearPrompts: () => set({ promptQueue: [] }),

  setError: (error) => set({ error }),

  selectPlayer: (playerId) =>
    set((state) => ({
      selectedPlayerId: state.selectedPlayerId === playerId ? null : playerId,
    })),

  selectCard: (cardId) =>
    set((state) => ({
      selectedCardId: state.selectedCardId === cardId ? null : cardId,
    })),

  playCard: (cardId, targetIds) => {
    const { promptQueue, dequeuePrompt } = get();
    if (promptQueue.length === 0) return;
    dequeuePrompt();
    set({ selectedCardId: null, selectedPlayerId: null });
  },

  discardCard: (cardIds) => {
    const { promptQueue, dequeuePrompt } = get();
    if (promptQueue.length === 0) return;
    dequeuePrompt();
    set({ selectedCardId: null });
  },

  pass: () => {
    const { promptQueue, dequeuePrompt } = get();
    if (promptQueue.length === 0) return;
    dequeuePrompt();
    set({ selectedCardId: null, selectedPlayerId: null });
  },

  resetGame: () =>
    set({
      players: [],
      phase: 'prepare',
      currentPlayerId: '',
      promptQueue: [],
      error: null,
      selectedPlayerId: null,
      selectedCardId: null,
    }),
}));

export const getPlayerById = (players: PlayerState[], playerId: string): PlayerState | undefined => {
  return players.find((p) => p.id === playerId);
};

export const maskOpponentHand = (players: PlayerState[], myPlayerId: string): PlayerState[] => {
  return players.map((p) => {
    if (p.id === myPlayerId) {
      return { ...p, handCount: p.hand.length };
    }
    return {
      ...p,
      hand: [],
      handCount: p.hand.length,
    };
  });
};
