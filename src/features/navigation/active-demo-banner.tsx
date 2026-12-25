import { useClientManager } from '@/stores/client-manager';
import { presentDeleteConfirmation, singleActionConfig } from '@/ui/components/delete-confirmation';
import { DemoBanner } from '@/ui/components/demo-banner';
import type { DemoBannerProps } from '@/ui/components/demo-banner.types';

function confirmEndDemo() {
	presentDeleteConfirmation(
		singleActionConfig({
			title: 'End Demo',
			message: 'The demo closes and your changes in it are lost.',
			icon: 'sparkles',
			confirmTitle: 'End Demo',
			onConfirm: () => void useClientManager.getState().endDemo('userInitiated')
		})
	);
}

export function ActiveDemoBanner({ placement }: Pick<DemoBannerProps, 'placement'>) {
	const endsAt = useClientManager((s) => s.demoEndsAt);
	if (endsAt === undefined) return null;
	return <DemoBanner endsAt={endsAt} placement={placement} onEnd={confirmEndDemo} />;
}
