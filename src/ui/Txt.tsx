import React from 'react';
import { Text, TextProps, StyleProp, TextStyle } from 'react-native';
import { color as C, type, TypeVariant } from './theme';

interface Props extends TextProps {
  v?: TypeVariant;
  c?: string;
  center?: boolean;
  num?: boolean; // tabular figures for amounts that line up
  style?: StyleProp<TextStyle>;
}

export function Txt({ v = 'body', c = C.ink, center, num, style, ...rest }: Props) {
  return (
    <Text
      {...rest}
      style={[type[v], { color: c }, center && { textAlign: 'center' }, num && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
