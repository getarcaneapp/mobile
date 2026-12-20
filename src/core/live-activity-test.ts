import { ArcaneWidgetBridge } from '../../modules/arcane-widget-bridge';

let testing = false;

export async function startLiveActivityTest() {
	if (testing) throw new Error('A Live Activity test is already running.');
	if (!ArcaneWidgetBridge.isLinked)
		throw new Error('Live Activities are unavailable in this build.');
	if (!ArcaneWidgetBridge.areActivitiesEnabled())
		throw new Error('Turn on Live Activities in iOS Settings → Apps → Arcane.');

	testing = true;
	try {
		const id = await ArcaneWidgetBridge.startActivity(
			{ title: 'Live Activity Test', symbolName: 'waveform.path.ecg', environmentName: 'Arcane' },
			{ phase: 'Testing for 30 seconds', state: 'running' }
		);
		if (!id) throw new Error('iOS couldn’t start the Live Activity.');
		setTimeout(() => {
			testing = false;
			void ArcaneWidgetBridge.endActivity(id, undefined, 0).catch(() => {});
		}, 30_000);
	} catch (error) {
		testing = false;
		throw error;
	}
}
