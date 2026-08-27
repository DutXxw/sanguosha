import { describe, it, expect } from 'vitest';
import { MatchQueue } from './MatchQueue.js';

describe('MatchQueue (F006 Phase 1: 1v1 快速匹配)', () => {
  function setup() {
    const createdRooms: Array<{ roomId: string; mode: string }> = [];
    const queue = new MatchQueue((roomId, mode) => {
      createdRooms.push({ roomId, mode });
    });
    return { queue, createdRooms };
  }

  it('单人加入 → 排队等待，不成局', () => {
    const { queue, createdRooms } = setup();

    const result = queue.join('s1', 'Player1');

    expect(result.status).toBe('queued');
    expect(createdRooms).toHaveLength(0);
  });

  it('双人先后加入 → 第二人触发成局，双方拿到同一 roomId', () => {
    const { queue, createdRooms } = setup();

    const r1 = queue.join('s1', 'Player1');
    expect(r1.status).toBe('queued');

    const r2 = queue.join('s2', 'Player2');
    expect(r2.status).toBe('matched');
    if (r2.status !== 'matched') return;

    // 双方 socketIds 都在结果里，房号一致且带前缀
    expect(r2.socketIds.sort()).toEqual(['s1', 's2']);
    expect(r2.roomId.startsWith('match_')).toBe(true);

    // roomFactory 以正确 mode 调用恰好一次
    expect(createdRooms).toEqual([{ roomId: r2.roomId, mode: '1v1' }]);
  });

  it('成局后队列清空，第三人是新的等待者', () => {
    const { queue, createdRooms } = setup();
    queue.join('s1', 'P1');
    queue.join('s2', 'P2');

    const r3 = queue.join('s3', 'P3');
    expect(r3.status).toBe('queued');
    expect(createdRooms).toHaveLength(1);

    const r4 = queue.join('s4', 'P4');
    expect(r4.status).toBe('matched');
    if (r4.status !== 'matched') return;
    expect(r4.socketIds.sort()).toEqual(['s3', 's4']);
    expect(r4.roomId).not.toBe(createdRooms[0].roomId);
  });

  it('cancel 后出队，返回所排的 mode；未排队者返回 null', () => {
    const { queue, createdRooms } = setup();
    queue.join('s1', 'P1');

    expect(queue.cancel('s1')).toBe('1v1');
    expect(queue.cancel('never_joined')).toBeNull();

    const r = queue.join('s2', 'P2');
    expect(r.status).toBe('queued');
    expect(createdRooms).toHaveLength(0);
  });

  it('同一 socketId 重复 join 幂等（不占两个队列位）', () => {
    const { queue } = setup();
    queue.join('s1', 'P1');
    queue.join('s1', 'P1');

    expect(queue.getQueueLength()).toBe(1);
  });

  it('不同 mode 分道排队，互不匹配', () => {
    const { queue, createdRooms } = setup();
    queue.join('s1', 'P1', '1v1');
    const r = queue.join('s2', 'P2', 'identity-5');

    expect(r.status).toBe('queued');
    expect(createdRooms).toHaveLength(0);
    expect(queue.getQueueLength('1v1')).toBe(1);
    expect(queue.getQueueLength('identity-5')).toBe(1);
  });
});
