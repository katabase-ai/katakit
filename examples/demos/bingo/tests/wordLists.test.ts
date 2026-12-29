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
  it('keeps familiar tricky words and drops obscure words', () => {
    const tricky = wordLists.find(list => list.id === 'tongue-twisters')!.tiers.flat();
    for (const word of ['Colonel', 'Worcestershire', 'Squirrel', 'Rural', 'February']) {
      expect(tricky).toContain(word);
      expect(fitsBingoSquare(word)).toBe(true);
    }
    expect(drawBingoWordList('tongue-twisters', () => 0)).toContain('Worcestershire');
    for (const word of [
      'Floccinaucinihilipilification',
      'Sphygmomanometer',
      'Antidisestablishmentarianism',
      'Otorhinolaryngology',
      'Pulchritude',
      'Sesquipedalian',
      'Synecdoche',
    ]) {
      expect(tricky).not.toContain(word);
    }
  });
  it('uses a 14-character limit per unbroken word, not per phrase or rendered width', () => {
    expect('Worcestershire').toHaveLength(14);
    expect(fitsBingoSquare('Worcestershire')).toBe(true);
    expect(fitsBingoSquare('Chrysanthemum')).toBe(true);
    expect(fitsBingoSquare('123456789012345')).toBe(false);
    expect(fitsBingoSquare('Floccinaucinihilipilification')).toBe(false);
    expect(fitsBingoSquare('Can everyone see my screen')).toBe(true);
    expect(fitsBingoSquare('Retrieval augmented generation')).toBe(true);
    expect(fitsBingoSquare('Bandwidth')).toBe(true);
  });
  it('can deal 25 eligible squares from each word list for any shuffle', () => {
    for (const list of wordLists) {
      const eligible = list.tiers.map(tier => tier.filter(fitsBingoSquare));
      expect(
        eligible.reduce((count, tier) => count + Math.min(9, tier.length), 0)
      ).toBeGreaterThanOrEqual(25);
      for (const random of [() => 0, () => 0.5, () => 0.999]) {
        const squares = drawBingoWordList(list.id, random);
        expect(squares).toHaveLength(25);
        expect(squares.every(fitsBingoSquare)).toBe(true);
      }
    }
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
