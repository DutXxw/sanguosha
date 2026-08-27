import { describe, it, expect } from 'vitest';
import { findStaleEmptyRoomIds } from './roomGC.js';

describe('roomGC (F006 F2: 空房泄漏 GC)', () => {
  const NOW = 1_000_000;

  function snap(roomId: string, opts: { playerCount?: number; slots?: number; age: number }) {
    return {
      roomId,
      playerCount: opts.playerCount ?? 0,
      playerSlots: opts.slots ?? 0,
      createdAt: NOW - opts.age,
    };
  }

  it('空且超过 TTL 的房间被回收', () => {
    const rooms = [snap('match_1', { age: 15 * 60 * 1000 })];
    expect(findStaleEmptyRoomIds(rooms, NOW, 10 * 60 * 1000)).toEqual(['match_1']);
  });

  it('age 恰好等于 TTL 也回收（>= 语义）', () => {
    const ttl = 10 * 60 * 1000;
    const rooms = [snap('match_1', { age: ttl })];
    expect(findStaleEmptyRoomIds(rooms, NOW, ttl)).toEqual(['match_1']);
  });

  it('新鲜的空房保留', () => {
    const rooms = [snap('match_1', { age: 5 * 60 * 1000 })];
    expect(findStaleEmptyRoomIds(rooms, NOW, 10 * 60 * 1000)).toEqual([]);
  });

  it('有人（含断线占位）的房间永不误删，无论多老', () => {
    const rooms = [
      snap('occupied', { age: 999 * 60 * 1000, playerCount: 2, slots: 2 }),
      snap('disconnected_seats', { age: 999 * 60 * 1000, playerCount: 0, slots: 2 }),
    ];
    expect(findStaleEmptyRoomIds(rooms, NOW, 10 * 60 * 1000)).toEqual([]);
  });
});
