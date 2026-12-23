# Wordle Word Checker

A simple, ad-free website to check if a word has already been used in Wordle.

## How to Use

1. Open `index.html` in a browser
2. Type any 5-letter word
3. See instantly if it's been used before AND if it's a valid English word

## Quick Setup (GitHub Pages - Recommended)

This is the easiest way to host the site with automatic daily updates:

### Step 1: Create GitHub Repository
1. Go to [github.com](https://github.com) and sign in (or create a free account)
2. Click the **+** button → **New repository**
3. Name it `wordle-checker` (or anything you like)
4. Make it **Public**
5. Click **Create repository**

### Step 2: Upload Files
1. Click **uploading an existing file**
2. Drag and drop the entire project contents (including the `.github` folder)
3. Click **Commit changes**

### Step 3: Enable GitHub Pages
1. Go to **Settings** → **Pages** (in the left sidebar)
2. Under "Source", select **Deploy from a branch** and choose `main`
3. Your site will be live at `https://yourusername.github.io/wordle-checker`

### Step 4: Enable Auto-Updates (Already Configured!)
The `.github/workflows/update-words.yml` file automatically:
- Runs every day at 10:15 UTC, just after midnight in UTC+14
- Fetches official NYT Wordle answers that are already yesterday in UTC+14
- Adds those words to the used list
- Commits the change

The current UTC+14 Wordle is never written to the site. The browser then hides any stored answer whose puzzle date is still today in the visitor's local timezone.

To manually trigger an update:
1. Go to **Actions** tab
2. Click **Update Wordle Words Daily**
3. Click **Run workflow**

### Freshness alerts
The **Check Wordle Word Freshness** workflow (`.github/workflows/check-word-freshness.yml`) runs daily at 11:15 UTC, after the updater. It verifies that the previous eligible puzzle is in `index.html` and on the published GitHub Pages list. If that word is missing, the workflow fails with a clear error so a chat alert can be hooked to the failed run.

## Tests

```
npm test
```

The suite covers NYT response parsing, the UTC+14 storage cutoff, local-timezone client filtering, the last-word-added indicator, updater behavior, used-word data integrity, dated recent-word labels, and the freshness check.

## Other Hosting Options

### Local Use Only
Just open `index.html` directly in your browser - no server needed!
You'll need to run `node update-words.js` to add newly eligible words.

### Netlify (No Auto-Updates)
1. Go to [netlify.com/drop](https://netlify.com/drop)
2. Drag and drop the folder
3. Your site is live instantly!

### Vercel
Connect your GitHub repo for automatic deployments.

## Manual Updates

If not using GitHub Actions, add new words manually:

1. Open `index.html` in a text editor
2. Find the `usedWords` set
3. Add the new word in alphabetical order: `"NEWWORD"`
4. Update the "Last updated" date
5. Save the file

Only add a puzzle after it is at least 1 day old.

## Files

```
.
├── index.html                      # The complete website
├── client-cutoff.js                # Local-timezone filtering for used words and recent answers
├── README.md
├── package.json
├── lib/wordle.js                   # Shared updater, cutoff, and freshness logic
├── update-words.js                 # Daily updater CLI
├── check-freshness.js              # Freshness check CLI
├── tests/                          # Automated test suite
├── wordle-valid-words.js           # Bundled accepted-guesses list
└── .github/workflows/
    ├── update-words.yml            # Daily delayed updater
    ├── check-word-freshness.yml    # Daily freshness alert
    └── test.yml                    # CI tests
```

## Features

- **Word Validation**: Checks guesses against the official NYT Wordle accepted-words list, bundled locally
- **Used Word Check**: Shows if a word has already been a Wordle answer
- **Clear Search**: A one-tap × button appears in the search box whenever a word is typed
- **Recent Words**: Shows the latest eligible answers with the puzzle day and Wordle number
- **Full Word List**: Browse previously used words
- **Filter**: Search/filter the word list
- **No Ads**: Clean, fast, privacy-friendly
- **Auto-Updates**: Daily updates via GitHub Actions once a puzzle is yesterday in UTC+14
- **Local Cutoff**: Each visitor only sees answers from before their own local today
- **Freshness Alerts**: Daily check that fails if the latest eligible word was not added

## Credits

Word data sourced from the official NYT Wordle API.
Guess validation uses a locally bundled NYT Wordle accepted-guesses list (14,855 words).
Built with love for Wordle-playing dads everywhere.
