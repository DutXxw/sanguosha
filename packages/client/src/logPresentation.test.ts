// 体验优化⑥(BACKLOG,operator 2026-09-04 指示「右侧游戏日志可读性太差」):v1 分类着色。
// 分类纯函数单源(与组件分离,同 lineupUi 文化);完整结构化(时间戳/分组折叠)方向稿
// 批内给 operator 定夺,不擅自扩 v1 scope。
import { describe, it, expect } from 'vitest';
import { classifyLogTone } from './logPresentation';

describe('体验优化⑥:日志分类纯函数 classifyLogTone', () => {
  it('伤害/治疗/阵亡/胜利四类事件 tone 映射', () => {
    expect(classifyLogTone('⚔️ 玩家A → 玩家B 造成 2 点伤害')).toBe('damage');
    expect(classifyLogTone('💚 玩家B 回复 1 点体力')).toBe('heal');
    expect(classifyLogTone('💀 玩家B 阵亡')).toBe('death');
    expect(classifyLogTone('🏆 游戏结束！胜方: lord')).toBe('victory');
  });

  it('回合分隔与阶段弱化分型:🔄 第N回合开始=round,📖 进入=phase(高频降权)', () => {
    expect(classifyLogTone('🔄 第 3 回合开始')).toBe('round');
    expect(classifyLogTone('📖 玩家A 进入 出牌阶段')).toBe('phase');
  });

  it('换将(🔄 阵亡换将)与回合(🔄 第N回合开始)emoji 撞车正则区分', () => {
    expect(classifyLogTone('🔄 p1 阵亡换将:张飞 上场(前任 关羽,余 1 名替补)')).toBe('replace');
  });

  it('告警族(⚠️/❌/⌛/🚫)统一 warn;玩家动作族(🃏/✨/🌟/🎯/🗑️/📋)=action', () => {
    expect(classifyLogTone('⚠️ 杀 不能对自己使用')).toBe('warn');
    expect(classifyLogTone('❌ 操作失败')).toBe('warn');
    expect(classifyLogTone('⌛ 应答超时，已自动放弃')).toBe('warn');
    expect(classifyLogTone('🚫 放弃响应')).toBe('warn');
    expect(classifyLogTone('🃏 玩家A 使用 杀')).toBe('action');
    expect(classifyLogTone('✨ 使用技能: 制衡')).toBe('action');
    expect(classifyLogTone('📋 编队确认(出场序):刘备 → 关羽 → 张飞')).toBe('action');
  });

  it('未知前缀回落 neutral(系统消息类)', () => {
    expect(classifyLogTone('🔗 已连接到房间 r1')).toBe('neutral');
    expect(classifyLogTone('随便什么文本')).toBe('neutral');
  });
});
