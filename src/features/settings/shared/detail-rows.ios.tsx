import { LabeledContent, Text, VStack } from '@expo/ui/swift-ui';
import {
	font,
	foregroundStyle,
	frame,
	multilineTextAlignment,
	padding,
	textSelection
} from '@expo/ui/swift-ui/modifiers';

import type { DetailRow } from './detail-rows.types';

const leading = frame({ maxWidth: Infinity, alignment: 'leading' });

export function DetailRows({ rows }: { rows: readonly DetailRow[] }) {
	return (
		<>
			{rows.map((row) =>
				row.stacked ? (
					<VStack
						key={row.label}
						alignment="leading"
						spacing={3}
						modifiers={[leading, padding({ vertical: 2 })]}
					>
						<Text
							modifiers={[
								font({ textStyle: 'caption' }),
								foregroundStyle({ type: 'hierarchical', style: 'secondary' })
							]}
						>
							{row.label}
						</Text>
						<Text
							modifiers={[
								font({
									textStyle: 'body',
									design: row.stacked === 'code' ? 'monospaced' : 'default'
								}),
								textSelection(true),
								leading
							]}
						>
							{row.value}
						</Text>
					</VStack>
				) : (
					<LabeledContent key={row.label} label={row.label}>
						<Text modifiers={[multilineTextAlignment('trailing'), textSelection(true)]}>
							{row.value}
						</Text>
					</LabeledContent>
				)
			)}
		</>
	);
}
