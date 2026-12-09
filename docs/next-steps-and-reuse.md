# Next steps and reuse

## What I would build next

1. **A scheduled Monday run.** It pulls open candidates from the Discovered API instead of an export, builds the same report, and queues one email per hiring manager. The office manager reads the drafts and approves them, then they go out. This removes the export step, and with it the risk of exporting only last week's applicants. The command-line version already writes the emails as files, so most of the work is the API pull, the approval screen and sending.
2. **A reply-tracking loop.** The next Monday, the report shows which candidates from last week's emails have moved on and which are still stuck after a reminder. That turns a weekly list into a follow-up record, and shows the office manager which hiring managers need a nudge.

Before either, I would want the customer's answers to the nine questions in the [definition of done](definition-of-done.md#questions-i-would-ask-the-customer). Some of them could change the rules.

## What could be reused across the 200 customers

- **The CSV reader, column matcher and date reader.** They work on any export, not only this one: they read files saved from Excel on Windows, find columns by name and common alternatives, read mixed date formats, and work out day/month order from the whole file. Every customer's export will have some of the same problems.
- **Rules as per-customer settings.** The limits and wording already live in one file ([`src/core/rules.ts`](../src/core/rules.ts)). The next step is a setting per customer: one may want a call within 3 days of an assessment, another within 5. This customer's answers become the defaults.
- **"Every row accounted for" as a pattern.** Any tool that turns a file into actions should say how many rows it read and where each one went, with numbers that add up. That line is what lets an office manager trust the output without checking the spreadsheet herself.
- **The stuck report as a built-in Discovered feature.** Discovered already holds the statuses and the dates. A "stuck" view per hiring manager, with the reason and the next action, would serve every customer with no export at all. Before building it, I would ask a few other customers how they spend their Monday follow-ups today.
