import type { i18n } from 'i18next';
import { canSearchSetting } from './settings-access';

export type SettingsTab = {
	id: string;
	titleKey: string;
	title?: string;
	searchPrefixes: string[];
};
export type SettingsAccessContext = { user: any; config: any };
export type SettingsSearchEntry = {
	// Display name of the setting; absent for the tab-level entry.
	label?: string;
	texts: string[];
};
export type SettingsSearchIndex = {
	id: string;
	title: string;
	entries: SettingsSearchEntry[];
}[];
export type SettingsSearchResult = { key: string; tabId: string; label: string; tabTitle: string };

export const normalizeSettingsSearch = (text: string): string =>
	text
		.toLowerCase()
		.normalize('NFD')
		.replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
		.normalize('NFC')
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
		.trim()
		.replace(/\s+/g, ' ');

export function buildSettingsSearchIndex(
	tabs: SettingsTab[],
	english: Record<string, string>,
	translator: Pick<i18n, 't'>,
	context: SettingsAccessContext
): SettingsSearchIndex {
	const variants = (key: string) => {
		const fallback = english[key] || (key.startsWith('settings.') ? '' : key);
		return [
			...new Set(
				[
					translator.t(key, { lng: 'en-US', defaultValue: fallback }),
					translator.t(key, { defaultValue: fallback })
				].filter(
					(text): text is string =>
						typeof text === 'string' &&
						!!text.trim() &&
						(!key.startsWith('settings.') || text !== key)
				)
			)
		]
			.map(normalizeSettingsSearch)
			.filter(Boolean);
	};
	const display = (key: string) => {
		const text = translator.t(key, { defaultValue: english[key] || key });
		return typeof text === 'string' ? text : (english[key] ?? key);
	};
	const keys = Object.keys(english).filter((key) => /\.(label|title)$/.test(key));
	return tabs.map((tab) => {
		const location = [
			...variants(tab.titleKey),
			...variants(tab.id.startsWith('admin:') ? 'Admin' : 'Personal')
		];
		const entries = keys
			.filter(
				(key) =>
					tab.searchPrefixes.some((prefix) => key.startsWith(prefix)) &&
					canSearchSetting(key, tab.id, context)
			)
			.map((key) => ({
				label: display(key),
				texts: [
					...variants(key),
					...variants(key.replace(/\.(label|title)$/, '.description')),
					...location
				]
			}));
		// The tab itself is always a destination, including panels with only dynamic records.
		return {
			id: tab.id,
			title: tab.title || display(tab.titleKey),
			entries: [{ texts: location }, ...entries]
		};
	});
}

const matchesEntry = (entry: SettingsSearchEntry, words: string[]) =>
	words.every((word) => entry.texts.some((text) => text.includes(word)));

export function searchSettingsTabs(index: SettingsSearchIndex, query: string): string[] {
	const words = normalizeSettingsSearch(query).split(' ').filter(Boolean);
	return index
		.filter((tab) => !words.length || tab.entries.some((entry) => matchesEntry(entry, words)))
		.map((tab) => tab.id);
}

// Individual settings that match the query. Empty for an empty query.
export function searchSettingsEntries(
	index: SettingsSearchIndex,
	query: string,
	limit = 8
): SettingsSearchResult[] {
	const words = normalizeSettingsSearch(query).split(' ').filter(Boolean);
	if (!words.length) return [];
	const results: SettingsSearchResult[] = [];
	const seen = new Set<string>();
	for (const tab of index) {
		for (const entry of tab.entries) {
			if (!entry.label || !matchesEntry(entry, words)) continue;
			const key = `${tab.id}:${entry.label}`;
			if (seen.has(key)) continue;
			seen.add(key);
			results.push({ key, tabId: tab.id, label: entry.label, tabTitle: tab.title });
		}
	}
	// Settings whose own name matches come first.
	const nameMatches = (r: SettingsSearchResult) =>
		words.every((w) => normalizeSettingsSearch(r.label).includes(w));
	return results.sort((a, b) => Number(nameMatches(b)) - Number(nameMatches(a))).slice(0, limit);
}
