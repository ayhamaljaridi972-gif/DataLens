import { describe, expect, it } from 'vitest';
import { ar, en } from '@/i18n';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('i18n dictionary parity', () => {
  it('ensures English and Arabic dictionaries share identical key paths', () => {
    expect(collectKeys(ar)).toEqual(collectKeys(en));
  });

  it('ensures no translation value is empty', () => {
    const checkNonEmpty = (obj: Record<string, unknown>, lang: string, prefix = '') => {
      for (const [key, value] of Object.entries(obj)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === 'object') {
          checkNonEmpty(value as Record<string, unknown>, lang, path);
        } else {
          expect(typeof value, `${lang}.${path}`).toBe('string');
          expect((value as string).trim().length, `${lang}.${path}`).toBeGreaterThan(0);
        }
      }
    };

    checkNonEmpty(en, 'en');
    checkNonEmpty(ar, 'ar');
  });
});
