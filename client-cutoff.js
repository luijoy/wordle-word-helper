(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.WordleClientCutoff = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function getLocalToday(now = new Date()) {
        return now.getFullYear() + '-' +
            String(now.getMonth() + 1).padStart(2, '0') + '-' +
            String(now.getDate()).padStart(2, '0');
    }

    function getPastUsedWords(usedWords, wordDates, localToday) {
        const pastWords = new Set();
        for (const word of usedWords) {
            const date = wordDates[word];
            if (!date || date < localToday) {
                pastWords.add(word);
            }
        }
        return pastWords;
    }

    function getPastRecentWords(recentAnswers, localToday, limit = 5) {
        return recentAnswers
            .filter(([, date]) => date < localToday)
            .slice(0, limit);
    }

    function getLastUpdatedDate(recentAnswers, localToday) {
        const pastRecentWords = getPastRecentWords(recentAnswers, localToday, 1);
        return pastRecentWords.length > 0 ? pastRecentWords[0][1] : null;
    }

    function getLastAddedPuzzleNumber(recentAnswers, localToday) {
        const pastRecentWords = getPastRecentWords(recentAnswers, localToday, 1);
        return pastRecentWords.length > 0 ? pastRecentWords[0][2] : null;
    }

    function formatLastAddedLabel(puzzleNumber) {
        return Number.isInteger(puzzleNumber) ? `#${puzzleNumber}` : 'Unknown';
    }

    function formatLastUpdatedLabel(dateStr) {
        if (!dateStr) return 'Unknown';
        const date = new Date(`${dateStr}T00:00:00Z`);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            timeZone: 'UTC'
        });
    }

    return {
        getLocalToday,
        getPastUsedWords,
        getPastRecentWords,
        getLastUpdatedDate,
        getLastAddedPuzzleNumber,
        formatLastUpdatedLabel,
        formatLastAddedLabel
    };
}));
