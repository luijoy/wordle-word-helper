#!/usr/bin/env node
'use strict';

const https = require('https');
const { checkFreshness } = require('./lib/wordle');

const PUBLISHED_URL = process.env.WORDLE_PUBLISHED_URL || 'https://luijoy.github.io/wordle-word-helper/';

function fetchText(url) {
    return new Promise((resolve, reject) => {
        const request = https.get(url, {
            headers: {
                'User-Agent': 'wordle-word-helper/1.0'
            }
        }, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
                const body = Buffer.concat(chunks).toString('utf8');
                if (res.statusCode !== 200) {
                    reject(new Error(`Failed to fetch ${url}: HTTP ${res.statusCode}`));
                    return;
                }
                resolve(body);
            });
        });
        request.setTimeout(15000, () => {
            request.destroy(new Error(`Timed out fetching ${url}`));
        });
        request.on('error', reject);
    });
}

async function main() {
    const includePublished = process.argv.includes('--published');
    const publishedHtml = includePublished ? await fetchText(PUBLISHED_URL) : null;
    const result = await checkFreshness({ publishedHtml });
    console.log(
        `Freshness check passed: ${result.word} (#${result.puzzleNumber}, ${result.latestEligibleDate}) is present and at least 1 day old`
    );
}

main().catch((error) => {
    console.error(`ALERT: ${error.message}`);
    process.exit(1);
});
