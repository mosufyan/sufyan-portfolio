# ✉️ Emails

Every email the portfolio sends, with a screenshot of each. All names, messages and numbers in the pictures are made up.

| # | Email | Goes to | Sent when | Footer |
|---|---|---|---|---|
| 1 | [Verification code](#1-verification-code) | Visitor | They need a code to continue | Short |
| 2 | [Copy of their message](#2-copy-of-their-message) | Visitor | They send a message | Signature |
| 3 | [Your reply](#3-your-reply) | Visitor | The owner replies | Signature |
| 4 | [New message](#4-new-message) | Owner | Someone gets in touch | Owner |
| 5 | [Access notice](#5-access-notice) | Owner | Someone opens something protected, such as the CV | Owner |
| 6 | [Alert](#6-alert) | Owner | Something needs attention | Owner |
| 7 | [Site summary](#7-site-summary) | Owner | Activity and alerts are grouped into one email | Owner |

## Rules

- **Signature:** name, role, employer, city, and links to the website, LinkedIn and certifications.
- **Book a call:** shown only while booking is on in Site Controls. It opens the booking card on the site, never the scheduling page itself, because that link is behind the email code.
- **Verification code:** one footer link only, so the code stays the main thing.
- **Labels:** Warning is yellow and Urgent is red in every look, so neither is mistaken for a link.
- **Look:** visitor emails follow the visitor's light or dark mode and cyan or amber accent.
- **Language:** visitor emails follow the site language. Owner emails are always in English.

## Visitor emails

### 1. Verification code

![Verification code email](./assets/emails/1-verification-code.png)

The "For" line changes with the reason for the code:

![Verification code for each of the eight reasons](./assets/emails/10-code-purposes.png)

### 2. Copy of their message

![Copy of the visitor message, with the signature](./assets/emails/2-message-receipt.png)

### 3. Your reply

![Reply from the owner, with the signature](./assets/emails/3-your-reply.png)

## Owner emails

The layout and labels are real. The subjects, alert text and figures are samples.

### 4. New message

![New message notice](./assets/emails/4-owner-new-message.png)

### 5. Access notice

Normal visitor:

![Access notice](./assets/emails/5a-owner-access-normal.png)

Risky visitor, with the Warning label:

![Access notice with a warning](./assets/emails/5b-owner-access-risky.png)

### 6. Alert

![Urgent alert](./assets/emails/6a-owner-alert-urgent.png)

![Warning alert](./assets/emails/6b-owner-alert-warning.png)

### 7. Site summary

![Site summary](./assets/emails/7-owner-summary.png)

## Looks

![Reply in dark and light, cyan and amber](./assets/emails/8a-four-looks.png)

![Warning and urgent labels in the four looks](./assets/emails/8b-alert-labels.png)

## Languages

![Verification code in every site language](./assets/emails/9a-languages-code.png)

![Signature in every site language](./assets/emails/9b-languages-signature.png)

## On a phone

![Every email at phone width](./assets/emails/11-on-a-phone.png)

## Changing an email

| File | What it holds |
|---|---|
| [`server/emailTemplates.ts`](../server/emailTemplates.ts) | Layout, signature, footers and labels |
| [`server/emailCopy.ts`](../server/emailCopy.ts) | Visitor wording in every language |
| [`server/emailTheme.ts`](../server/emailTheme.ts) | Colours |
| [`server/siteEmails.ts`](../server/siteEmails.ts) | Turns what happened on the site into an email |

Then retake the screenshots. This uses the real email code and sends nothing:

```bash
npx tsx scripts/email-previews.mjs
```

The pictures are taken in a browser. Gmail, Outlook and Apple Mail may show small differences.
