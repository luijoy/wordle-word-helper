'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
    parseRecentAnswers,
    formatRecentAnswers,
    getPuzzleNumberForDate,
    inspectWordList
} = require('../lib/wordle');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

describe('dated recent words', () => {
    it('maps official Wordle dates to the published puzzle numbers', () => {
        assert.equal(getPuzzleNumberForDate('2021-06-19'), 0);
        assert.equal(getPuzzleNumberForDate('2026-12-16'), 2006);
        assert.equal(getPuzzleNumberForDate('2026-12-21'), 2011);
        assert.equal(getPuzzleNumberForDate('2026-12-22'), 2012);
    });

    it('stores recent answers with matching dates and puzzle numbers', () => {
        const recentAnswers = parseRecentAnswers(html);
        assert.ok(recentAnswers.length >= 5);

        for (const [word, date, puzzleNumber] of recentAnswers) {
            assert.match(word, /^[A-Z]{5}$/);
            assert.equal(puzzleNumber, getPuzzleNumberForDate(date));
        }

        assert.deepEqual(recentAnswers[0], ['DOZEN', '2026-12-22', 2012]);
        assert.deepEqual(inspectWordList(html, new Date('2026-12-23T08:15:00Z')).errors, []);
    });

    it('rewrites recent answers with puzzle numbers so daily updater runs stay in sync', () => {
        const formatted = formatRecentAnswers([
            ['FLUSH', '2026-12-21', 2011],
            ['NEXUS', '2026-12-20']
        ]);
        assert.match(formatted, /\["FLUSH", "2026-12-21", 2011\]/);
        assert.match(formatted, /\["NEXUS", "2026-12-20", 2010\]/);
    });

    it('keeps the recent-words renderer tied to date and puzzle metadata', () => {
        const cutoffSource = fs.readFileSync(path.join(__dirname, '..', 'client-cutoff.js'), 'utf8');
        assert.match(html, /function getPastRecentWords\(\)/);
        assert.match(cutoffSource, /\.slice\(0, limit\)/);
        assert.match(html, /class="recent-word-text"/);
        assert.match(html, /#\$\{puzzleNumber\}/);
        assert.match(html, /e\.target\.closest\('\.recent-word'\)/);
    });
});
