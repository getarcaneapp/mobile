import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Host } from '@/ui/host';
import {
	Button,
	Form,
	HStack,
	NavigationStack,
	Picker,
	ProgressView,
	Section,
	Spacer,
	Text,
	Toggle,
	Toolbar,
	ToolbarItem,
	VStack
} from '@expo/ui/swift-ui';
import {
	disabled,
	font,
	foregroundStyle,
	frame,
	navigationBarTitleDisplayMode,
	navigationTitle,
	pickerStyle,
	scaleEffect,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { systemColors } from '@/theme/colors';
import { Image } from '@/ui/components/swiftui-image';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { ToastHost } from '@/ui/toast';

import { transferModeOptions } from './project-transfer-model';
import {
	useProjectTransfer,
	type ProjectTransferModel,
	type TransferCheckRow
} from './use-project-transfer';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function CheckRow({ model, row }: { model: ProjectTransferModel; row: TransferCheckRow }) {
	const resource = row.resource;
	const creating = resource !== undefined && model.creatingResource === resource.name;
	return (
		<HStack spacing={10}>
			<Image
				systemName={row.isError ? 'xmark.octagon.fill' : 'exclamationmark.triangle.fill'}
				modifiers={[foregroundStyle(row.isError ? systemColors.red : systemColors.orange)]}
			/>
			<Text modifiers={[font({ textStyle: 'subheadline' })]}>{row.check.message}</Text>
			<Spacer />
			{resource !== undefined ? (
				creating ? (
					<ProgressView />
				) : (
					<Button
						label="Create"
						onPress={() => model.createResource(resource)}
						modifiers={[disabled(model.creatingResource !== undefined)]}
					/>
				)
			) : null}
		</HStack>
	);
}

function PreflightSections({ model }: { model: ProjectTransferModel }) {
	if (model.isUnsupported) {
		return (
			<Section>
				<Text modifiers={[foregroundStyle(secondary)]}>
					Copy and move are not available on this server.
				</Text>
			</Section>
		);
	}
	if (model.isLoading) {
		return (
			<Section>
				<HStack spacing={8}>
					<ProgressView />
					<Text modifiers={[foregroundStyle(secondary)]}>Checking…</Text>
				</HStack>
			</Section>
		);
	}
	if (model.errorMessage !== undefined) {
		return (
			<Section>
				<HStack spacing={10}>
					<Image
						systemName="exclamationmark.triangle.fill"
						modifiers={[foregroundStyle(systemColors.red)]}
					/>
					<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
				</HStack>
			</Section>
		);
	}
	if (model.summary === undefined) return null;
	return (
		<>
			<Section title="Summary">
				<Text>{model.summary}</Text>
				{model.volumes.length > 0 ? (
					<VStack alignment="leading" spacing={4}>
						<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}>
							Volumes
						</Text>
						{model.volumes.map((volume) => (
							<Text
								key={volume.key}
								modifiers={[
									font({ textStyle: 'caption', design: 'monospaced' }),
									frame({ maxWidth: Infinity, alignment: 'leading' })
								]}
							>
								{`${volume.sourceName} → ${volume.targetName}`}
							</Text>
						))}
					</VStack>
				) : null}
				{model.volumeDataSkipped ? (
					<Text modifiers={[foregroundStyle(secondary)]}>Volume data will not be copied.</Text>
				) : null}
				{model.mode === 'move' ? (
					<Text modifiers={[foregroundStyle(secondary)]}>
						The source project is stopped after the target starts, and its files and volumes are
						kept on the source.
					</Text>
				) : null}
			</Section>
			{model.checks.length > 0 ? (
				<Section title="Checks">
					{model.checks.map((row) => (
						<CheckRow key={row.id} model={model} row={row} />
					))}
				</Section>
			) : null}
		</>
	);
}

export function ProjectTransferScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useProjectTransfer();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle('Copy or Move'),
								navigationBarTitleDisplayMode('inline'),
								disabled(model.isSubmitting)
							]}
						>
							<Section>
								<Picker
									label="Mode"
									selection={model.mode}
									onSelectionChange={(value: string) =>
										model.setMode(value === 'move' ? 'move' : 'copy')
									}
									modifiers={[pickerStyle('segmented')]}
								>
									{transferModeOptions.map((option) => (
										<Text key={option.value} modifiers={[tag(option.value)]}>
											{option.title}
										</Text>
									))}
								</Picker>
							</Section>
							<Section title="Destination">
								<FormPicker
									title="Environment"
									selection={model.targetID}
									onSelectionChange={model.setTargetID}
									options={model.targets.map((target) => ({
										label: target.name,
										value: target.id
									}))}
								/>
								<FormTextField
									title="Project Name"
									placeholder={model.projectName}
									text={model.name}
									onChangeText={model.setName}
									autocapitalization="never"
									autocorrectionDisabled
								/>
							</Section>
							<Section
								header={<Text>Options</Text>}
								footer={<Text>The source project is stopped while volume data is copied.</Text>}
							>
								<Toggle
									label="Include Volume Data"
									isOn={model.includeVolumes}
									onIsOnChange={model.setIncludeVolumes}
								/>
								<Toggle label="Start on Target" isOn={model.start} onIsOnChange={model.setStart} />
							</Section>
							<PreflightSections model={model} />
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} modifiers={toolbarSymbol} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								{model.isSubmitting ? (
									<ProgressView modifiers={[scaleEffect(0.8)]} />
								) : (
									<Button
										label={model.submitTitle}
										onPress={model.submit}
										modifiers={[disabled(!model.canSubmit), ...toolbarSymbol]}
									/>
								)}
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
