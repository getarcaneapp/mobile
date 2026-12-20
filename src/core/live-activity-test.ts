import { Keys, storage } from '@/core/storage';
import { ArcaneWidgetBridge } from '../../modules/arcane-widget-bridge';

let activeTest: { timer?: ReturnType<typeof setTimeout> } | undefined;

export function cancelLiveActivityTest() {
	clearTimeout(activeTest?.timer);
	activeTest = undefined;
}

export async function startLiveActivityTest() {
	if (storage.bool(Keys.showLiveActivities) === false)
		throw new Error('Turn on Live Activities in Arcane.');
	if (activeTest) throw new Error('A Live Activity test is already running.');
	if (!ArcaneWidgetBridge.isLinked)
		throw new Error('Live Activities are unavailable in this build.');
	if (!ArcaneWidgetBridge.areActivitiesEnabled())
		throw new Error('Turn on Live Activities in iOS Settings → Apps → Arcane.');

	const test: { timer?: ReturnType<typeof setTimeout> } = {};
	activeTest = test;
	try {
		const id = await ArcaneWidgetBridge.startActivity(
			{ title: 'Live Activity Test', symbolName: 'waveform.path.ecg', environmentName: 'Arcane' },
			{ phase: 'Sample progress', state: 'running', progress: 0.65 }
		);
		if (!id) throw new Error('iOS couldn’t start the Live Activity.');
		if (activeTest !== test) {
			await ArcaneWidgetBridge.endActivity(id, undefined, 0);
			return false;
		}
		test.timer = setTimeout(() => {
			activeTest = undefined;
			void ArcaneWidgetBridge.endActivity(id, undefined, 0).catch(() => {});
		}, 30_000);
		return true;
	} catch (error) {
		if (activeTest === test) activeTest = undefined;
		throw error;
	}
}
