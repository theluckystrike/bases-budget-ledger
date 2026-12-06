import { Modal, Notice, type App } from 'obsidian';
import { FREE_MAX_ENTRIES, type BudgetLedgerReport } from './engine';
import type BasesBudgetLedgerPlugin from './main';
import {
	isPro,
	LARGE_LEDGER_PRO_LEAD,
	MONTHLY_ROLLUP_PRO_LEAD,
	proNotice,
} from './pro';

export interface BudgetLedgerCallbacks {
	onOpenNote?: (path: string) => void;
}

export function renderBudgetLedgerReport(
	parent: HTMLElement,
	report: BudgetLedgerReport,
	callbacks?: BudgetLedgerCallbacks,
	showMonthlyRollup = false,
): void {
	const cur = report.currencySymbol;
	const kpiGrid = parent.createDiv({
		cls: 'bbl-kpi-grid',
		attr: { role: 'region', 'aria-label': 'Budget ledger summary' },
	});
	const kpis: Array<[string, string]> = [
		['Income', `${cur}${report.totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
		['Expenses', `${cur}${report.totalExpense.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
		['Net balance', `${cur}${report.netBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
		['Savings rate', `${report.savingsRatePct.toFixed(1)}%`],
		['Tax deductible', `${cur}${report.taxDeductibleTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
		['Recurring / mo', `${cur}${report.recurringMonthlyBurn.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
	];
	for (const [label, value] of kpis) {
		const card = kpiGrid.createDiv({ cls: 'bbl-kpi-card' });
		card.createDiv({ text: label, cls: 'bbl-kpi-label' });
		card.createDiv({ text: value, cls: 'bbl-kpi-value' });
	}

	if (report.truncatedByFreeCap) {
		parent.createDiv({
			text: `Showing ${report.scannedEntries} of ${report.totalMatchingEntries} matching entries (Free cap ${FREE_MAX_ENTRIES}).`,
			cls: 'bbl-banner',
			attr: { role: 'status' },
		});
	}

	if (report.unknownCurrencies.length > 0) {
		parent.createDiv({
			text: `Unconfigured currencies defaulted to 1.0 rate: ${report.unknownCurrencies.join(', ')}`,
			cls: 'bbl-banner',
			attr: { role: 'status' },
		});
	}

	parent.createEl('h4', { text: 'Category caps and variance bars', cls: 'bbl-section-title' });
	const catList = parent.createDiv({ cls: 'bbl-category-list' });
	if (report.categories.length === 0) {
		catList.createDiv({ text: 'No expense categories found in current scope.', cls: 'bbl-empty' });
	} else {
		for (const cat of report.categories) {
			const row = catList.createDiv({ cls: 'bbl-category-row' });
			const head = row.createDiv({ cls: 'bbl-category-head' });
			head.createSpan({ text: cat.category, cls: 'bbl-category-name' });
			const rightText =
				cat.cap !== null
					? `${cur}${cat.spent.toFixed(2)} / ${cur}${cat.cap.toFixed(2)} (${cat.utilizationPct.toFixed(0)}%)`
					: `${cur}${cat.spent.toFixed(2)} (uncapped)`;
			head.createSpan({ text: rightText, cls: `bbl-badge bbl-status-${cat.status}` });

			const track = row.createDiv({
				cls: 'bbl-bar-track',
				attr: {
					role: 'progressbar',
					'aria-label': `${cat.category} budget usage`,
					'aria-valuemin': '0',
					'aria-valuemax': '100',
					'aria-valuenow': String(Math.round(cat.barWidthPct)),
				},
			});
			const fill = track.createDiv({ cls: `bbl-bar-fill bbl-bar-${cat.status}` });
			fill.style.width = `${cat.barWidthPct}%`;
		}
	}

	if (report.currencies.length > 0) {
		parent.createEl('h4', { text: `Multi-currency conversion (${report.baseCurrency})`, cls: 'bbl-section-title' });
		const currStrip = parent.createDiv({ cls: 'bbl-currency-strip' });
		for (const c of report.currencies) {
			const pill = currStrip.createDiv({ cls: 'bbl-currency-pill' });
			pill.createSpan({ text: `${c.currency} @ ${c.rateToBase}`, cls: 'bbl-currency-code' });
			pill.createSpan({
				text: `${c.originalTotal.toFixed(2)} -> ${cur}${c.baseTotal.toFixed(2)} (${c.entryCount})`,
				cls: 'bbl-currency-val',
			});
		}
	}

	if (report.recurringBills.length > 0) {
		parent.createEl('h4', { text: 'Recurring bill schedule', cls: 'bbl-section-title' });
		const billList = parent.createDiv({ cls: 'bbl-bill-list' });
		for (const bill of report.recurringBills.slice(0, 12)) {
			const row = billList.createDiv({ cls: 'bbl-bill-row' });
			const titleEl = row.createSpan({ text: `${bill.vendor} (${bill.cadence})`, cls: 'bbl-bill-title' });
			if (callbacks?.onOpenNote) {
				titleEl.setAttr('role', 'button');
				titleEl.setAttr('tabindex', '0');
				titleEl.setAttr('aria-label', `Open bill note ${bill.vendor}`);
				titleEl.addEventListener('click', () => callbacks.onOpenNote?.(bill.path));
				titleEl.addEventListener('keydown', (evt) => {
					if (evt.key === 'Enter' || evt.key === ' ') {
						evt.preventDefault();
						callbacks.onOpenNote?.(bill.path);
					}
				});
			}
			row.createSpan({ text: `${cur}${bill.baseAmount.toFixed(2)}`, cls: 'bbl-badge' });
			row.createSpan({
				text: `Due ${bill.nextDueIso}`,
				cls: `bbl-badge bbl-urgency-${bill.urgency}`,
			});
		}
	}

	if (showMonthlyRollup && report.monthlyRollups.length > 0) {
		parent.createEl('h4', { text: 'Monthly income and expense rollup (Pro)', cls: 'bbl-section-title' });
		const rollupList = parent.createDiv({ cls: 'bbl-rollup-list' });
		for (const m of report.monthlyRollups) {
			const row = rollupList.createDiv({ cls: 'bbl-rollup-row' });
			row.createSpan({ text: m.month, cls: 'bbl-rollup-month' });
			row.createSpan({
				text: `In ${cur}${m.income.toFixed(2)} | Out ${cur}${m.expense.toFixed(2)} | Net ${cur}${m.net.toFixed(2)} | Tax ${cur}${m.taxDeductible.toFixed(2)}`,
				cls: 'bbl-rollup-metrics',
			});
		}
	}
}

export class BasesBudgetLedgerModal extends Modal {
	private plugin: BasesBudgetLedgerPlugin;
	private showMonthlyRollup = false;

	constructor(app: App, plugin: BasesBudgetLedgerPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		void this.render();
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('bbl-modal');

		if (this.plugin.settings.maxEntries > FREE_MAX_ENTRIES && !isPro()) {
			proNotice(LARGE_LEDGER_PRO_LEAD);
		}
		if (this.showMonthlyRollup && !isPro()) {
			proNotice(MONTHLY_ROLLUP_PRO_LEAD);
		}

		const header = contentEl.createDiv({ cls: 'bbl-header' });
		header.createEl('h3', { text: 'Bases Budget Ledger' });

		const actions = header.createDiv({
			cls: 'bbl-actions',
			attr: { role: 'toolbar', 'aria-label': 'Budget ledger actions' },
		});
		const rollupBtn = actions.createEl('button', {
			text: this.showMonthlyRollup ? 'Hide monthly rollup' : 'Monthly rollup (Pro)',
			attr: {
				type: 'button',
				'aria-pressed': String(this.showMonthlyRollup),
				'aria-label': 'Toggle monthly income and expense rollup',
			},
		});
		rollupBtn.addEventListener('click', () => {
			if (!this.showMonthlyRollup && !isPro()) {
				proNotice(MONTHLY_ROLLUP_PRO_LEAD);
				return;
			}
			this.showMonthlyRollup = !this.showMonthlyRollup;
			void this.render();
		});

		const copyBtn = actions.createEl('button', {
			text: 'Copy Markdown summary',
			attr: { type: 'button', 'aria-label': 'Copy budget ledger Markdown summary' },
		});
		copyBtn.addEventListener('click', () => {
			void this.plugin.copyCurrentLedgerMarkdown();
		});

		const exportBtn = actions.createEl('button', {
			text: 'Export tax CSV (Pro)',
			attr: { type: 'button', 'aria-label': 'Export tax-ready CSV and monthly rollup to vault' },
		});
		exportBtn.addEventListener('click', () => {
			void this.plugin.runAndExportLedger();
		});

		const statusEl = contentEl.createDiv({
			cls: 'bbl-status',
			attr: { role: 'status', 'aria-live': 'polite' },
		});
		const report = await this.plugin.evaluateCurrentVault();
		statusEl.setText(
			`Loaded ${report.scannedEntries} ${report.scannedEntries === 1 ? 'entry' : 'entries'} across ${report.categories.length} ${report.categories.length === 1 ? 'category' : 'categories'}.`,
		);
		renderBudgetLedgerReport(
			contentEl,
			report,
			{
				onOpenNote: (path) => {
					const file = this.app.vault.getAbstractFileByPath(path);
					if (file) {
						void this.app.workspace.openLinkText(path, '', false);
						this.close();
					} else {
						new Notice(`Could not find note at ${path}`);
					}
				},
			},
			this.showMonthlyRollup && isPro(),
		);
	}
}
