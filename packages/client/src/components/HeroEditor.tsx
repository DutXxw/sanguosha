import React, { useState } from 'react';
import { HeroRegistry, validateHeroDefinition, validateSkillDefinition } from '@sanguosha/engine';

interface SkillForm {
  id: string;
  name: string;
  description: string;
  type: string;
  trigger?: string;
}

export function HeroEditor() {
  const [hero, setHero] = useState({
    id: '',
    name: '',
    faction: 'shu',
    maxHp: 4,
    isLord: false,
    skills: [] as SkillForm[],
  });

  const [errors, setErrors] = useState<string[]>([]);

  const addSkill = () => {
    setHero((prev) => ({
      ...prev,
      skills: [...prev.skills, { id: '', name: '', description: '', type: 'passive' }],
    }));
  };

  const updateSkill = (index: number, field: keyof SkillForm, value: string) => {
    setHero((prev) => ({
      ...prev,
      skills: prev.skills.map((s, i) => (i === index ? { ...s, [field]: value } : s)),
    }));
  };

  const validateAndRegister = () => {
    const errors: string[] = [];

    if (!hero.id) errors.push('id is required');
    if (!hero.name) errors.push('name is required');
    if (hero.faction !== 'shu' && hero.faction !== 'wei' && hero.faction !== 'wu' && hero.faction !== 'qun') {
      errors.push('faction must be one of shu/wei/wu/qun');
    }
    if (hero.maxHp < 1 || hero.maxHp > 10) errors.push('maxHp must be between 1 and 10');

    hero.skills.forEach((skill, index) => {
      if (!skill.id) errors.push(`skill[${index}] id is required`);
      if (!skill.name) errors.push(`skill[${index}] name is required`);
      if (!skill.description) errors.push(`skill[${index}] description is required`);
    });

    setErrors(errors);
    if (errors.length === 0) {
      const registry = new HeroRegistry();
      registry.register(hero as any);
      alert(`Hero "${hero.name}" registered successfully!`);
    }
  };

  return (
    <div className="app-container">
      <h1>武将编辑器</h1>
      <div className="editor">
        <div className="form-group">
          <label>
            ID:
            <input
              type="text"
              value={hero.id}
              onChange={(e) => setHero({ ...hero, id: e.target.value })}
            />
            {errors.find((e) => e.includes('id')) && <span className="error">{errors.find((e) => e.includes('id'))}</span>}
          </label>
        </div>

        <div className="form-group">
          <label>
            Name:
            <input
              type="text"
              value={hero.name}
              onChange={(e) => setHero({ ...hero, name: e.target.value })}
            />
            {errors.find((e) => e.includes('name') && !e.includes('skill')) && (
              <span className="error">{errors.find((e) => e.includes('name') && !e.includes('skill'))}</span>
            )}
          </label>
        </div>

        <div className="form-group">
          <label>
            Faction:
            <select
              value={hero.faction}
              onChange={(e) => setHero({ ...hero, faction: e.target.value as any })}
            >
              <option value="shu">shu</option>
              <option value="wei">wei</option>
              <option value="wu">wu</option>
              <option value="qun">qun</option>
            </select>
          </label>
        </div>

        <div className="form-group">
          <label>
            Max HP:
            <input
              type="number"
              min="1"
              max="10"
              value={hero.maxHp}
              onChange={(e) => setHero({ ...hero, maxHp: Number(e.target.value) })}
            />
            {errors.find((e) => e.includes('maxHp')) && <span className="error">{errors.find((e) => e.includes('maxHp'))}</span>}
          </label>
        </div>

        <div className="skills-section">
          <h2>Skills</h2>
          {hero.skills.map((skill, index) => (
            <div key={index} className="skill-form">
              <div className="form-group">
                <label>
                  Skill ID:
                  <input
                    type="text"
                    value={skill.id}
                    onChange={(e) => updateSkill(index, 'id', e.target.value)}
                  />
                  {errors.find((e) => e.startsWith(`skill[${index}] id`)) && (
                    <span className="error">{errors.find((e) => e.startsWith(`skill[${index}] id`))}</span>
                  )}
                </label>
              </div>

              <div className="form-group">
                <label>
                  Name:
                  <input
                    type="text"
                    value={skill.name}
                    onChange={(e) => updateSkill(index, 'name', e.target.value)}
                  />
                  {errors.find((e) => e.startsWith(`skill[${index}] name`)) && (
                    <span className="error">{errors.find((e) => e.startsWith(`skill[${index}] name`))}</span>
                  )}
                </label>
              </div>

              <div className="form-group">
                <label>
                  Description:
                  <input
                    type="text"
                    value={skill.description}
                    onChange={(e) => updateSkill(index, 'description', e.target.value)}
                  />
                  {errors.find((e) => e.startsWith(`skill[${index}] description`)) && (
                    <span className="error">{errors.find((e) => e.startsWith(`skill[${index}] description`))}</span>
                  )}
                </label>
              </div>

              <div className="form-group">
                <label>
                  Type:
                  <select
                    value={skill.type}
                    onChange={(e) => updateSkill(index, 'type', e.target.value)}
                  >
                    <option value="passive">passive</option>
                    <option value="active">active</option>
                    <option value="locked">locked</option>
                    <option value="limited">limited</option>
                    <option value="zhu">zhu</option>
                  </select>
                </label>
              </div>
            </div>
          ))}

          <button type="button" onClick={addSkill} className="add-skill-btn">
            + Add Skill
          </button>
        </div>

        {errors.length > 0 && (
          <div className="errors-summary">
            <h3>Errors:</h3>
            {errors.map((error, index) => (
              <p key={index} className="error">
                {error}
              </p>
            ))}
          </div>
        )}

        <button type="button" onClick={validateAndRegister} className="register-btn">
          Register Hero
        </button>

        <div className="hero-draft">
          <h3>Draft</h3>
          <pre>{JSON.stringify(hero, null, 2)}</pre>
        </div>
      </div>

      <style>{`
        .app-container {
          font-family: Arial, sans-serif;
          padding: 20px;
        }

        .editor {
          max-width: 800px;
          margin: 0 auto;
        }

        .form-group {
          margin-bottom: 10px;
        }

        .add-skill-btn,
        .register-btn {
          margin-top: 20px;
          padding: 10px 20px;
          background-color: #4caf50;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
        }

        .add-skill-btn:hover,
        .register-btn:hover {
          background-color: #45a049;
        }

        .skills-section {
          margin-top: 20px;
        }

        .skill-form {
          border: 1px solid #ddd;
          padding: 10px;
          margin-bottom: 10px;
          border-radius: 4px;
        }

        .hero-draft {
          margin-top: 30px;
          padding: 10px;
          background-color: #f5f5f5;
          border-radius: 4px;
        }

        .errors-summary {
          margin-top: 20px;
          padding: 10px;
          background-color: #ffebee;
          border-radius: 4px;
        }

        .error {
          color: #d32f2f;
          margin: 5px 0;
        }

        label {
          display: block;
          margin-bottom: 5px;
          font-weight: bold;
        }

        input,
        select {
          width: 100%;
          padding: 8px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 14px;
        }

        input:focus,
        select:focus {
          outline: none;
          border-color: #2196f3;
        }
      `}</style>
    </div>
  );
}