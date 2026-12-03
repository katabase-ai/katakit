import { describe, expect, it } from 'vitest';
import { wordLists, drawBingoWordList, fitsBingoSquare } from '../src/bingo/wordLists';
import { normalizePhrase } from '../src/bingo/plugin';

export const validateBingoWordLists = () =>
  wordLists.every(wordList => {
    const phrases = wordList.tiers.flat();
    return (
      wordList.tiers.every(tier => tier.length >= 8) &&
      phrases.every(phrase => normalizePhrase(phrase)) &&
      new Set(phrases.map(normalizePhrase)).size === phrases.length
    );
  });

describe('bingo word lists', () => {
  it('has distinct nonblank entries in every tier', () => {
    expect(validateBingoWordLists()).toBe(true);
    expect(wordLists.map(list => list.id)).toEqual([
      'meeting',
      'animals',
      'us-states',
      'world-capitals',
      'tongue-twisters',
      'corporate-jargon',
      'ai-jargon',
    ]);
  });
  it('draws 25 distinct phrases with at most nine from each tier', () => {
    for (const wordList of wordLists) {
      const squares = drawBingoWordList(wordList.id, () => 0.5);
      expect(squares).toHaveLength(25);
      expect(new Set(squares.map(normalizePhrase)).size).toBe(25);
      const phrases = new Set<string>(wordList.tiers.flat());
      expect(squares.every(square => phrases.has(square) && fitsBingoSquare(square))).toBe(true);
      for (const tier of wordList.tiers) {
        const entries = new Set<string>(tier);
        expect(squares.filter(square => entries.has(square)).length).toBeLessThanOrEqual(9);
      }
    }
  });
  it('keeps familiar tricky words and never deals obscure or overlong words', () => {
    const tricky = wordLists.find(list => list.id === 'tongue-twisters')!.tiers.flat();
    for (const word of ['Colonel', 'Squirrel', 'Rural', 'February']) {
      expect(tricky).toContain(word);
      expect(fitsBingoSquare(word)).toBe(true);
    }
    for (const word of [
      'Worcestershire',
      'Floccinaucinihilipilification',
      'Sphygmomanometer',
      'Antidisestablishmentarianism',
      'Otorhinolaryngology',
      'Pulchritude',
      'Sesquipedalian',
      'Synecdoche',
    ]) {
      expect(drawBingoWordList('tongue-twisters', () => 0).includes(word)).toBe(false);
      expect(tricky).not.toContain(word);
    }
  });
  it('has enough fit-eligible entries for a 25-square card at responsive widths', () => {
    // 360px: the standalone page has 16px gutters, four 4px gaps, and 10px
    // combined padding/borders per cell. At 720px the container query stacks
    // the board; at desktop the game uses the narrower column beside transcript.
    const textWidths = [360, 720, 1200].map(viewport => {
      const board = viewport === 360 ? 328 : viewport === 720 ? 688 : 650;
      return (board - 4 * 4) / 5 - 10;
    });
    // Browser measurement of every eligible token at 600 11.2px system-ui
    // gives at most 52.4px, including the bold marked-square state.
    expect(textWidths.every(width => width >= 52.4 - 0.001)).toBe(true);
    for (const list of wordLists) {
      const eligible = list.tiers.map(tier => tier.filter(fitsBingoSquare));
      expect(
        eligible.reduce((count, tier) => count + Math.min(9, tier.length), 0)
      ).toBeGreaterThanOrEqual(25);
      for (const random of [() => 0, () => 0.5, () => 0.999]) {
        expect(drawBingoWordList(list.id, random).every(fitsBingoSquare)).toBe(true);
      }
    }
    expect(fitsBingoSquare('Worcestershire')).toBe(false);
    expect(fitsBingoSquare('Can everyone see my screen')).toBe(false);
  });
  it('contains exactly the 50 US states, without DC or territories', () => {
    const states = wordLists.find(list => list.id === 'us-states')!.tiers.flat();
    const expected = `Alabama Alaska Arizona Arkansas California Colorado Connecticut Delaware Florida Georgia
      Hawaii Idaho Illinois Indiana Iowa Kansas Kentucky Louisiana Maine Maryland Massachusetts Michigan
      Minnesota Mississippi Missouri Montana Nebraska Nevada New Hampshire New Jersey New Mexico New York
      North Carolina North Dakota Ohio Oklahoma Oregon Pennsylvania Rhode Island South Carolina South Dakota
      Tennessee Texas Utah Vermont Virginia Washington West Virginia Wisconsin Wyoming`;
    expect(states.toSorted()).toEqual(
      expected
        .match(
          /New (?:Hampshire|Jersey|Mexico|York)|North (?:Carolina|Dakota)|Rhode Island|South (?:Carolina|Dakota)|West Virginia|[A-Z][a-z]+/g
        )!
        .toSorted()
    );
  });
});
