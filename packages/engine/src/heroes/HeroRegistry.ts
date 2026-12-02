import type { HeroDefinition, SkillDefinition } from '@sanguosha/shared';

export class HeroRegistry {
  private heroes = new Map<string, HeroDefinition>();

  register(definition: HeroDefinition): void {
    const errors = validateHeroDefinition(definition);
    if (errors.length > 0) {
      throw new Error(`Invalid hero definition: ${errors.join(', ')}`);
    }
    this.heroes.set(definition.id, definition);
  }

  registerMany(definitions: HeroDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  getHero(id: string): HeroDefinition | undefined {
    return this.heroes.get(id);
  }

  getAll(): HeroDefinition[] {
    return Array.from(this.heroes.values());
  }

  has(id: string): boolean {
    return this.heroes.has(id);
  }

  remove(id: string): boolean {
    return this.heroes.delete(id);
  }

  clear(): void {
    this.heroes.clear();
  }

  size(): number {
    return this.heroes.size;
  }
}

/**
 * 校验规则从宽(允许性注释,reviewer 000354 批1 复审 nit② 兑现):modify+effect
 * 同技承载是**合法 DSL 形态非漏检**——F052 界关羽武圣①转化(effect)+②距离豁免
 * (modify)同技声明为全仓首例;getActiveModifiers 只读 modify 存在性+type 匹配,
 * 不看 skill.type(恒常语义),effect/trigger 走各自通道,互不参与对方推导。
 * 后人勿在此加「modify 与 effect/trigger 互斥」类收紧(会合法技能误拒)。
 */
export function validateHeroDefinition(hero: HeroDefinition): string[] {
  const errors: string[] = [];

  if (!hero.id || hero.id.trim() === '') {
    errors.push('id is required');
  }
  if (!hero.name || hero.name.trim() === '') {
    errors.push('name is required');
  }
  if (!hero.faction || !['wei', 'shu', 'wu', 'qun', 'god'].includes(hero.faction)) {
    errors.push(`invalid faction: ${hero.faction}`);
  }
  if (!hero.maxHp || hero.maxHp < 1 || hero.maxHp > 10) {
    errors.push(`maxHp must be 1-10, got ${hero.maxHp}`);
  }
  if (!hero.skills || hero.skills.length === 0) {
    errors.push('at least one skill is required');
  }

  for (const skill of hero.skills) {
    const skillErrors = validateSkillDefinition(skill);
    errors.push(...skillErrors);
  }

  return errors;
}

export function validateSkillDefinition(skill: SkillDefinition): string[] {
  const errors: string[] = [];

  if (!skill.id || skill.id.trim() === '') {
    errors.push(`skill id is required`);
  }
  if (!skill.name || skill.name.trim() === '') {
    errors.push(`skill ${skill.id}: name is required`);
  }
  if (!skill.description || skill.description.trim() === '') {
    errors.push(`skill ${skill.id}: description is required`);
  }

  const validTypes = ['active', 'passive', 'locked', 'limited', 'awakening', 'zhuanhuan', 'zhu'];
  if (!skill.type || !validTypes.includes(skill.type)) {
    errors.push(`skill ${skill.id}: invalid type "${skill.type}"`);
  }

  return errors;
}