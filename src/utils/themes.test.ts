import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_SETTINGS,
  THEME_PRESETS,
  buildThemeCssVariables,
  computeContrastForeground,
  getPresetThemeSettings,
  normalizeHexColor,
  normalizeThemeSettings,
} from './themes';

test('theme presets cover all curated obsidian themes with valid hex colors', () => {
  assert.equal(THEME_PRESETS.length, 4);
  for (const preset of THEME_PRESETS) {
    assert.match(preset.bgColor, /^#[0-9a-f]{6}$/i);
    assert.match(preset.surfaceColor, /^#[0-9a-f]{6}$/i);
    assert.match(preset.accentColor, /^#[0-9a-f]{6}$/i);
  }
});

test('normalizeHexColor and computeContrastForeground handle short hex and WCAG contrast', () => {
  assert.equal(normalizeHexColor('#fff', '#000000'), '#ffffff');
  assert.equal(normalizeHexColor('invalid', '#040406'), '#040406');
  assert.equal(computeContrastForeground('#f4f4f6'), '#040406');
  assert.equal(computeContrastForeground('#e11d48'), '#ffffff');
});

test('buildThemeCssVariables generates full variable map and normalizeThemeSettings falls back safely', () => {
  const crimson = getPresetThemeSettings('crimson-noir');
  const vars = buildThemeCssVariables(crimson);
  assert.equal(vars['--lux-bg'], '#060304');
  assert.equal(vars['--lux-accent'], '#f43f5e');
  assert.equal(vars['--lux-accent-fg'], '#ffffff');
  assert.ok(vars['--lux-glow'].startsWith('rgba('));

  assert.deepEqual(normalizeThemeSettings(null), DEFAULT_THEME_SETTINGS);
});
