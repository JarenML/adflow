import { describe, expect, it } from 'vitest';
import { formatList, formatOf, forFormat, playbookConfigSchema, sectionsFor } from './playbookConfig';

const cfg = playbookConfigSchema.parse({
  always: ['intro'],
  sections: { script: ['1'], render: ['7'] },
  script: { durationS: [40, 50], requiredKinds: ['logo'] },
  formats: {
    presentador: { label: 'Presentador', sections: { script: ['12-A'] }, script: { durationS: [20, 30] }, skipSteps: ['images', 'voice'] },
  },
});

describe('video formats', () => {
  it('lists the playbook own kind first', () => {
    expect(formatList(cfg).map((f) => f.id)).toEqual(['episodio', 'presentador']);
  });

  it('keeps the playbook config for an Episodio or an unknown format', () => {
    expect(forFormat(cfg)).toBe(cfg);
    expect(forFormat(cfg, 'episodio')).toBe(cfg);
    expect(forFormat(cfg, 'ya-no-existe')).toBe(cfg);
  });

  it('lays the format over the playbook, step by step', () => {
    const p = forFormat(cfg, 'presentador');
    expect(sectionsFor(p, 'script')).toEqual(['intro', '12-A']);
    expect(sectionsFor(p, 'render')).toEqual(['intro', '7']);
    expect(p.script.durationS).toEqual([20, 30]);
    expect(p.script.requiredKinds).toEqual([]);
    expect(formatOf(cfg, 'presentador')?.skipSteps).toEqual(['images', 'voice']);
  });
});

describe('the Robles.AI preset', () => {
  it('ships the Presentador format', async () => {
    const preset = playbookConfigSchema.parse((await import('../../presets/robles-ai.playbook.json')).default);
    const f = formatOf(preset, 'presentador');
    expect(f?.template).toBe('plantilla-presentador');
    expect(f?.skipSteps).toEqual(['images', 'videos', 'voice']);
    expect(f?.transcribe).toEqual([{ from: 'video/avatar.mp4', to: 'voz/avatar.json' }]);
  });
});

describe('format options', () => {
  const withOptions = playbookConfigSchema.parse({
    sections: { render: ['7'] },
    formats: {
      informativo: {
        label: 'Informativo',
        sections: { script: ['14'], render: ['14'] },
        renderNote: 'base',
        options: [
          {
            id: 'visual',
            label: 'Estilo',
            choices: [
              { id: 'solo-2d', label: 'Solo 2D', skipSteps: ['images', 'videos'] },
              { id: 'javier', label: 'Javier', template: 'plantilla-presentador', skipSteps: ['images', 'videos', 'voice'], sections: { render: ['14', '12-C'] }, renderNote: 'javier' },
            ],
          },
        ],
      },
    },
  });

  it('defaults to the first choice and lays the chosen one over the format', () => {
    expect(formatOf(withOptions, 'informativo')?.skipSteps).toEqual(['images', 'videos']);
    expect(formatOf(withOptions, 'informativo')?.renderNote).toBe('base');
    const javier = formatOf(withOptions, 'informativo', { visual: 'javier' });
    expect([javier?.template, javier?.renderNote, javier?.skipSteps]).toEqual(['plantilla-presentador', 'javier', ['images', 'videos', 'voice']]);
    const cfg = forFormat(withOptions, 'informativo', { visual: 'javier' });
    expect([sectionsFor(cfg, 'script'), sectionsFor(cfg, 'render')]).toEqual([['14'], ['14', '12-C']]);
    // A choice the playbook no longer offers falls back to the first one.
    expect(formatOf(withOptions, 'informativo', { visual: 'ya-no' })?.template).toBeUndefined();
  });

  it('lists the formats with their options for the forms', () => {
    expect(formatList(withOptions)[1].options[0].choices.map((c) => c.id)).toEqual(['solo-2d', 'javier']);
  });
});
