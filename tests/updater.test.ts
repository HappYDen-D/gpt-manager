import { describe, expect, it } from 'vitest';
import { compareSemver, extractReleaseNotesSummary } from '../src/main/updater';

describe('updater semver comparison', () => {
  it('detects newer major, minor, and patch versions with or without v prefix', () => {
    expect(compareSemver('v2.2.0', '2.1.0')).toBeGreaterThan(0);
    expect(compareSemver('2.1.1', '2.1.0')).toBeGreaterThan(0);
    expect(compareSemver('3.0.0', '2.9.9')).toBeGreaterThan(0);
  });

  it('returns 0 or negative for equal or older versions', () => {
    expect(compareSemver('v2.1.0', '2.1.0')).toBe(0);
    expect(compareSemver('2.0.1', '2.1.0')).toBeLessThan(0);
    expect(compareSemver('invalid', '2.1.0')).toBe(0);
  });

  it('extracts concise release bullets without exe filenames', () => {
    const md = `## GPT Manager v2.2.0\n\n- **Авто-обновление** прямо из программы\n- Мелкий фикс \`auth.json\`\n- **GPT-Manager-2.2.0-Portable.exe** — запуск без установки`;
    const summary = extractReleaseNotesSummary(md);
    expect(summary).toContain('• Авто-обновление прямо из программы');
    expect(summary).toContain('• Мелкий фикс auth.json');
    expect(summary).not.toContain('Portable.exe');
  });
});
