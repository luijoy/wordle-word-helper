'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
    getCalendarDate,
    getConservativeToday,
    getLatestEligiblePuzzleDate,
    isEligiblePuzzleDate
} = require('../lib/wordle');

describe('1-day non-spoiler cutoff', () => {
    it('uses America/New_York for the official Wordle calendar date', () => {
        const now = new Date('2026-12-23T04:30:00Z'); // 11:30 PM EST on Dec 22
        assert.equal(getCalendarDate(now, 'America/New_York'), '2026-12-22');
        assert.equal(getCalendarDate(now, 'UTC'), '2026-12-23');
    });

    it('treats the earliest current timezone date as today so a puzzle is never published while anyone can still be playing it', () => {
        const now = new Date('2026-12-23T06:30:00Z');
        assert.equal(getCalendarDate(now, 'Etc/GMT+12'), '2026-12-22');
        assert.equal(getConservativeToday(now), '2026-12-22');
        assert.equal(getLatestEligiblePuzzleDate(now), '2026-12-21');
    });

    it('makes yesterday eligible only after every timezone has rolled over', () => {
        const now = new Date('2026-12-23T12:30:00Z');
        assert.equal(getCalendarDate(now, 'America/New_York'), '2026-12-23');
        assert.equal(getCalendarDate(now, 'Etc/GMT+12'), '2026-12-23');
        assert.equal(getLatestEligiblePuzzleDate(now), '2026-12-22');
        assert.equal(isEligiblePuzzleDate('2026-12-22', now), true);
        assert.equal(isEligiblePuzzleDate('2026-12-23', now), false);
    });

    it('never treats today as eligible, including in the furthest-ahead timezone', () => {
        const now = new Date('2026-12-23T10:30:00Z'); // already Dec 24 in UTC+14
        assert.equal(getCalendarDate(now, 'Pacific/Kiritimati'), '2026-12-24');
        assert.equal(isEligiblePuzzleDate('2026-12-23', now), false);
        assert.equal(isEligiblePuzzleDate('2026-12-24', now), false);
        assert.ok(getLatestEligiblePuzzleDate(now) < '2026-12-23');
    });
});
