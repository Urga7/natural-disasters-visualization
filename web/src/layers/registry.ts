import { cyclones } from './cyclones';
import { earthquakes } from './earthquakes';
import type { LayerDefinition } from './types';

export const layerDefinitions: readonly LayerDefinition[] = [earthquakes, cyclones];
