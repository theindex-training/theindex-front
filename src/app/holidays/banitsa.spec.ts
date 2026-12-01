import { FORTUNES, pickFortune } from './banitsa';

describe('the banitsa’s fortunes', () => {
  it('has 24 fortunes', () => {
    expect(FORTUNES).toHaveLength(24);
  });

  it('picks one not drawn yet this season', () => {
    const drawn = FORTUNES.map((_, index) => index).filter((i) => i !== 7);
    expect(pickFortune(drawn, 0)).toBe(7);
    expect(pickFortune(drawn, 0.99)).toBe(7);
    expect(pickFortune([], 0)).toBe(0);
    expect(pickFortune([], 0.999)).toBe(23);
    expect(pickFortune([0, 1], 0)).toBe(2);
  });

  it('starts over once every fortune has been drawn', () => {
    const all = FORTUNES.map((_, index) => index);
    expect(pickFortune(all, 0.5)).toBe(12);
  });
});
