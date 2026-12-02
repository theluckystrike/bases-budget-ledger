# Bases Budget Ledger

Bases Budget Ledger turns your Obsidian Bases `.base` files and expense notes into a personal and indie-business budget ledger inside your vault. You can set category spending caps, track variance bars, convert multi-currency invoices, and watch upcoming recurring bills without sending financial records to any cloud service.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-budget-ledger/HEAD/docs/bases-budget-ledger.gif" alt="Bases Budget Ledger workbench showing category variance bars, multi-currency conversion, and recurring bill schedule" width="720">

## Features

### Category spending caps and proportional variance bars

<img src="https://raw.githubusercontent.com/theluckystrike/bases-budget-ledger/HEAD/docs/budget-workbench.png" alt="Bases Budget Ledger workbench showing income, expenses, net balance, and category variance bars" width="720">

Tracking SaaS subscriptions and monthly spending in flat Markdown tables makes it easy to miss a category creeping past its limit. You shouldn't have to copy numbers into a spreadsheet just to check whether your cloud bill blew past $350.

Bases Budget Ledger reads your `.base` YAML filters (`file.inFolder`, `file.hasTag`, and property names) directly inside Obsidian. It groups every expense note by category, compares totals against your configured caps, and draws color-coded variance bars for safe, warning, and over-budget categories.

The Free MIT core covers `.base` filter parsing, folder and tag scopes, category caps, variance bars, multi-currency conversion, recurring bill schedules, `bases-budget` code block embeds, up to 150 entries per scan, and one-click Markdown summary copy.

### Multi-currency conversion table and recurring bill alerts

<img src="https://raw.githubusercontent.com/theluckystrike/bases-budget-ledger/HEAD/docs/budget-recurring.png" alt="Bases Budget Ledger multi-currency conversion badges and recurring bill schedule with due-soon alerts" width="720">

Indie businesses rarely pay every vendor in one currency. Hosting sits in EUR, domains bill in USD, and contractors invoice in GBP or PLN.

Set your base currency and conversion rates once in Settings. Bases Budget Ledger converts every entry into your base currency, shows a per-currency breakdown strip, and flags any unknown currency code safely. It also projects next due dates for weekly, monthly, quarterly, and annual recurring bills, surfacing overdue and due-soon renewals alongside your monthly recurring burn.

### Multi-month rollups and tax-ready CSV export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-budget-ledger/HEAD/docs/budget-rollup.png" alt="Bases Budget Ledger Pro multi-month cashflow rollup and tax-ready RFC-4180 CSV export" width="720">

Closing the books at quarter-end gets tedious when you need both a monthly cashflow view and a clean spreadsheet for your accountant.

NoteMods Pro adds multi-month income, expense, net savings rate, and tax-deductible rollups right in the workbench. Pro also lifts the local scan cap from 150 entries to 5,000 entries and writes tax-ready RFC-4180 CSV files plus monthly Markdown reports directly into your vault export folder.

## Install

Open Settings in Obsidian, go to Community plugins, select Browse, search for Bases Budget Ledger, and enable it.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release. Place those files inside `<vault>/.obsidian/plugins/bases-budget-ledger/` and enable the plugin in Settings.

## Usage

Open the command palette and run `Open budget ledger workbench`, or click the wallet icon in the left ribbon. When a `.base` file is active, the workbench applies its folder filter, tag filter, and property mappings automatically.

Add frontmatter properties to your expense and income notes.

```yaml
---
date: 2026-12-02
amount: 140
currency: EUR
category: Cloud
type: expense
vendor: Hetzner
recurring: monthly
tax_deductible: true
tags:
  - ledger
---
```

Embed a live ledger inside any Markdown note with a `bases-budget` fenced code block.

```bases-budget
folder: Finance
tag: ledger
month: 2026-12
base_currency: USD
```

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Base currency code | `USD` | Three-letter code used for normalized ledger totals |
| Currency symbol | `$` | Prefix shown before monetary amounts |
| Currency conversion rates | `USD=1, EUR=1.08, GBP=1.27, CAD=0.73, PLN=0.25` | Conversion rates into your base currency |
| Category spending caps | `Cloud=350, Software=400, Food=600, Travel=500, Marketing=300` | Monthly category caps in base currency |
| Warning threshold (%) | `80` | Utilization percentage that triggers warning bars |
| Recurring bill alert window (days) | `7` | Days ahead to flag upcoming recurring bills |
| Scope folder | Empty | Optional vault folder prefix limiting scanned notes |
| Scope tag | Empty | Optional tag without `#` to filter ledger notes |
| Export folder | `Budget-Exports` | Vault folder for Pro tax CSV and monthly rollup exports |

## FAQ

### Does Bases Budget Ledger edit my `.base` files

No. The plugin reads `.base` files as plain text to extract filters and property mappings. Your `.base` files stay untouched.

### How does multi-currency conversion work offline

All exchange rates come from your local conversion table in Settings. Nothing calls an external currency API, so totals remain deterministic and offline.

### How are recurring bill due dates projected

Any expense note with `recurring` set to `weekly`, `monthly`, `quarterly`, or `annual` projects its next due date from its `date` property, clamping month-end dates safely.

### What columns appear in the Pro tax CSV export

The RFC-4180 CSV includes `date`, `title`, `vendor`, `category`, `type`, `original_amount`, `currency`, `exchange_rate`, `base_amount`, `base_currency`, `tax_deductible`, `recurring`, and `path`.

## NoteMods Pro

One sponsorship activates Pro in this plugin and across every NoteMods plugin. After 150 licenses sold, the $15 founding tier is closed. The current Tier 2 price is $29 once on [GitHub Sponsors one-time tier](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565), before the next tier moves to $49 and the final tier reaches $79. You can also choose the [$9 a month tier](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564).

| Plan | Price | Included |
| --- | --- | --- |
| Free | $0 | Bases `.base` filters, category caps, variance bars, multi-currency table, recurring bills, `bases-budget` embeds, and 150 entries |
| NoteMods Pro | $29 once (Tier 2, next $49, final $79) or $9 a month | 5,000-entry scans, multi-month rollups, vault tax-ready CSV and Markdown export, and all NoteMods plugins |

Explore the [NoteMods starter vault](https://notemods.com/starter-vault/) or follow the [quick install guide](https://notemods.com/install-now/) to try more local-first tools.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-budget-ledger&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases Budget Ledger makes no network requests. Sign in uses the GitHub device flow. Bases Budget Ledger sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases Budget Ledger sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request features in the GitHub issues tab at https://github.com/theluckystrike/bases-budget-ledger/issues. Documentation and guides live at https://notemods.com/docs/bases-budget-ledger/.
