import { describe, expect, it } from 'vitest';
import { MY_SETUP, STOCK_GNOME, resolveCustomisation } from '../../src/config/customisation';

describe('desktop customisation', () => {
  it("is the owner's setup unless asked otherwise", () => {
    expect(resolveCustomisation(null)).toEqual(MY_SETUP);
    expect(MY_SETUP).toMatchObject({
      wallpaper: true,
      kittyTerminal: true,
      dashToDock: true,
      blurMyShell: true,
      blackTopBar: true,
      accent: 'teal',
    });
  });

  it('goes back to stock GNOME for every flag with a bare ?stock', () => {
    expect(resolveCustomisation([])).toEqual(STOCK_GNOME);
    expect(STOCK_GNOME).toMatchObject({ accent: 'blue', windowButtons: 'appmenu:close', dashToDock: false });
  });

  it('puts back only the named flags, ignoring unknown names', () => {
    expect(resolveCustomisation(['dashToDock', 'accent', 'nonsense'])).toEqual({
      ...MY_SETUP,
      dashToDock: false,
      accent: 'blue',
    });
  });

  it('describes the same flags for both setups', () => {
    expect(Object.keys(MY_SETUP).sort()).toEqual(Object.keys(STOCK_GNOME).sort());
  });
});
