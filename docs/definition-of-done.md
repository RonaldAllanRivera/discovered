# Definition of done

Written on 9 Dec 2026, before any code.

## The real problem

Every Monday the office manager spends about two hours turning one export into one email per hiring manager. Most of that time goes on three checks: who finished the assessment and was never called, who was invited to interview and never booked, and who has sat in one status for more than a week. The checks are mechanical. The judgment calls (is this row a mistake? who owns these candidates?) are rare but important, and today they get lost in the spreadsheet.

There is a second problem hiding in the request: she exports **last week's applicants**. Someone who applied three weeks ago and is still stuck would not be in that file at all. The tool works with whatever she exports, but the advice in the README is to export all open candidates.

## Done means

1. On Monday she opens the tool, drops in the export, and within a minute has one ready-to-send email per hiring manager.
2. Each email lists every stuck candidate with **why** they are stuck, **how many days**, and **the next action**.
3. **Every row is accounted for.** The tool shows a line like "48 rows read: 1 duplicate removed, 19 stuck, 6 with no date, 3 need a look, 19 on track", and the numbers always add up to the rows read. Nothing is silently dropped.
4. Messy data never crashes the tool. Each problem is handled the way the table below says, and the tool tells her about it.
5. The candidate file never leaves her computer. It is read in the browser; nothing is uploaded or stored.
6. A developer can run it from the README in under 10 minutes (one Docker command, or Node), and anyone can try it at a public link with the sample file.
7. Automated tests cover every rule and every messy case in the brief, and screenshots show it running on normal and messy files.

## What "stuck" means

Days are calendar days, counted from the **Status Date** up to the **"as of" date**.

| Status | Stuck when | Why (shown in the email) | Next action |
|---|---|---|---|
| Assessment Completed | 3 days or more | Finished the assessment, nobody has called | Call to invite them to an interview, or reject |
| Interview Requested | 3 days or more | Invited to interview, hasn't booked | Call or text to help them book, or resend the booking link |
| New candidate | more than 7 days | Waiting for a first look | Review: send the assessment or reject |
| Send Assessment | more than 7 days | Assessment not finished | Check it was sent, remind the candidate, or close |
| Interview Scheduled | more than 7 days | No interview result recorded | Record the result: offer or reject |
| Offer Sent | more than 7 days | No answer to the offer | Call about the offer and agree a deadline |
| Rejected, Hired | never | Final status | None |

Why 3 days for the first two: the customer named those two problems specifically, so they are more urgent than "more than a week". With 7 days they would add nothing.

Why calendar days: the customer says "more than a week", and calendar days are easy to explain and check by hand. All the limits live in one settings file, so changing them is a one-line edit.

**The "as of" date** is shown at the top and can be changed. It starts as today, because she runs the tool on the day she exports. If the newest date in the file is more than 3 days before it, the tool warns that the file looks old and offers to count up to that date instead. (The sample file ends on Monday 30 Nov 2026, so this matters when the sample is opened later.)

## How messy data is handled

| Problem in the file | What the tool does | What it tells her |
|---|---|---|
| No hiring manager | Puts the candidate on an **Unassigned** list for the office manager | "N candidates have no hiring manager" |
| No status date | Can't count days, so the candidate is listed separately in the manager's email, never dropped | "No status date: check in Discovered" |
| Unreadable date, or a date after the "as of" date | Treated like a missing date | Shows the original value |
| Dates in several formats | Reads 2026-11-30, 30 Nov 2026, Nov 30 2026 and 11/30/2026, and the forms Excel saves (30-Nov-26, 11/30/2026 14:05; the time is ignored). For slash dates it works out day/month order from the whole file (11/25 can only be month/day) | Says which order it used and why |
| The same row twice | Counts it once | "1 duplicate row removed" |
| Same person, same job, different statuses | Keeps the row with the newest date and flags the pair | "2 rows for this job: Offer Sent (24 Nov), New candidate (30 Nov). Check which is right" |
| Same person, two jobs | Two separate applications, each judged on its own | "Also applied for: Plumber" |
| Has an assessment score but the status is before the assessment | Keeps the status, adds a note | "Has a score: status may be out of date" |
| Status the tool doesn't know | Listed under **Needs a look** | Shows the status as written |
| Columns in another order, or renamed slightly | Finds columns by name, ignoring case, spaces and underscores, plus common alternatives ("Stage" for Status, "Manager" for Hiring Manager) | Lists which column it used for what |
| Extra column | Ignored | "Ignored columns: …" |
| Missing Name or Status column | Stops with a clear message | Names the missing column and the columns it found |
| Empty file, or headers only | Clear message, no crash | "This file has no candidates" |
| Very large file (10,000+ rows) | Handled in seconds | Same summary line |

People are matched by email (ignoring case and spaces), or by name when the email is blank.

Anything flagged above that isn't already on a hiring manager's list goes to **Needs a look**, so a person always sees it.

## Output, and why

A web page with one tab per hiring manager, plus the Unassigned list. Each tab holds a ready email with three buttons: **Copy**, **Open in email**, and **Download .eml** (an email file that opens in Outlook or Apple Mail).

Why: she already finishes this job by email, so a draft she can read before sending fits how she works and lets her catch anything odd. The export has no hiring manager email addresses, so she types each one once and the browser remembers it. A web page needs no install for her. A command-line version writes the same emails as files, for the day this runs automatically.

## Not in version 1

- Sending emails automatically, or scheduling a Monday run. Drafts first, so she can trust it.
- Pulling the data straight from Discovered instead of an export.
- Excel (.xlsx) files: CSV only, as the brief says.
- Logins, accounts or a database.
- An AI model inside the tool. Deciding who is stuck is a rules problem: free, predictable and easy to check by hand.

## Questions I would ask the customer

1. Could she export **all open candidates** instead of last week's applicants, so long-stuck people aren't missed?
2. Is "Status Date" the day the candidate moved into their current status? (Assumed yes.)
3. Who should get candidates with no hiring manager? Every Electrician row has none. (Assumed: the office manager.)
4. When a person has two rows for the same job with different statuses, is that a re-application or an export glitch? (Assumed glitch: keep the newest, flag it.)
5. How soon after a finished assessment should someone call, and how long should a candidate get to book an interview? (Assumed 3 days for both.)
6. Does "Send Assessment" mean "assessment was sent" or "assessment needs sending"? (The next action covers both.)
7. Is "Interview Scheduled"'s date the day it was booked or the day of the interview? (Assumed the day it was booked.)
8. Are slash dates always US month/day? (Assumed yes when a file doesn't show otherwise.)
9. Should weekends count towards "days stuck"? (Assumed yes, calendar days.)
