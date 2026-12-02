import { describe, expect, it } from 'vitest';
import { App } from 'obsidian';
import BasesBudgetLedgerPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL } from '../src/pro';
import manifest from '../manifest.json';

describe('BasesBudgetLedgerPlugin lifecycle', () => {
	it('normalizes settings safely within bounds', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		const normalized = normalizeSettings({
			baseCurrency: ' eur ',
			currencySymbol: '€ ',
			dueSoonDays: 99,
			warningThresholdPct: 120,
			maxEntries: 99999,
			exportFolder: '  Finance/Tax  ',
		});
		expect(normalized.baseCurrency).toBe('EUR');
		expect(normalized.currencySymbol).toBe('€');
		expect(normalized.dueSoonDays).toBe(30);
		expect(normalized.warningThresholdPct).toBe(99);
		expect(normalized.maxEntries).toBe(5000);
		expect(normalized.exportFolder).toBe('Finance/Tax');
	});

	it('loads and unloads cleanly with Free Pro state', async () => {
		const app = new App();
		const plugin = new BasesBudgetLedgerPlugin(app, manifest);
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		expect(isPro()).toBe(false);
		expect(plugin.settings.baseCurrency).toBe('USD');
		plugin.onunload();
		expect(plugin.pro).toBeNull();
		expect(plugin.openModals.size).toBe(0);
	});

	it('evaluates an empty vault without throwing', async () => {
		const app = new App();
		const plugin = new BasesBudgetLedgerPlugin(app, manifest);
		await plugin.onload();
		const report = await plugin.evaluateCurrentVault();
		expect(report.scannedEntries).toBe(0);
		expect(report.totalExpense).toBe(0);
		plugin.onunload();
	});

	it('exposes the live GitHub Sponsors native tier URLs', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
	});
});
