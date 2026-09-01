import React, { useState, useCallback } from 'react';
import type { HeroDefinition, SkillDefinition, Faction, Gender, SkillType } from '@sanguosha/shared';

/**
 * 武将编辑器(批④:38 处内联样式迁往 styles/screens.css 的 sg-editor__* 类,2026-09-02)。
 * 表单/导出/导入逻辑零变更;共享 inputStyle/labelStyle 对象由 .sg-editor__input/
 * .sg-editor__label 类承载。色值收敛:删除红→--sg-color-danger、下载绿→--sg-color-targeted、
 * 导入橙→--sg-color-selected、导出蓝→--sg-color-info(新令牌)。
 */

const FACTIONS: { value: Faction; label: string }[] = [
  { value: 'shu', label: '蜀' },
  { value: 'wei', label: '魏' },
  { value: 'wu', label: '吴' },
  { value: 'qun', label: '群' },
  { value: 'god', label: '神' },
];

const SKILL_TYPES: { value: SkillType; label: string }[] = [
  { value: 'active', label: '主动技' },
  { value: 'passive', label: '被动技' },
  { value: 'locked', label: '锁定技' },
  { value: 'limited', label: '限定技' },
  { value: 'awakening', label: '觉醒技' },
  { value: 'zhuanhuan', label: '转换技' },
  { value: 'zhu', label: '主公技' },
];

const EFFECT_TYPES = [
  'damage', 'heal', 'drawCards', 'discardCards', 'playAs', 'judge',
  'giveCard', 'gainCard', 'replaceJudgeCard', 'askFactionPlay',
  'chooseTarget', 'conditional', 'recast', 'mark', 'turnOver',
  'transformCard', 'addSkill', 'removeSkill',
];

interface SkillForm extends Partial<SkillDefinition> {
  costJson?: string;
  effectJson?: string;
}

const emptySkill: SkillForm = {
  id: '',
  name: '',
  description: '',
  type: 'active',
  trigger: 'phaseStart:play',
  costJson: '',
  effectJson: '',
};

export function HeroEditor() {
  const [hero, setHero] = useState<HeroDefinition>({
    id: '',
    name: '',
    faction: 'shu',
    maxHp: 4,
    gender: 'male',
    isLord: false,
    skills: [],
  });

  const [skills, setSkills] = useState<SkillForm[]>([{ ...emptySkill }]);
  const [errors, setErrors] = useState<string[]>([]);
  const [jsonOutput, setJsonOutput] = useState('');
  const [importJson, setImportJson] = useState('');

  const updateHero = useCallback(<K extends keyof HeroDefinition>(key: K, value: HeroDefinition[K]) => {
    setHero((prev) => ({ ...prev, [key]: value }));
  }, []);

  const updateSkill = useCallback((index: number, field: keyof SkillForm, value: string) => {
    setSkills((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  }, []);

  const addSkill = useCallback(() => {
    setSkills((prev) => [...prev, { ...emptySkill }]);
  }, []);

  const removeSkill = useCallback((index: number) => {
    setSkills((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const buildHeroDefinition = useCallback((): HeroDefinition | null => {
    const errs: string[] = [];

    if (!hero.id.trim()) errs.push('武将 ID 不能为空');
    if (!hero.name.trim()) errs.push('武将名称不能为空');
    if (hero.maxHp < 1 || hero.maxHp > 10) errs.push('体力值必须在 1-10 之间');

    const parsedSkills: SkillDefinition[] = [];
    skills.forEach((sf, i) => {
      if (!sf.id?.trim()) { errs.push(`技能 ${i + 1}: ID 不能为空`); return; }
      if (!sf.name?.trim()) { errs.push(`技能 ${i + 1}: 名称不能为空`); return; }
      if (!sf.description?.trim()) { errs.push(`技能 ${i + 1}: 描述不能为空`); return; }

      const skill: SkillDefinition = {
        id: sf.id,
        name: sf.name,
        description: sf.description,
        type: (sf.type as SkillType) || 'active',
      };
      if (sf.trigger) skill.trigger = sf.trigger;
      if (sf.costJson?.trim()) {
        try {
          skill.cost = JSON.parse(sf.costJson);
        } catch {
          errs.push(`技能 ${i + 1}: cost JSON 解析失败`);
        }
      }
      if (sf.effectJson?.trim()) {
        try {
          skill.effect = JSON.parse(sf.effectJson);
        } catch {
          errs.push(`技能 ${i + 1}: effect JSON 解析失败`);
        }
      }
      parsedSkills.push(skill);
    });

    setErrors(errs);
    if (errs.length > 0) return null;

    return { ...hero, skills: parsedSkills };
  }, [hero, skills]);

  const handleExport = useCallback(() => {
    const def = buildHeroDefinition();
    if (def) {
      setJsonOutput(JSON.stringify(def, null, 2));
    }
  }, [buildHeroDefinition]);

  const handleDownload = useCallback(() => {
    const def = buildHeroDefinition();
    if (!def) return;
    const blob = new Blob([JSON.stringify(def, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${def.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [buildHeroDefinition]);

  const handleImport = useCallback(() => {
    try {
      const parsed = JSON.parse(importJson) as HeroDefinition;
      if (!parsed.id || !parsed.name) {
        setErrors(['导入的 JSON 缺少 id 或 name']);
        return;
      }
      setHero({
        id: parsed.id,
        name: parsed.name,
        faction: parsed.faction || 'qun',
        maxHp: parsed.maxHp || 4,
        gender: parsed.gender,
        isLord: parsed.isLord,
        skills: [],
      });
      setSkills((parsed.skills || []).map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        type: s.type,
        trigger: s.trigger,
        costJson: s.cost ? JSON.stringify(s.cost, null, 2) : '',
        effectJson: s.effect ? JSON.stringify(s.effect, null, 2) : '',
      })));
      setErrors([]);
      setImportJson('');
    } catch {
      setErrors(['JSON 解析失败']);
    }
  }, [importJson]);

  return (
    <div className="sg-editor__page">
      <h1 className="sg-editor__title">📝 武将编辑器</h1>

      <div className="sg-editor__row">
        <div className="sg-editor__field sg-editor__field--grow">
          <label className="sg-editor__label">武将 ID</label>
          <input className="sg-editor__input" value={hero.id} onChange={(e) => updateHero('id', e.target.value)} placeholder="例: custom-hero" />
        </div>
        <div className="sg-editor__field sg-editor__field--grow">
          <label className="sg-editor__label">武将名称</label>
          <input className="sg-editor__input" value={hero.name} onChange={(e) => updateHero('name', e.target.value)} placeholder="例: 奉孝" />
        </div>
      </div>

      <div className="sg-editor__row">
        <div className="sg-editor__field">
          <label className="sg-editor__label">势力</label>
          <select className="sg-editor__input" value={hero.faction} onChange={(e) => updateHero('faction', e.target.value as Faction)}>
            {FACTIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
        <div className="sg-editor__field">
          <label className="sg-editor__label">体力</label>
          <input type="number" min={1} max={10} className="sg-editor__input sg-editor__input--hp" value={hero.maxHp} onChange={(e) => updateHero('maxHp', Number(e.target.value))} />
        </div>
        <div className="sg-editor__field">
          <label className="sg-editor__label">性别</label>
          <select className="sg-editor__input" value={hero.gender || 'male'} onChange={(e) => updateHero('gender', e.target.value as Gender)}>
            <option value="male">男</option>
            <option value="female">女</option>
          </select>
        </div>
        <div className="sg-editor__field sg-editor__field--center">
          <label className="sg-editor__check">
            <input type="checkbox" checked={hero.isLord || false} onChange={(e) => updateHero('isLord', e.target.checked)} />
            <span className="sg-editor__check-text">主公</span>
          </label>
        </div>
      </div>

      <h2 className="sg-editor__section">技能列表</h2>
      {skills.map((skill, index) => (
        <div key={index} className="sg-editor__skill-card">
          <div className="sg-editor__skill-head">
            <strong className="sg-editor__skill-name">技能 {index + 1}</strong>
            {skills.length > 1 && (
              <button className="sg-editor__btn sg-editor__btn--del" onClick={() => removeSkill(index)}>删除</button>
            )}
          </div>
          <div className="sg-editor__fields">
            <div className="sg-editor__field sg-editor__field--grow-sm">
              <label className="sg-editor__label">技能 ID</label>
              <input className="sg-editor__input" value={skill.id || ''} onChange={(e) => updateSkill(index, 'id', e.target.value)} placeholder="tiance" />
            </div>
            <div className="sg-editor__field sg-editor__field--grow-sm">
              <label className="sg-editor__label">技能名称</label>
              <input className="sg-editor__input" value={skill.name || ''} onChange={(e) => updateSkill(index, 'name', e.target.value)} placeholder="天策" />
            </div>
            <div className="sg-editor__field">
              <label className="sg-editor__label">类型</label>
              <select className="sg-editor__input" value={skill.type || 'active'} onChange={(e) => updateSkill(index, 'type', e.target.value)}>
                {SKILL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <div className="sg-editor__block--mt">
            <label className="sg-editor__label">描述</label>
            <input className="sg-editor__input" value={skill.description || ''} onChange={(e) => updateSkill(index, 'description', e.target.value)} placeholder="出牌阶段限一次，你可以..." />
          </div>
          <div className="sg-editor__block--mt">
            <label className="sg-editor__label">触发时机 (trigger)</label>
            <input className="sg-editor__input" value={skill.trigger || ''} onChange={(e) => updateSkill(index, 'trigger', e.target.value)} placeholder="phaseStart:play" />
          </div>
          <div className="sg-editor__fields sg-editor__fields--mt">
            <div className="sg-editor__field sg-editor__field--grow">
              <label className="sg-editor__label">Cost (JSON)</label>
              <textarea
                className="sg-editor__input sg-editor__input--code"
                value={skill.costJson || ''}
                onChange={(e) => updateSkill(index, 'costJson', e.target.value)}
                placeholder='[{"type":"discardCards","min":1,"filter":{"color":"black"}}]'
              />
            </div>
            <div className="sg-editor__field sg-editor__field--grow">
              <label className="sg-editor__label">Effect (JSON)</label>
              <textarea
                className="sg-editor__input sg-editor__input--code"
                value={skill.effectJson || ''}
                onChange={(e) => updateSkill(index, 'effectJson', e.target.value)}
                placeholder='[{"type":"drawCards","count":2}]'
              />
            </div>
          </div>
        </div>
      ))}

      <button className="sg-editor__btn-add" onClick={addSkill}>+ 添加技能</button>

      {errors.length > 0 && (
        <div className="sg-editor__errors">
          {errors.map((err, i) => <div key={i} className="sg-editor__error">⚠️ {err}</div>)}
        </div>
      )}

      <div className="sg-editor__actions">
        <button className="sg-editor__btn sg-editor__btn--export" onClick={handleExport}>📋 导出 JSON</button>
        <button className="sg-editor__btn sg-editor__btn--download" onClick={handleDownload}>💾 下载文件</button>
      </div>

      {jsonOutput && (
        <div className="sg-editor__output">
          <h3 className="sg-editor__h3">导出结果</h3>
          <pre className="sg-editor__pre">{jsonOutput}</pre>
        </div>
      )}

      <div className="sg-editor__import-card">
        <h3 className="sg-editor__h3">📥 导入 JSON</h3>
        <textarea
          className="sg-editor__input sg-editor__input--tall"
          value={importJson}
          onChange={(e) => setImportJson(e.target.value)}
          placeholder='{"id":"yj-fengxiao","name":"奉孝","faction":"wei","maxHp":3,...}'
        />
        <button className="sg-editor__btn sg-editor__btn--import" onClick={handleImport}>导入</button>
      </div>
    </div>
  );
}
