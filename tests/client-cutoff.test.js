'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
    getLocalToday,
    getPastUsedWords,
    getPastRecentWords,
    getLastUpdatedDate,
    getLastAddedPuzzleNumber,
    formatLastUpdatedLabel,
    formatLastAddedLabel
} = require('../client-cutoff');
const { parseUsedWords, parseRecentAnswers } = require('../lib/wordle');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const usedWords = new Set(parseUsedWords(html));
const recentAnswers = parseRecentAnswers(html);
const wordDates = Object.fromEntries(recentAnswers.map(([word, date]) => [word, date]));

describe('client local-timezone cutoff', () => {
    it('reads the browser local calendar date without geolocation', () => {
        const sydneyMorning = new Date(2026, 11, 23, 8, 0, 0);
        assert.equal(getLocalToday(sydneyMorning), '2026-12-23');
        assert.match(html, /client-cutoff\.js/);
        assert.match(html, /WordleClientCutoff\.getLocalToday/);
    });

    it('shows Dec 22 DOZEN for a Dec 23 local user', () => {
        const localToday = '2026-12-23';
        const pastWords = getPastUsedWords(usedWords, wordDates, localToday);
        const pastRecent = getPastRecentWords(recentAnswers, localToday);

        assert.equal(pastWords.has('DOZEN'), true);
        assert.equal(pastRecent[0][0], 'DOZEN');
        assert.equal(pastRecent[0][1], '2026-12-22');
        assert.equal(pastRecent[0][2], 2012);
        assert.equal(getLastUpdatedDate(recentAnswers, localToday), '2026-12-22');
        assert.equal(formatLastUpdatedLabel('2026-12-22'), 'December 22, 2026');
        assert.equal(getLastAddedPuzzleNumber(recentAnswers, localToday), 2012);
        assert.equal(formatLastAddedLabel(2012), '#2012');
        assert.equal(pastWords.size, usedWords.size);
    });

    it('hides Dec 22 DOZEN for a Dec 22 local user', () => {
        const localToday = '2026-12-22';
        const pastWords = getPastUsedWords(usedWords, wordDates, localToday);
        const pastRecent = getPastRecentWords(recentAnswers, localToday);

        assert.equal(pastWords.has('DOZEN'), false);
        assert.equal(pastRecent.some(([word]) => word === 'DOZEN'), false);
        assert.equal(pastRecent[0][0], 'FLUSH');
        assert.equal(pastRecent[0][1], '2026-12-21');
        assert.equal(getLastUpdatedDate(recentAnswers, localToday), '2026-12-21');
        assert.equal(formatLastUpdatedLabel('2026-12-21'), 'December 21, 2026');
        assert.equal(getLastAddedPuzzleNumber(recentAnswers, localToday), 2011);
        assert.equal(formatLastAddedLabel(2011), '#2011');
        assert.equal(pastWords.size, usedWords.size - 1);
        assert.equal(pastWords.has('FLUSH'), true);
    });

    it('wires the last-word-added indicator to the local cutoff helper', () => {
        assert.match(html, /Last word added:/);
        assert.match(html, /id="lastWordAdded"/);
        assert.match(html, /getLastAddedPuzzleNumber/);
        assert.match(html, /formatLastAddedLabel/);
    });
});
