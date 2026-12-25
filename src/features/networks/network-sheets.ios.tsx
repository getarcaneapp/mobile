import { Host } from '@/ui/host';
import {
	Button,
	Form,
	HStack,
	Label,
	List,
	NavigationStack,
	Section,
	Spacer,
	Text,
	Toggle,
	Toolbar,
	ToolbarItem,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	navigationBarTitleDisplayMode,
	navigationTitle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';

import { useAccentColor } from '@/theme/accent';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { StatusIcon } from '@/ui/components/resource-status-badge';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';

import { containerDisplayName, containerIsRunning } from '@/features/containers/container-model';

import { networkDrivers, useConnectNetworkContainer, useCreateNetwork } from './use-network-sheets';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

export function CreateNetworkScreen() {
	const { envID = '0' } = useLocalSearchParams<{ envID?: string }>();
	const model = useCreateNetwork(envID);
	const toolbarSymbol = useAppAccentToolbarSymbol();
	return (
		<Host style={{ flex: 1 }}>
			<NavigationStack>
				<Toolbar>
					<Form
						modifiers={[
							...sheetGlassModifiers(),
							navigationTitle('Create Network'),
							navigationBarTitleDisplayMode('inline')
						]}
					>
						{model.errorMessage ? (
							<Section>
								<Label
									title={model.errorMessage}
									systemImage="exclamationmark.triangle"
									modifiers={[foregroundStyle(systemColors.red)]}
								/>
							</Section>
						) : null}
						<Section title="Network Details">
							<FormTextField
								title="Name"
								placeholder="frontend"
								text={model.name}
								onChangeText={model.setName}
								autocapitalization="never"
								autocorrectionDisabled
							/>
							<FormPicker
								title="Driver"
								selection={model.driver}
								onSelectionChange={model.setDriver}
								options={networkDrivers}
							/>
							<Toggle label="Internal" isOn={model.isInternal} onIsOnChange={model.setIsInternal} />
						</Section>
						<Section title="IPAM (Optional)">
							<FormTextField
								title="Subnet"
								placeholder="10.0.0.0/24"
								text={model.subnet}
								onChangeText={model.setSubnet}
								autocapitalization="never"
								autocorrectionDisabled
							/>
							<FormTextField
								title="Gateway"
								placeholder="10.0.0.1"
								text={model.gateway}
								onChangeText={model.setGateway}
								autocapitalization="never"
								autocorrectionDisabled
							/>
							<FormTextField
								title="IP Range"
								placeholder="10.0.0.128/25"
								text={model.ipRange}
								onChangeText={model.setIPRange}
								autocapitalization="never"
								autocorrectionDisabled
								helper="Optional sub-range carved from the subnet."
							/>
						</Section>
						{model.footer ? <Section footer={<Text>{model.footer}</Text>}>{null}</Section> : null}
					</Form>
					<Toolbar.Content>
						<ToolbarItem placement="cancellationAction">
							<Button label="Cancel" onPress={model.cancel} modifiers={toolbarSymbol} />
						</ToolbarItem>
						<ToolbarItem placement="confirmationAction">
							<Button
								label="Create"
								onPress={model.create}
								modifiers={[disabled(!model.canCreate), ...toolbarSymbol]}
							/>
						</ToolbarItem>
					</Toolbar.Content>
				</Toolbar>
			</NavigationStack>
		</Host>
	);
}

export function ConnectNetworkContainerScreen() {
	const {
		id = '',
		envID = '0',
		name = '',
		token
	} = useLocalSearchParams<{ id?: string; envID?: string; name?: string; token?: string }>();
	const model = useConnectNetworkContainer({ environmentID: envID, networkID: id, token });
	const accent = useAccentColor();
	const toolbarSymbol = useAppAccentToolbarSymbol();
	return (
		<>
			<Stack.Screen options={{ gestureEnabled: !model.isSubmitting }} />
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle(`Connect to ${name}`),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							<Section title="Container">
								{model.isLoading && model.containers.length === 0 ? (
									<VStack modifiers={[frame({ maxWidth: Infinity })]}>
										<ArcaneLoadingViewSwiftUI />
									</VStack>
								) : model.candidates.length === 0 ? (
									<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
										No other containers available.
									</Text>
								) : (
									<List.ForEach
										data={model.candidates}
										keyExtractor={stableItemKey}
										estimatedItemSize={52}
									>
										{({ item: container }) => (
											<Button
												onPress={() => model.setSelectedID(container.id)}
												modifiers={[buttonStyle('plain')]}
											>
												<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
													<StatusIcon
														status={container.status}
														isLive={containerIsRunning(container)}
													/>
													<VStack alignment="leading" spacing={2}>
														<Text
															modifiers={[
																foregroundStyle({ type: 'hierarchical', style: 'primary' })
															]}
														>
															{containerDisplayName(container)}
														</Text>
														<Text
															modifiers={[
																font({ textStyle: 'caption' }),
																foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
																lineLimit(1)
															]}
														>
															{container.image}
														</Text>
													</VStack>
													<Spacer minLength={0} />
													{model.selectedID === container.id ? (
														<Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} />
													) : null}
												</HStack>
											</Button>
										)}
									</List.ForEach>
								)}
							</Section>
							<Section header={<Text>Options</Text>}>
								<FormTextField
									title="Aliases"
									placeholder="web, api"
									text={model.aliases}
									onChangeText={model.setAliases}
									autocapitalization="never"
									autocorrectionDisabled
									helper="Comma-separated DNS names on this network."
								/>
								<FormTextField
									title="IPv4 Address"
									placeholder="Automatic"
									text={model.ipv4}
									onChangeText={model.setIPv4}
									keyboardType="numbers-and-punctuation"
									autocapitalization="never"
									autocorrectionDisabled
								/>
							</Section>
							{model.errorMessage ? (
								<Section>
									<Label
										title={model.errorMessage}
										systemImage="exclamationmark.triangle.fill"
										modifiers={[foregroundStyle(systemColors.red), font({ textStyle: 'callout' })]}
									/>
								</Section>
							) : null}
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="topBarLeading">
								<Button
									label="Cancel"
									onPress={model.cancel}
									modifiers={[disabled(model.isSubmitting), ...toolbarSymbol]}
								/>
							</ToolbarItem>
							<ToolbarItem placement="topBarTrailing">
								<Button
									label="Connect"
									onPress={model.connect}
									modifiers={[disabled(!model.canConnect), ...toolbarSymbol]}
								/>
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
		</>
	);
}
