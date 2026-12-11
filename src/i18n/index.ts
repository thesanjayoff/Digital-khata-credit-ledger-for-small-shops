import { en, type TranslationKey } from './en';
import { ta } from './ta';

export type Lang = 'en' | 'ta';
export const dictionaries = { en, ta };

export function translate(lang: Lang, key: TranslationKey, vars?: Record<string, string | number>): string {
  const dict = dictionaries[lang] ?? en;
  let value: string = dict[key] ?? en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      value = value.split(`{${k}}`).join(String(v));
    }
  }
  return value;
}

export function makeT(lang: Lang) {
  return (key: TranslationKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
}

export type TFunction = ReturnType<typeof makeT>;

export const TRANSLATION_KEYS = Object.keys(en) as TranslationKey[];

export { en, ta };
export type { TranslationKey };
