import { describe, expect, it } from 'vitest';
import { isIconName } from './icons';
import { screens } from './tarol/screens';

describe('menu icons', () => {
    // every screen in the menu names its icon in the model, and the app draws a picture by that name
    it('has a picture for every screen icon the model names', () => {
        // every screen of the model in the menu names its icon (the overview's figures are a screen not in the menu)
        const all: readonly { name: string; icon?: string; navigation: { hidden: boolean } }[] = screens;
        const inMenu = all.filter((screen) => !screen.navigation.hidden);
        const missing = inMenu.filter((screen) => screen.icon === undefined || !isIconName(screen.icon));
        expect(missing.map((screen) => screen.name)).toEqual([]);
        expect(inMenu.length).toBeGreaterThan(30);
    });

    it('knows no picture by a name it lacks', () => {
        expect(isIconName('site')).toBe(true);
        expect(isIconName('SitesScreen')).toBe(false);
        expect(isIconName('toString')).toBe(false);
    });
});
