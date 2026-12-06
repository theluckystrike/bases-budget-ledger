import { Modal, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildBudgetLedgerReport,
	formatLedgerEntryMarkdown,
	parseCategoryCapsCsv,
	parseCurrencyRatesCsv,
	type BudgetLedgerNote,
	type BudgetLedgerReport,
} from './engine';
import { BasesBudgetLedgerModal, renderBudgetLedgerReport } from './modal';
import {
	bindPro,
	bindWhatPro,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	TAX_CSV_EXPORT_PRO_LEAD,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesBudgetLedgerSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesBudgetLedgerSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesBudgetLedgerPlugin extends Plugin {
	settings: BasesBudgetLedgerSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesBudgetLedgerSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesBudgetLedgerSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('wallet', 'Open budget ledger workbench', () => {
			this.openLedgerModal();
		});

		this.addCommand({
			id: 'open-budget-ledger-workbench',
			name: 'Open budget ledger workbench',
			callback: () => {
				this.openLedgerModal();
			},
		});

		this.addCommand({
			id: 'create-ledger-expense-note',
			name: 'Create expense entry note',
			callback: () => {
				void this.createSampleExpenseNote();
			},
		});

		this.addCommand({
			id: 'copy-budget-ledger-markdown',
			name: 'Copy budget ledger Markdown summary',
			callback: () => {
				void this.copyCurrentLedgerMarkdown();
			},
		});

		this.addCommand({
			id: 'export-tax-csv-and-rollup',
			name: 'Export tax-ready CSV and monthly rollup to vault',
			callback: () => {
				void this.runAndExportLedger();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-budget', async (source, el) => {
			const report = await this.evaluateCurrentVault(source.trim() || undefined);
			renderBudgetLedgerReport(el, report);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
		const origOnClose = modal.onClose.bind(modal);
		modal.onClose = () => {
			this.openModals.delete(modal);
			origOnClose();
		};
	}

	openLedgerModal(): void {
		const modal = new BasesBudgetLedgerModal(this.app, this);
		modal.open();
	}

	private async getActiveBaseYaml(): Promise<string | undefined> {
		const active = this.app.workspace.getActiveFile();
		if (active && active.extension === 'base') {
			try {
				return await this.app.vault.cachedRead(active);
			} catch {
				return undefined;
			}
		}
		return undefined;
	}

	collectLedgerRecords(): BudgetLedgerNote[] {
		const files = this.app.vault.getMarkdownFiles();
		const records: BudgetLedgerNote[] = [];
		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			if (fm[this.settings.amountProperty] === undefined) {
				continue;
			}
			const rawTags = cache?.tags?.map((t) => t.tag.replace(/^#/, '')) ?? [];
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			records.push({
				path: file.path,
				title: file.basename,
				folder: file.parent?.path ?? '',
				tags: [...new Set([...rawTags, ...fmTags])],
				properties: fm,
			});
		}
		return records;
	}

	async evaluateCurrentVault(baseYaml?: string): Promise<BudgetLedgerReport> {
		const yaml = baseYaml ?? (await this.getActiveBaseYaml());
		const records = this.collectLedgerRecords();
		const currencyRates = parseCurrencyRatesCsv(
			this.settings.currencyRatesCsv,
			this.settings.baseCurrency,
		);
		const categoryCaps = parseCategoryCapsCsv(this.settings.categoryCapsCsv);
		return buildBudgetLedgerReport({
			records,
			baseYaml: yaml,
			baseCurrency: this.settings.baseCurrency,
			currencySymbol: this.settings.currencySymbol,
			currencyRates,
			categoryCaps,
			amountProperty: this.settings.amountProperty,
			categoryProperty: this.settings.categoryProperty,
			currencyProperty: this.settings.currencyProperty,
			dateProperty: this.settings.dateProperty,
			typeProperty: this.settings.typeProperty,
			recurringProperty: this.settings.recurringProperty,
			vendorProperty: this.settings.vendorProperty,
			taxProperty: this.settings.taxProperty,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			dueSoonDays: this.settings.dueSoonDays,
			warningThresholdPct: this.settings.warningThresholdPct,
			maxEntries: this.settings.maxEntries,
			isPro: isPro(),
		});
	}

	async createSampleExpenseNote(): Promise<void> {
		const dateIso = new Date().toISOString().slice(0, 10);
		const folder = this.settings.scopeFolder || 'Finance';
		await this.ensureFolder(folder);
		const filePath = normalizePath(`${folder}/${dateIso}-Expense-Entry.md`);
		const content = formatLedgerEntryMarkdown({
			title: `Expense ${dateIso}`,
			amount: 0,
			currency: this.settings.baseCurrency,
			category: 'General',
			type: 'expense',
			dateIso,
		});
		const existing = this.app.vault.getAbstractFileByPath(filePath);
		if (existing instanceof TFile) {
			await this.app.workspace.openLinkText(filePath, '', false);
			return;
		}
		await this.app.vault.create(filePath, content);
		await this.app.workspace.openLinkText(filePath, '', false);
		new Notice(`Created ledger entry ${filePath}`);
	}

	async copyCurrentLedgerMarkdown(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		try {
			if (!navigator.clipboard?.writeText) {
				throw new Error('Clipboard API unavailable');
			}
			await navigator.clipboard.writeText(report.markdownSummary);
			new Notice(`Copied budget ledger summary (${report.scannedEntries} entries).`);
		} catch {
			new Notice('Could not copy budget ledger summary to clipboard.');
		}
	}

	async runAndExportLedger(): Promise<void> {
		if (!isPro()) {
			proNotice(TAX_CSV_EXPORT_PRO_LEAD);
			return;
		}
		const report = await this.evaluateCurrentVault();
		const folder = normalizePath(this.settings.exportFolder || 'Budget-Exports');
		await this.ensureFolder(folder);
		const stamp = report.referenceDateIso;
		const csvPath = normalizePath(`${folder}/tax-ledger-${stamp}.csv`);
		const mdPath = normalizePath(`${folder}/monthly-rollup-${stamp}.md`);
		await this.writeOrUpdateVaultFile(csvPath, report.taxCsvContent);
		await this.writeOrUpdateVaultFile(mdPath, report.monthlyReportMarkdown);
		new Notice(`Exported ${csvPath} and ${mdPath}`);
	}

	private async ensureFolder(folderPath: string): Promise<void> {
		const normalized = normalizePath(folderPath);
		if (!normalized) return;
		if (!this.app.vault.getAbstractFileByPath(normalized)) {
			await this.app.vault.createFolder(normalized);
		}
	}

	private async writeOrUpdateVaultFile(path: string, content: string): Promise<void> {
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) {
			await this.app.vault.modify(existing, content);
		} else {
			await this.app.vault.create(path, content);
		}
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<BasesBudgetLedgerSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
