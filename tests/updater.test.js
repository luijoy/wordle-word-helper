'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
    updateWordList,
    parseUsedWords,
    parseRecentAnswers,
    getPuzzleNumberForDate,
    FETCH_LOOKBACK_DAYS
} = require('../lib/wordle');
const { buildHtml, createNytFetcher, nytPayload } = require('./helpers');

function writeTempHtml(html) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wordle-updater-'));
    const htmlPath = path.join(dir, 'index.html');
    fs.writeFileSync(htmlPath, html);
    return htmlPath;
}

function buildLookbackFixtures(latestEligibleDate, latestWord) {
    const answers = {};
    const start = new Date(`${latestEligibleDate}T00:00:00Z`);
    for (let i = 0; i < FETCH_LOOKBACK_DAYS; i++) {
        const date = new Date(start);
        date.setUTCDate(start.getUTCDate() - i);
        const dateStr = date.toISOString().slice(0, 10);
        const word = i === 0 ? latestWord : `W${String(i).padStart(4, '0')}`.replace(/[0-9]/g, (digit) => 'ABCDEFGHIJ'[digit]);
        answers[dateStr] = nytPayload(i === 0 ? latestWord : word, dateStr, getPuzzleNumberForDate(dateStr));
    }
    return answers;
}

describe('updater logic', () => {
    it('adds eligible answers and never requests or stores today\'s puzzle', async () => {
        const now = new Date('2026-12-23T08:15:00Z');
        const htmlPath = writeTempHtml(buildHtml({
            words: ['STUCK', 'TREAD', 'VISTA'],
            recentAnswers: [
                ['STUCK', '2026-12-19'],
                ['TREAD', '2026-12-18']
            ]
        }));

        const fixtures = buildLookbackFixtures('2026-12-22', 'DOZEN');
        fixtures['2026-12-21'] = nytPayload('flush', '2026-12-21', 2011);
        fixtures['2026-12-20'] = nytPayload('nexus', '2026-12-20', 2010);
        fixtures['2026-12-23'] = nytPayload('hedge', '2026-12-23', 2013);

        const fetcher = createNytFetcher(fixtures);
        const result = await updateWordList({ htmlPath, now, fetcher });
        const html = fs.readFileSync(htmlPath, 'utf8');
        const words = parseUsedWords(html);
        const recentAnswers = parseRecentAnswers(html);

        assert.equal(result.latestEligibleDate, '2026-12-22');
        assert.equal(fetcher.requestedDates.includes('2026-12-23'), false);
        assert.equal(words.includes('HEDGE'), false);
        assert.equal(words.includes('DOZEN'), true);
        assert.equal(words.includes('FLUSH'), true);
        assert.equal(words.includes('NEXUS'), true);
        assert.deepEqual(recentAnswers[0], ['DOZEN', '2026-12-22', 2012]);
        assert.equal(recentAnswers.every(([, , puzzleNumber]) => Number.isInteger(puzzleNumber)), true);
        assert.equal(recentAnswers.some(([, date]) => date >= '2026-12-23'), false);
        assert.match(html, /\/\/ Total: \d+ words/);
        assert.match(html, /lastUpdatedSpan\.textContent = "December 22, 2026"/);
    });

    it('stores Dec 22 once UTC+14 has reached Dec 23, without storing the current UTC+14 puzzle', async () => {
        const now = new Date('2026-12-23T06:30:00Z');
        const htmlPath = writeTempHtml(buildHtml({
            words: ['STUCK'],
            recentAnswers: [['STUCK', '2026-12-19']]
        }));
        const fixtures = buildLookbackFixtures('2026-12-22', 'DOZEN');
        fixtures['2026-12-23'] = nytPayload('hedge', '2026-12-23', 2013);
        const fetcher = createNytFetcher(fixtures);

        const result = await updateWordList({ htmlPath, now, fetcher });
        const words = parseUsedWords(fs.readFileSync(htmlPath, 'utf8'));

        assert.equal(result.latestEligibleDate, '2026-12-22');
        assert.equal(fetcher.requestedDates.includes('2026-12-22'), true);
        assert.equal(fetcher.requestedDates.includes('2026-12-23'), false);
        assert.equal(words.includes('DOZEN'), true);
        assert.equal(words.includes('HEDGE'), false);
    });

    it('keeps Dec 22 unpublished while UTC+14 is still on that puzzle date', async () => {
        const now = new Date('2026-12-22T09:59:00Z');
        const htmlPath = writeTempHtml(buildHtml({
            words: ['FLUSH'],
            recentAnswers: [['FLUSH', '2026-12-21']]
        }));
        const fixtures = buildLookbackFixtures('2026-12-21', 'FLUSH');
        fixtures['2026-12-22'] = nytPayload('dozen', '2026-12-22', 2012);
        const fetcher = createNytFetcher(fixtures);

        const result = await updateWordList({ htmlPath, now, fetcher });
        const words = parseUsedWords(fs.readFileSync(htmlPath, 'utf8'));

        assert.equal(result.latestEligibleDate, '2026-12-21');
        assert.equal(fetcher.requestedDates.includes('2026-12-22'), false);
        assert.equal(words.includes('FLUSH'), true);
        assert.equal(words.includes('DOZEN'), false);
    });

    it('still records a reused answer in recentAnswers even when the word is already in usedWords', async () => {
        const now = new Date('2026-12-23T08:15:00Z');
        const htmlPath = writeTempHtml(buildHtml({
            words: ['DOZEN', 'STUCK'],
            recentAnswers: [['STUCK', '2026-12-19']]
        }));
        const fixtures = buildLookbackFixtures('2026-12-22', 'DOZEN');
        const fetcher = createNytFetcher(fixtures);

        const result = await updateWordList({ htmlPath, now, fetcher });
        assert.equal(result.added.some((answer) => answer.word === 'DOZEN'), false);
        assert.deepEqual(parseRecentAnswers(fs.readFileSync(htmlPath, 'utf8'))[0], ['DOZEN', '2026-12-22', 2012]);
    });
});

