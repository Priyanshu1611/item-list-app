import { useWindowDimensions } from 'react-native';
import { WIDE } from './theme';

export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= WIDE, veryWide: width >= 1280 };
}
