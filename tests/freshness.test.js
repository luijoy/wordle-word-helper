'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { checkFreshness } = require('../lib/wordle');
const { buildHtml, createNytFetcher, nytPayload } = require('./helpers');

function writeTempHtml(html) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wordle-freshness-'));
    const htmlPath = path.join(dir, 'index.html');
    fs.writeFileSync(htmlPath, html);
    return htmlPath;
}

describe('freshness check', () => {
    const now = new Date('2026-12-23T08:15:00Z');

    it('passes when the previous eligible puzzle is present', async () => {
        const htmlPath = writeTempHtml(buildHtml({
            words: ['DOZEN', 'FLUSH', 'NEXUS', 'STUCK'],
            recentAnswers: [
                ['DOZEN', '2026-12-22'],
                ['FLUSH', '2026-12-21'],
                ['NEXUS', '2026-12-20'],
                ['STUCK', '2026-12-19']
            ],
            lastUpdated: 'December 22, 2026'
        }));
        const fetcher = createNytFetcher({
            '2026-12-22': nytPayload('dozen', '2026-12-22', 2012)
        });

        const result = await checkFreshness({ htmlPath, now, fetcher });
        assert.equal(result.word, 'DOZEN');
        assert.equal(result.latestEligibleDate, '2026-12-22');
        assert.equal(fetcher.requestedDates.includes('2026-12-23'), false);
    });

    it('fails with a clear alert when the eligible word is missing', async () => {
        const htmlPath = writeTempHtml(buildHtml({
            words: ['FLUSH', 'NEXUS', 'STUCK'],
            recentAnswers: [
                ['FLUSH', '2026-12-21'],
                ['NEXUS', '2026-12-20'],
                ['STUCK', '2026-12-19']
            ]
        }));
        const fetcher = createNytFetcher({
            '2026-12-22': nytPayload('dozen', '2026-12-22', 2012)
        });

        await assert.rejects(
            () => checkFreshness({ htmlPath, now, fetcher }),
            /Freshness check failed|has not been added|expected eligible date 2026-12-22/
        );
    });

    it('fails if today\'s puzzle was added early', async () => {
        const htmlPath = writeTempHtml(buildHtml({
            words: ['DOZEN', 'TODAY'],
            recentAnswers: [
                ['TODAY', '2026-12-23'],
                ['DOZEN', '2026-12-22']
            ]
        }));
        const fetcher = createNytFetcher({
            '2026-12-22': nytPayload('dozen', '2026-12-22', 2012)
        });

        await assert.rejects(
            () => checkFreshness({ htmlPath, now, fetcher }),
            /spoil a current puzzle|still today in UTC\+14/
        );
    });
});
