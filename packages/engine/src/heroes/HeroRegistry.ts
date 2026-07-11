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