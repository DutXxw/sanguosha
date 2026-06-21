import type { HeroDefinition } from '@sanguosha/shared';

const liubei: HeroDefinition = {
  id: 'liubei',
  name: '刘备',
  faction: 'shu',
  maxHp: 4,
  isLord: true,
  skills: [
    {
      id: 'rende',
      name: '仁德',
      description: '出牌阶段，你可以将任意数量的手牌交给其他角色，每回合以此法给出两张牌后，你回复1点体力',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'giveCards', min: 1 }],
      effect: [
        {
          type: 'conditional',
          condition: 'givenCardsThisRound >= 2',
          effect: { type: 'heal', value: 1 },
        },
      ],
    },
    {
      id: 'jijiang',
      name: '激将',
      description: '主公技，当你需要使用或打出杀时，你可以令其他蜀势力角色打出一张杀',
      type: 'zhu',
      trigger: 'cardUsed',
      filter: { cardName: '杀', needPlay: true },
      effect: [{ type: 'askFactionPlay', faction: 'shu', cardName: '杀' }],
    },
  ],
};

const caocao: HeroDefinition = {
  id: 'caocao',
  name: '曹操',
  faction: 'wei',
  maxHp: 4,
  isLord: true,
  skills: [
    {
      id: 'jianxiong',
      name: '奸雄',
      description: '当你受到伤害后，你可以获得对你造成伤害的牌',
      type: 'passive',
      trigger: 'damageAfter',
      effect: [{ type: 'gainDamageCard' }],
    },
    {
      id: 'hujia',
      name: '护驾',
      description: '主公技，当你需要使用或打出闪时，你可以令其他魏势力角色打出一张闪',
      type: 'zhu',
      trigger: 'cardUsed',
      filter: { cardName: '闪', needPlay: true },
      effect: [{ type: 'askFactionPlay', faction: 'wei', cardName: '闪' }],
    },
  ],
};

const sunquan: HeroDefinition = {
  id: 'sunquan',
  name: '孙权',
  faction: 'wu',
  maxHp: 4,
  isLord: true,
  skills: [
    {
      id: 'zhiheng',
      name: '制衡',
      description: '出牌阶段限一次，你可以弃置任意数量的手牌，然后摸等量的牌',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'discardCards', min: 1 }],
      effect: [{ type: 'drawCards', count: 'equalDiscarded' }],
    },
    {
      id: 'jiuyuan',
      name: '救援',
      description: '主公技，当其他吴势力角色对你使用桃时，你额外回复1点体力',
      type: 'zhu',
      trigger: 'healAfter',
      filter: { sourceFaction: 'wu', notSelf: true },
      effect: [{ type: 'heal', value: 1 }],
    },
  ],
};

const zhangjiao: HeroDefinition = {
  id: 'zhangjiao',
  name: '张角',
  faction: 'qun',
  maxHp: 3,
  skills: [
    {
      id: 'leiji',
      name: '雷击',
      description: '当你使用或打出闪时，你可以令一名其他角色进行判定，若结果为黑桃，你对该角色造成2点雷电伤害',
      type: 'passive',
      trigger: 'cardResolved',
      filter: { cardName: '闪' },
      cost: [{ type: 'chooseTarget', count: 1 }],
      effect: [
        {
          type: 'judge',
          then: { suit: 'spade', effect: { type: 'damage', value: 2, element: 'thunder' } },
        },
      ],
    },
    {
      id: 'guidao',
      name: '鬼道',
      description: '当一名角色的判定牌生效前，你可以打出一张黑色手牌代替之',
      type: 'passive',
      trigger: 'judgeBefore',
      cost: [{ type: 'playCard', filter: { color: 'black' } }],
      effect: [{ type: 'replaceJudgeCard' }],
    },
    {
      id: 'huangtian',
      name: '黄天',
      description: '主公技，其他群势力角色的出牌阶段限一次，该角色可以将一张闪或闪电交给你',
      type: 'zhu',
      trigger: 'phaseStart:play',
      filter: { sourceFaction: 'qun', notSelf: true },
      effect: [{ type: 'giveCard', filter: { cardNames: ['闪', '闪电'] } }],
    },
  ],
};

const huatuo: HeroDefinition = {
  id: 'huatuo',
  name: '华佗',
  faction: 'qun',
  maxHp: 3,
  skills: [
    {
      id: 'qingnang',
      name: '青囊',
      description: '出牌阶段限一次，你可以弃置一张手牌，然后令一名已受伤角色回复1点体力',
      type: 'active',
      trigger: 'phaseStart:play',
      cost: [{ type: 'discardCards', min: 1, max: 1 }],
      effect: [{ type: 'chooseTarget', count: 1, filter: { injured: true } }, { type: 'heal', value: 1 }],
    },
    {
      id: 'jijiu',
      name: '急救',
      description: '你的回合外，你可以将一张红色手牌当桃使用',
      type: 'passive',
      trigger: 'cardUsed',
      filter: { cardName: '桃', needPlay: true, outOfTurn: true },
      cost: [{ type: 'playCard', filter: { color: 'red' } }],
      effect: [{ type: 'playAs', cardName: '桃' }],
    },
  ],
};

export const STANDARD_HEROES: HeroDefinition[] = [
  liubei,
  caocao,
  sunquan,
  zhangjiao,
  huatuo,
];

export function getHeroById(id: string): HeroDefinition | undefined {
  return STANDARD_HEROES.find((h) => h.id === id);
}
