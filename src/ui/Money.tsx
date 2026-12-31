import React from 'react';
import { TextProps } from 'react-native';
import { Txt } from './Txt';
import { TypeVariant, color as C } from './theme';
import { rupees } from '../lib/format';

export function Money({ value, v = 'bodyStrong', c = C.ink, paise, ...rest }: { value: number; v?: TypeVariant; c?: string; paise?: 'auto' | 'always' } & TextProps) {
  return <Txt v={v} c={c} num {...rest}>{rupees(value, { paise })}</Txt>;
}
