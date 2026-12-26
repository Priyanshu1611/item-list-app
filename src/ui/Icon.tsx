import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { color as C } from './theme';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, c = C.ink }: { name: IconName; size?: number; c?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={c} accessibilityElementsHidden importantForAccessibility="no" />;
}
