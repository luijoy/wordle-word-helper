'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function indexOfOrThrow(source, snippet) {
    const index = source.indexOf(snippet);
    assert.notEqual(index, -1, `Missing expected markup: ${snippet}`);
    return index;
}

describe('search result layout', () => {
    it('places the answer display directly below the search input and above recent words', () => {
        const searchBoxIndex = indexOfOrThrow(html, 'class="search-box"');
        const inputIndex = indexOfOrThrow(html, 'id="wordInput"');
        const resultIndex = indexOfOrThrow(html, 'id="result"');
        const recentIndex = indexOfOrThrow(html, 'class="recent-words-strip"');
        const statsIndex = indexOfOrThrow(html, 'class="stats"');

        assert.ok(searchBoxIndex < inputIndex, 'search input should live inside the search box');
        assert.ok(inputIndex < resultIndex, 'result display should come after the search input');
        assert.ok(resultIndex < recentIndex, 'result display should come before the recent words strip');
        assert.ok(recentIndex < statsIndex, 'recent words should remain above the stats line');
    });

    it('keeps the result panel in normal document flow so it stays above the iPad keyboard', () => {
        assert.match(html, /id="result" class="result"/);
        assert.doesNotMatch(html, /\.result\s*\{[^}]*position:\s*(absolute|fixed)/);
        assert.match(html, /\.result\s*\{[^}]*display:\s*none/);
    });

    it('renders each recent word with a compact day label and puzzle number', () => {
        assert.match(html, /class="recent-word-date"/);
        assert.match(html, /class="recent-word-number"/);
        assert.match(html, /function formatRecentChipDate\(/);
        assert.match(html, /data-date="\$\{date\}"/);
        assert.match(html, /data-puzzle="\$\{puzzleNumber\}"/);
        assert.match(html, /\["DOZEN", "2026-12-22", 2012\]/);
        assert.match(html, /\["FLUSH", "2026-12-21", 2011\]/);
        assert.match(html, /month: 'short'/);
        assert.match(html, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
    });

    it('shows the last added puzzle number beside the last-updated footer line', () => {
        const lastUpdatedIndex = indexOfOrThrow(html, 'id="lastUpdated"');
        const lastWordAddedIndex = indexOfOrThrow(html, 'id="lastWordAdded"');
        assert.ok(lastUpdatedIndex < lastWordAddedIndex, 'last word added should sit with the footer metadata');
        assert.match(html, /Last word added:/);
    });

    it('keeps a one-tap clear button on the main search input', () => {
        const searchBoxIndex = indexOfOrThrow(html, 'class="search-box"');
        const inputIndex = indexOfOrThrow(html, 'id="wordInput"');
        const clearIndex = indexOfOrThrow(html, 'id="clearSearch"');
        const resultIndex = indexOfOrThrow(html, 'id="result"');

        assert.ok(searchBoxIndex < inputIndex, 'search input should live inside the search box');
        assert.ok(inputIndex < clearIndex, 'clear button should sit with the search input');
        assert.ok(clearIndex < resultIndex, 'clear button should stay above the result panel');
        assert.match(html, /id="wordInput"/);
        assert.match(html, /type="text"\s+id="wordInput"/);
        assert.match(html, /id="clearSearch"[\s\S]*type="button"|type="button"[\s\S]*id="clearSearch"/);
        assert.match(html, /aria-label="Clear search"/);
        assert.match(html, /id="clearSearch"[\s\S]*hidden/);
        assert.match(html, /\.clear-search\s*\{[^}]*width:\s*44px/);
        assert.match(html, /\.clear-search\s*\{[^}]*height:\s*44px/);
        assert.match(html, /#wordInput\s*\{[^}]*padding:\s*18px 52px/);
        assert.match(html, /@media \(max-width: 480px\)[\s\S]*#wordInput\s*\{[^}]*padding:\s*16px 48px 16px 18px/);
        assert.doesNotMatch(html, /id="wordInput"[\s\S]*type="search"/);
    });

    it('keeps the status lines and replaces the bottom fluff footer', () => {
        assert.match(html, /words have been used so far/);
        assert.match(html, /Last updated:/);
        assert.match(html, /Last word added:/);
        assert.match(html, /<footer>\s*Made with ❤️ in Byron Bay\s*<\/footer>/);
        assert.doesNotMatch(html, /No ads\. No tracking\. Just answers\./);
    });
});
