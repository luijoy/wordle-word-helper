'use strict';

const { getPuzzleNumberForDate } = require('../lib/wordle');

function buildHtml({ words, recentAnswers, total, lastUpdated }) {
    const wordRows = [];
    const sorted = [...words].sort();
    for (let i = 0; i < sorted.length; i += 10) {
        wordRows.push('            ' + sorted.slice(i, i + 10).map((word) => `"${word}"`).join(', '));
    }
    const recentRows = recentAnswers.map(([word, date, puzzleNumber]) => {
        const number = Number.isInteger(puzzleNumber) ? puzzleNumber : getPuzzleNumberForDate(date);
        return `            ["${word}", "${date}", ${number}]`;
    });

    return `<!DOCTYPE html>
<html>
<body>
    <script>
        // Total: ${total ?? sorted.length} words
        const usedWords = new Set([
${wordRows.join(',\n')}
        ]);
        const recentAnswers = [
${recentRows.join(',\n')}
        ];
        function getPastUsedWords() { return usedWords; }
        function formatRecentChipDate() { return ''; }
        lastUpdatedSpan.textContent = "${lastUpdated || 'December 19, 2026'}";
        const cutoffScript = 'client-cutoff.js';
        function formatLastUpdatedLabel() { return ''; }
        const recentWordDateClass = 'recent-word-date';
        const recentWordNumberClass = 'recent-word-number';
    </script>
</body>
</html>
`;
}

function createNytFetcher(answersByDate) {
    const requestedDates = [];
    async function fetcher(url) {
        const match = url.match(/(\d{4}-\d{2}-\d{2})\.json$/);
        if (!match) {
            throw new Error(`Unexpected URL ${url}`);
        }
        const dateStr = match[1];
        requestedDates.push(dateStr);
        const answer = answersByDate[dateStr];
        if (!answer) {
            throw new Error(`No fixture for ${dateStr}`);
        }
        return answer;
    }
    fetcher.requestedDates = requestedDates;
    return fetcher;
}

function nytPayload(solution, printDate, puzzleNumber) {
    return {
        id: puzzleNumber,
        solution,
        print_date: printDate,
        days_since_launch: puzzleNumber,
        editor: 'Test Editor'
    };
}

module.exports = {
    buildHtml,
    createNytFetcher,
    nytPayload
};
