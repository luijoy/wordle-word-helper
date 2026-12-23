'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
    inspectWordList,
    parseUsedWords,
    parseRecentAnswers,
    getLatestEligiblePuzzleDate
} = require('../lib/wordle');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const validWordsSource = fs.readFileSync(path.join(__dirname, '..', 'wordle-valid-words.js'), 'utf8');
const validWordsMatch = validWordsSource.match(/const WORDLE_VALID_WORDS_DATA = "([A-Z]+)"/);

describe('used-words data integrity', () => {
    it('keeps a sorted unique list of valid 5-letter words that the app can parse', () => {
        const inspection = inspectWordList(html, new Date('2026-12-23T08:15:00Z'));
        assert.deepEqual(inspection.errors, []);

        const words = parseUsedWords(html);
        assert.ok(words.length >= 1977);
        assert.equal(words.length, new Set(words).size);
        assert.deepEqual(words, [...words].sort());
        assert.equal(words.every((word) => /^[A-Z]{5}$/.test(word)), true);
    });

    it('keeps recent answers dated, newest first, and compatible with the app date filter', () => {
        const recentAnswers = parseRecentAnswers(html);
        const words = new Set(parseUsedWords(html));
        assert.ok(recentAnswers.length >= 5);

        for (let i = 0; i < recentAnswers.length; i++) {
            const [word, date, puzzleNumber] = recentAnswers[i];
            assert.equal(words.has(word), true);
            assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
            assert.equal(Number.isInteger(puzzleNumber), true);
            if (i > 0) {
                assert.ok(recentAnswers[i - 1][1] > date);
                assert.ok(recentAnswers[i - 1][2] > puzzleNumber);
            }
        }

        const cutoffSource = fs.readFileSync(path.join(__dirname, '..', 'client-cutoff.js'), 'utf8');
        assert.match(html, /function getPastUsedWords\(\)/);
        assert.match(html, /client-cutoff\.js/);
        assert.match(cutoffSource, /date < localToday/);
        assert.match(html, /const usedWords = new Set\(/);
        assert.match(html, /const recentAnswers = \[/);
    });

    it('does not publish a puzzle that is still current under the 1-day cutoff', () => {
        const now = new Date();
        const latestEligibleDate = getLatestEligiblePuzzleDate(now);
        const recentAnswers = parseRecentAnswers(html);
        assert.equal(recentAnswers.some(([, date]) => date > latestEligibleDate), false);
    });

    it('only stores answers that exist in the bundled valid-guess list', () => {
        assert.ok(validWordsMatch, 'valid guesses dictionary is missing');
        const dictionary = validWordsMatch[1];
        const words = parseUsedWords(html);
        const missing = words.filter((word) => !dictionary.includes(word));
        assert.deepEqual(missing, []);
    });
});
