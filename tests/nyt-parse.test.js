'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseNytWordleResponse, fetchNytAnswer } = require('../lib/wordle');
const { nytPayload } = require('./helpers');

describe('NYT API response parsing', () => {
    it('parses a valid official payload and uppercases the solution', () => {
        const parsed = parseNytWordleResponse(nytPayload('stuck', '2026-12-19', 2009), '2026-12-19');
        assert.deepEqual(parsed, {
            word: 'STUCK',
            printDate: '2026-12-19',
            puzzleNumber: 2009
        });
    });

    it('rejects a missing or malformed solution', () => {
        assert.throws(
            () => parseNytWordleResponse({ print_date: '2026-12-19', days_since_launch: 2009 }, '2026-12-19'),
            /invalid solution/
        );
        assert.throws(
            () => parseNytWordleResponse(nytPayload('toolong', '2026-12-19', 2009), '2026-12-19'),
            /invalid solution/
        );
    });

    it('rejects a date mismatch so a future puzzle cannot be stored under yesterday', () => {
        assert.throws(
            () => parseNytWordleResponse(nytPayload('today', '2026-12-23', 2013), '2026-12-22'),
            /date mismatch/
        );
    });

    it('rejects invalid JSON payloads from the fetcher', async () => {
        await assert.rejects(
            () => fetchNytAnswer('2026-12-22', async () => 'not-json-object'),
            /empty response|invalid/
        );
    });
});
