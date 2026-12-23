#!/usr/bin/env node
'use strict';

const { updateWordList } = require('./lib/wordle');

async function main() {
    const result = await updateWordList();
    console.log(`Latest eligible puzzle date: ${result.latestEligibleDate}`);
    console.log(`Word count: ${result.wordCount}`);
    console.log(`Recent answers: ${result.recentAnswers.map(([word, date, puzzleNumber]) => `${word} (${date}, #${puzzleNumber})`).join(', ')}`);

    if (result.added.length === 0) {
        console.log(result.changed ? 'Updated recent answers / metadata' : 'No new words to add - list is up to date');
        return;
    }

    for (const answer of result.added) {
        console.log(`Added: ${answer.word} (${answer.printDate}, #${answer.puzzleNumber})`);
    }
    console.log(`Added ${result.added.length} new word(s)`);
}

main().catch((error) => {
    console.error(`Updater failed: ${error.message}`);
    process.exit(1);
});
