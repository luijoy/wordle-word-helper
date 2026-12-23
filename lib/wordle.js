'use strict';

const fs = require('fs');
const https = require('https');

const HTML_PATH = 'index.html';
const NYT_WORDLE_URL = 'https://www.nytimes.com/svc/wordle/v2';
const WORDLE_TIME_ZONE = 'America/New_York';
// UTC+14 is the earliest timezone on Earth. A puzzle date becomes storable
// once it is yesterday there, even if later timezones are still playing it.
const FIRST_TIME_ZONE = 'Pacific/Kiritimati';
const RECENT_ANSWER_COUNT = 6;
const FETCH_LOOKBACK_DAYS = 21;
const WORD_PATTERN = /^[A-Z]{5}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const WORDLE_LAUNCH_DATE = '2021-06-19';

function getCalendarDate(now, timeZone) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(now);
}

function addUtcDays(dateStr, days) {
    const date = new Date(`${dateStr}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

function compareDateStrings(a, b) {
    return a.localeCompare(b);
}

function getPuzzleNumberForDate(dateStr) {
    if (!DATE_PATTERN.test(dateStr)) {
        throw new Error(`Invalid puzzle date ${dateStr}`);
    }
    const launch = Date.parse(`${WORDLE_LAUNCH_DATE}T00:00:00Z`);
    const date = Date.parse(`${dateStr}T00:00:00Z`);
    return Math.round((date - launch) / 86400000);
}

function daysBetween(laterDate, earlierDate) {
    const later = Date.parse(`${laterDate}T00:00:00Z`);
    const earlier = Date.parse(`${earlierDate}T00:00:00Z`);
    return Math.round((later - earlier) / 86400000);
}

function getEarliestToday(now = new Date()) {
    return getCalendarDate(now, FIRST_TIME_ZONE);
}

function getConservativeToday(now = new Date()) {
    return getEarliestToday(now);
}

// Latest puzzle date that is already yesterday in UTC+14.
// The current UTC+14 Wordle is never eligible.
function getLatestEligiblePuzzleDate(now = new Date()) {
    return addUtcDays(getEarliestToday(now), -1);
}

function isEligiblePuzzleDate(printDate, now = new Date()) {
    return DATE_PATTERN.test(printDate) && printDate <= getLatestEligiblePuzzleDate(now);
}

function parseNytWordleResponse(payload, expectedDate) {
    if (!payload || typeof payload !== 'object') {
        throw new Error(`NYT Wordle API returned an empty response for ${expectedDate}`);
    }

    const solution = typeof payload.solution === 'string' ? payload.solution.trim().toUpperCase() : '';
    const printDate = payload.print_date || expectedDate;
    const puzzleNumber = Number(payload.days_since_launch);

    if (!WORD_PATTERN.test(solution)) {
        throw new Error(`NYT Wordle API returned an invalid solution for ${expectedDate}`);
    }
    if (!DATE_PATTERN.test(printDate)) {
        throw new Error(`NYT Wordle API returned an invalid print_date for ${expectedDate}`);
    }
    if (printDate !== expectedDate) {
        throw new Error(`NYT Wordle API date mismatch: requested ${expectedDate}, got ${printDate}`);
    }
    if (!Number.isInteger(puzzleNumber) || puzzleNumber < 0) {
        throw new Error(`NYT Wordle API returned an invalid puzzle number for ${expectedDate}`);
    }

    return {
        word: solution,
        printDate,
        puzzleNumber
    };
}

function fetchJson(url) {
    return new Promise((resolve, reject) => {
        const request = https.get(url, {
            headers: {
                Accept: 'application/json',
                'User-Agent': 'wordle-word-helper/1.0'
            }
        }, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
                const body = Buffer.concat(chunks).toString('utf8');
                if (res.statusCode !== 200) {
                    reject(new Error(`NYT Wordle API HTTP ${res.statusCode} for ${url}`));
                    return;
                }
                try {
                    resolve(JSON.parse(body));
                } catch (error) {
                    reject(new Error(`NYT Wordle API returned invalid JSON for ${url}`));
                }
            });
        });

        request.setTimeout(15000, () => {
            request.destroy(new Error(`NYT Wordle API timed out for ${url}`));
        });
        request.on('error', reject);
    });
}

async function fetchNytAnswer(dateStr, fetcher = fetchJson) {
    const payload = await fetcher(`${NYT_WORDLE_URL}/${dateStr}.json`);
    return parseNytWordleResponse(payload, dateStr);
}

function parseUsedWords(html) {
    const match = html.match(/const usedWords = new Set\(\[([\s\S]*?)\]\)/);
    if (!match) {
        throw new Error('Could not find usedWords in index.html');
    }
    return (match[1].match(/"([A-Z]+)"/g) || []).map((token) => token.replace(/"/g, ''));
}

function parseRecentAnswers(html) {
    const match = html.match(/const recentAnswers = \[([\s\S]*?)\];/);
    if (!match) {
        throw new Error('Could not find recentAnswers in index.html');
    }
    const answers = [];
    const entryPattern = /\["([A-Z]{5})", "(\d{4}-\d{2}-\d{2})", (\d+)\]/g;
    let entryMatch;
    while ((entryMatch = entryPattern.exec(match[1])) !== null) {
        answers.push([entryMatch[1], entryMatch[2], Number(entryMatch[3])]);
    }
    return answers;
}

function formatUsedWords(words) {
    const sorted = Array.from(new Set(words)).sort();
    const rows = [];
    for (let i = 0; i < sorted.length; i += 10) {
        rows.push('            ' + sorted.slice(i, i + 10).map((word) => `"${word}"`).join(', '));
    }
    return `const usedWords = new Set([\n${rows.join(',\n')}\n        ])`;
}

function formatRecentAnswers(answers) {
    const rows = answers.map(([word, date, puzzleNumber]) => {
        const number = Number.isInteger(puzzleNumber) ? puzzleNumber : getPuzzleNumberForDate(date);
        return `            ["${word}", "${date}", ${number}]`;
    });
    return `const recentAnswers = [\n${rows.join(',\n')}\n        ];`;
}

function formatDisplayDate(dateStr) {
    const date = new Date(`${dateStr}T00:00:00Z`);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC'
    });
}

function applyWordData(html, words, recentAnswers, latestEligibleDate) {
    let nextHtml = html.replace(
        /const usedWords = new Set\(\[([\s\S]*?)\]\)/,
        formatUsedWords(words)
    );
    nextHtml = nextHtml.replace(
        /const recentAnswers = \[([\s\S]*?)\];/,
        formatRecentAnswers(recentAnswers)
    );
    nextHtml = nextHtml.replace(
        /\/\/ Total: \d+ words/,
        `// Total: ${new Set(words).size} words`
    );
    nextHtml = nextHtml.replace(
        /lastUpdatedSpan\.textContent = "[^"]+"/,
        `lastUpdatedSpan.textContent = "${formatDisplayDate(latestEligibleDate)}"`
    );
    return nextHtml;
}

function inspectWordList(html, now = new Date()) {
    const words = parseUsedWords(html);
    const recentAnswers = parseRecentAnswers(html);
    const uniqueWords = new Set(words);
    const latestEligibleDate = getLatestEligiblePuzzleDate(now);
    const earliestToday = getEarliestToday(now);
    const errors = [];

    if (words.length === 0) {
        errors.push('usedWords is empty');
    }
    if (words.length !== uniqueWords.size) {
        errors.push('usedWords contains duplicate entries');
    }
    if (words.some((word) => !WORD_PATTERN.test(word))) {
        errors.push('usedWords contains a value that is not a 5-letter A-Z word');
    }
    const sorted = [...words].sort();
    if (words.some((word, index) => word !== sorted[index])) {
        errors.push('usedWords is not sorted alphabetically');
    }
    if (recentAnswers.length === 0) {
        errors.push('recentAnswers is empty');
    }

    for (let i = 0; i < recentAnswers.length; i++) {
        const [word, date, puzzleNumber] = recentAnswers[i];
        if (!WORD_PATTERN.test(word) || !DATE_PATTERN.test(date) || !Number.isInteger(puzzleNumber) || puzzleNumber < 0) {
            errors.push(`recentAnswers entry ${i} is malformed`);
            continue;
        }
        if (!uniqueWords.has(word)) {
            errors.push(`recent answer ${word} (${date}) is missing from usedWords`);
        }
        if (date >= earliestToday) {
            errors.push(`recent answer ${word} (${date}) is still today in UTC+14 and would spoil a current puzzle`);
        }
        const expectedNumber = getPuzzleNumberForDate(date);
        if (puzzleNumber !== expectedNumber) {
            errors.push(`recent answer ${word} (${date}) has puzzle number #${puzzleNumber}, expected #${expectedNumber}`);
        }
        if (i > 0) {
            const [, previousDate, previousNumber] = recentAnswers[i - 1];
            if (previousDate <= date) {
                errors.push('recentAnswers is not ordered newest first');
            }
            const dayGap = daysBetween(previousDate, date);
            if (Number.isInteger(previousNumber) && previousNumber - puzzleNumber !== dayGap) {
                errors.push(`recentAnswers puzzle numbers are not consecutive with their dates`);
            }
        }
    }

    if (!html.includes('recent-word-date') || !html.includes('recent-word-number')) {
        errors.push('index.html is missing dated/numbered recent-word labels');
    }
    if (!html.includes('function formatRecentChipDate(')) {
        errors.push('index.html is missing formatRecentChipDate(), so recent words cannot show their puzzle day');
    }

    const totalMatch = html.match(/\/\/ Total: (\d+) words/);
    if (!totalMatch) {
        errors.push('index.html is missing the used-word total comment');
    } else if (Number(totalMatch[1]) !== uniqueWords.size) {
        errors.push(`used-word total comment is ${totalMatch[1]}, expected ${uniqueWords.size}`);
    }

    if (!html.includes('lastUpdatedSpan.textContent') || !html.includes('formatLastUpdatedLabel')) {
        errors.push('index.html is missing the last-updated date assignment');
    }
    if (!html.includes('function getPastUsedWords()') && !html.includes('WordleClientCutoff.getPastUsedWords')) {
        errors.push('index.html is missing getPastUsedWords(), so the app cannot hide same-day answers');
    }
    if (!html.includes('client-cutoff.js')) {
        errors.push('index.html is missing client-cutoff.js, so local-timezone filtering cannot run');
    }

    return {
        words,
        recentAnswers,
        latestEligibleDate,
        earliestToday,
        conservativeToday: earliestToday,
        errors
    };
}

function assertNoSpoilers(recentAnswers, now = new Date()) {
    const earliestToday = getEarliestToday(now);
    const spoiler = recentAnswers.find((entry) => entry[1] >= earliestToday);
    if (spoiler) {
        throw new Error(`Refusing to publish ${spoiler[0]} (${spoiler[1]}) because it is still today in UTC+14`);
    }
}

async function collectEligibleAnswers(now, fetcher, lookbackDays = FETCH_LOOKBACK_DAYS) {
    const latestEligibleDate = getLatestEligiblePuzzleDate(now);
    const answers = [];

    for (let i = 0; i < lookbackDays; i++) {
        const dateStr = addUtcDays(latestEligibleDate, -i);
        if (!isEligiblePuzzleDate(dateStr, now)) {
            throw new Error(`Internal cutoff error: attempted to fetch ineligible date ${dateStr}`);
        }
        const answer = await fetchNytAnswer(dateStr, fetcher);
        if (!isEligiblePuzzleDate(answer.printDate, now)) {
            throw new Error(`Refusing ineligible NYT answer dated ${answer.printDate}`);
        }
        answers.push(answer);
    }

    answers.sort((a, b) => compareDateStrings(b.printDate, a.printDate));
    return answers;
}

async function updateWordList({
    htmlPath = HTML_PATH,
    now = new Date(),
    fetcher = fetchJson,
    write = true
} = {}) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const existingWords = parseUsedWords(html);
    const latestEligibleDate = getLatestEligiblePuzzleDate(now);
    const eligibleAnswers = await collectEligibleAnswers(now, fetcher);
    const nextWords = new Set(existingWords);
    const added = [];

    for (const answer of eligibleAnswers) {
        if (!nextWords.has(answer.word)) {
            nextWords.add(answer.word);
            added.push(answer);
        }
    }

    const recentAnswers = eligibleAnswers
        .slice(0, RECENT_ANSWER_COUNT)
        .map((answer) => [answer.word, answer.printDate, answer.puzzleNumber]);

    assertNoSpoilers(recentAnswers, now);

    const nextHtml = applyWordData(html, nextWords, recentAnswers, latestEligibleDate);
    const inspection = inspectWordList(nextHtml, now);
    if (inspection.errors.length > 0) {
        throw new Error(`Updated word list failed integrity checks: ${inspection.errors.join('; ')}`);
    }

    const changed = nextHtml !== html;
    if (write && changed) {
        fs.writeFileSync(htmlPath, nextHtml);
    }

    return {
        changed,
        added,
        wordCount: nextWords.size,
        latestEligibleDate,
        recentAnswers,
        html: nextHtml
    };
}

async function checkFreshness({
    htmlPath = HTML_PATH,
    now = new Date(),
    fetcher = fetchJson,
    publishedHtml = null
} = {}) {
    const latestEligibleDate = getLatestEligiblePuzzleDate(now);
    const expected = await fetchNytAnswer(latestEligibleDate, fetcher);
    const sources = [{ name: htmlPath, html: fs.readFileSync(htmlPath, 'utf8') }];
    if (publishedHtml != null) {
        sources.push({ name: 'published GitHub Pages list', html: publishedHtml });
    }

    const failures = [];
    for (const source of sources) {
        const inspection = inspectWordList(source.html, now);
        if (inspection.errors.length > 0) {
            failures.push(`${source.name}: ${inspection.errors.join('; ')}`);
            continue;
        }

        const latestRecent = inspection.recentAnswers[0];
        if (!latestRecent) {
            failures.push(`${source.name}: recentAnswers is empty, so the latest eligible Wordle cannot be verified`);
            continue;
        }
        if (latestRecent[1] !== latestEligibleDate) {
            failures.push(
                `${source.name}: latest stored puzzle date is ${latestRecent[1]}, expected eligible date ${latestEligibleDate}`
            );
        }
        if (latestRecent[0] !== expected.word) {
            failures.push(
                `${source.name}: latest stored word for ${latestEligibleDate} is ${latestRecent[0]}, expected ${expected.word}`
            );
        }
        if (!inspection.words.includes(expected.word)) {
            failures.push(
                `${source.name}: eligible Wordle ${expected.word} from ${latestEligibleDate} (#${expected.puzzleNumber}) is missing from usedWords`
            );
        }
        const hasDatedAnswer = inspection.recentAnswers.some(
            ([word, date, puzzleNumber]) => word === expected.word && date === latestEligibleDate && puzzleNumber === expected.puzzleNumber
        );
        if (!hasDatedAnswer) {
            failures.push(
                `${source.name}: eligible Wordle ${expected.word} (${latestEligibleDate}, #${expected.puzzleNumber}) has not been added`
            );
        }
    }

    if (failures.length > 0) {
        const error = new Error(
            `Wordle freshness check failed for eligible puzzle ${latestEligibleDate} (#${expected.puzzleNumber} ${expected.word}): ${failures.join(' | ')}`
        );
        error.failures = failures;
        throw error;
    }

    return {
        latestEligibleDate,
        word: expected.word,
        puzzleNumber: expected.puzzleNumber
    };
}

module.exports = {
    HTML_PATH,
    NYT_WORDLE_URL,
    WORDLE_TIME_ZONE,
    FIRST_TIME_ZONE,
    RECENT_ANSWER_COUNT,
    FETCH_LOOKBACK_DAYS,
    WORDLE_LAUNCH_DATE,
    getCalendarDate,
    addUtcDays,
    getPuzzleNumberForDate,
    getEarliestToday,
    getConservativeToday,
    getLatestEligiblePuzzleDate,
    isEligiblePuzzleDate,
    parseNytWordleResponse,
    fetchJson,
    fetchNytAnswer,
    parseUsedWords,
    parseRecentAnswers,
    formatUsedWords,
    formatRecentAnswers,
    applyWordData,
    inspectWordList,
    assertNoSpoilers,
    collectEligibleAnswers,
    updateWordList,
    checkFreshness
};
