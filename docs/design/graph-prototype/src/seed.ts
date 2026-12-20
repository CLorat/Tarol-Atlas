// The seed (seed/organisation.json) read as the prototype's data: each command's payloads by command name. The real views
// will read the generated lists instead; the seed holds the same facts.
import raw from '@seed';
type Step = Record<string, any>;
const by: Record<string, any[]> = {};
for (const s of (raw as { steps: Step[] }).steps) {
  const c = Object.keys(s).find((k) => k !== 'as' && k !== '$comment')!;
  (by[c] ??= []).push({ ...s[c], _as: s['as'] });
}
export const seed = (command: string): any[] => by[command] ?? [];
export const one = (command: string, key: string, name: string): any => seed(command).find((x) => x[key] === name);
