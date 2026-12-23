'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
    getCalendarDate,
    getEarliestToday,
    getConservativeToday,
    getLatestEligiblePuzzleDate,
    isEligiblePuzzleDate
} = require('../lib/wordle');

describe('UTC+14 storage cutoff', () => {
    it('uses America/New_York for the official Wordle calendar date', () => {
        const now = new Date('2026-12-23T04:30:00Z'); // 11:30 PM EST on Dec 22
        assert.equal(getCalendarDate(now, 'America/New_York'), '2026-12-22');
        assert.equal(getCalendarDate(now, 'UTC'), '2026-12-23');
    });

    it('stores yesterday in UTC+14 even while later timezones are still on that puzzle date', () => {
        const now = new Date('2026-12-23T08:15:00Z'); // Dec 23 in Sydney / UTC+14, still Dec 22 in Hawaii
        assert.equal(getCalendarDate(now, 'Pacific/Kiritimati'), '2026-12-23');
        assert.equal(getCalendarDate(now, 'Australia/Sydney'), '2026-12-23');
        assert.equal(getCalendarDate(now, 'Pacific/Honolulu'), '2026-12-22');
        assert.equal(getEarliestToday(now), '2026-12-23');
        assert.equal(getConservativeToday(now), '2026-12-23');
        assert.equal(getLatestEligiblePuzzleDate(now), '2026-12-22');
        assert.equal(isEligiblePuzzleDate('2026-12-22', now), true);
        assert.equal(isEligiblePuzzleDate('2026-12-23', now), false);
    });

    it('does not store a puzzle date until UTC+14 has moved on to the next day', () => {
        const beforeRollover = new Date('2026-12-22T09:59:00Z');
        assert.equal(getCalendarDate(beforeRollover, 'Pacific/Kiritimati'), '2026-12-22');
        assert.equal(getLatestEligiblePuzzleDate(beforeRollover), '2026-12-21');
        assert.equal(isEligiblePuzzleDate('2026-12-22', beforeRollover), false);

        const afterRollover = new Date('2026-12-22T10:15:00Z');
        assert.equal(getCalendarDate(afterRollover, 'Pacific/Kiritimati'), '2026-12-23');
        assert.equal(getLatestEligiblePuzzleDate(afterRollover), '2026-12-22');
        assert.equal(isEligiblePuzzleDate('2026-12-22', afterRollover), true);
        assert.equal(isEligiblePuzzleDate('2026-12-23', afterRollover), false);
    });

    it('never treats the current UTC+14 puzzle as eligible', () => {
        const now = new Date('2026-12-23T10:30:00Z'); // already Dec 24 in UTC+14
        assert.equal(getCalendarDate(now, 'Pacific/Kiritimati'), '2026-12-24');
        assert.equal(getLatestEligiblePuzzleDate(now), '2026-12-23');
        assert.equal(isEligiblePuzzleDate('2026-12-23', now), true);
        assert.equal(isEligiblePuzzleDate('2026-12-24', now), false);
    });
});
