import React, { useState, useCallback } from 'react';
import type { HeroDefinition, SkillDefinition, Faction, Gender, SkillType } from '@sanguosha/shared';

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

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '6px 10px', borderRadius: '4px',
    border: '1px solid #ddd', fontSize: '14px', boxSizing: 'border-box',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block', marginBottom: '4px', fontWeight: 'bold', fontSize: '13px', color: '#555',
  };

  return (
    <div style={{ fontFamily: 'sans-serif', padding: '20px', maxWidth: '900px', margin: '0 auto' }}>
      <h1 style={{ marginBottom: '20px' }}>📝 武将编辑器</h1>

      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div style={{ flex: '1', minWidth: '200px' }}>
          <label style={labelStyle}>武将 ID</label>
          <input style={inputStyle} value={hero.id} onChange={(e) => updateHero('id', e.target.value)} placeholder="例: custom-hero" />
        </div>
        <div style={{ flex: '1', minWidth: '200px' }}>
          <label style={labelStyle}>武将名称</label>
          <input style={inputStyle} value={hero.name} onChange={(e) => updateHero('name', e.target.value)} placeholder="例: 奉孝" />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div>
          <label style={labelStyle}>势力</label>
          <select style={inputStyle} value={hero.faction} onChange={(e) => updateHero('faction', e.target.value as Faction)}>
            {FACTIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>体力</label>
          <input type="number" min={1} max={10} style={{ ...inputStyle, width: '80px' }} value={hero.maxHp} onChange={(e) => updateHero('maxHp', Number(e.target.value))} />
        </div>
        <div>
          <label style={labelStyle}>性别</label>
          <select style={inputStyle} value={hero.gender || 'male'} onChange={(e) => updateHero('gender', e.target.value as Gender)}>
            <option value="male">男</option>
            <option value="female">女</option>
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
            <input type="checkbox" checked={hero.isLord || false} onChange={(e) => updateHero('isLord', e.target.checked)} />
            <span style={{ fontSize: '14px' }}>主公</span>
          </label>
        </div>
      </div>

      <h2 style={{ marginBottom: '12px' }}>技能列表</h2>
      {skills.map((skill, index) => (
        <div key={index} style={{
          border: '1px solid #ddd', borderRadius: '8px', padding: '16px',
          marginBottom: '12px', background: '#fafafa',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <strong style={{ fontSize: '14px' }}>技能 {index + 1}</strong>
            {skills.length > 1 && (
              <button onClick={() => removeSkill(index)} style={{
                padding: '2px 8px', borderRadius: '4px', border: 'none',
                background: '#e74c3c', color: '#fff', cursor: 'pointer', fontSize: '12px',
              }}>删除</button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ flex: '1', minWidth: '120px' }}>
              <label style={labelStyle}>技能 ID</label>
              <input style={inputStyle} value={skill.id || ''} onChange={(e) => updateSkill(index, 'id', e.target.value)} placeholder="tiance" />
            </div>
            <div style={{ flex: '1', minWidth: '120px' }}>
              <label style={labelStyle}>技能名称</label>
              <input style={inputStyle} value={skill.name || ''} onChange={(e) => updateSkill(index, 'name', e.target.value)} placeholder="天策" />
            </div>
            <div>
              <label style={labelStyle}>类型</label>
              <select style={inputStyle} value={skill.type || 'active'} onChange={(e) => updateSkill(index, 'type', e.target.value)}>
                {SKILL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <div style={{ marginTop: '8px' }}>
            <label style={labelStyle}>描述</label>
            <input style={inputStyle} value={skill.description || ''} onChange={(e) => updateSkill(index, 'description', e.target.value)} placeholder="出牌阶段限一次，你可以..." />
          </div>
          <div style={{ marginTop: '8px' }}>
            <label style={labelStyle}>触发时机 (trigger)</label>
            <input style={inputStyle} value={skill.trigger || ''} onChange={(e) => updateSkill(index, 'trigger', e.target.value)} placeholder="phaseStart:play" />
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <div style={{ flex: '1' }}>
              <label style={labelStyle}>Cost (JSON)</label>
              <textarea
                style={{ ...inputStyle, minHeight: '60px', fontFamily: 'monospace', fontSize: '12px' }}
                value={skill.costJson || ''}
                onChange={(e) => updateSkill(index, 'costJson', e.target.value)}
                placeholder='[{"type":"discardCards","min":1,"filter":{"color":"black"}}]'
              />
            </div>
            <div style={{ flex: '1' }}>
              <label style={labelStyle}>Effect (JSON)</label>
              <textarea
                style={{ ...inputStyle, minHeight: '60px', fontFamily: 'monospace', fontSize: '12px' }}
                value={skill.effectJson || ''}
                onChange={(e) => updateSkill(index, 'effectJson', e.target.value)}
                placeholder='[{"type":"drawCards","count":2}]'
              />
            </div>
          </div>
        </div>
      ))}

      <button onClick={addSkill} style={{
        padding: '8px 16px', borderRadius: '6px', border: '1px dashed #999',
        background: 'transparent', cursor: 'pointer', marginBottom: '16px', color: '#666',
      }}>+ 添加技能</button>

      {errors.length > 0 && (
        <div style={{ background: '#ffebee', borderRadius: '8px', padding: '12px', marginBottom: '16px' }}>
          {errors.map((err, i) => <div key={i} style={{ color: '#c62828', fontSize: '13px' }}>⚠️ {err}</div>)}
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button onClick={handleExport} style={{
          padding: '8px 16px', borderRadius: '6px', border: 'none',
          background: '#2196f3', color: '#fff', cursor: 'pointer',
        }}>📋 导出 JSON</button>
        <button onClick={handleDownload} style={{
          padding: '8px 16px', borderRadius: '6px', border: 'none',
          background: '#4caf50', color: '#fff', cursor: 'pointer',
        }}>💾 下载文件</button>
      </div>

      {jsonOutput && (
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ fontSize: '14px', color: '#666' }}>导出结果</h3>
          <pre style={{
            background: '#1e1e2e', color: '#a6e3a1', padding: '12px',
            borderRadius: '8px', fontSize: '12px', overflow: 'auto',
          }}>{jsonOutput}</pre>
        </div>
      )}

      <div style={{
        border: '1px solid #ddd', borderRadius: '8px', padding: '16px', background: '#f5f5f5',
      }}>
        <h3 style={{ marginBottom: '8px' }}>📥 导入 JSON</h3>
        <textarea
          style={{ ...inputStyle, minHeight: '80px', fontFamily: 'monospace', fontSize: '12px' }}
          value={importJson}
          onChange={(e) => setImportJson(e.target.value)}
          placeholder='{"id":"yj-fengxiao","name":"奉孝","faction":"wei","maxHp":3,...}'
        />
        <button onClick={handleImport} style={{
          marginTop: '8px', padding: '6px 12px', borderRadius: '4px',
          border: 'none', background: '#ff9800', color: '#fff', cursor: 'pointer',
        }}>导入</button>
      </div>
    </div>
  );
}
