import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';

export type Tab = 'home' | 'bills' | 'khata' | 'items' | 'shop';
export interface Route { name: string; params?: Record<string, any> }

interface Nav {
  tab: Tab;
  stack: Route[];
  route: Route;
  go: (tab: Tab) => void;
  push: (r: Route) => void;
  replace: (r: Route) => void;
  back: () => void;
  canGoBack: boolean;
}

const ROOT: Record<Tab, Route> = {
  home: { name: 'home' }, bills: { name: 'bills' }, khata: { name: 'khata' }, items: { name: 'items' }, shop: { name: 'shop' },
};

const Ctx = createContext<Nav | null>(null);

/**
 * One stack per tab. Android back and the browser back button pop the stack,
 * so going back never jumps out of the app mid-task.
 */
export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>('home');
  const [stacks, setStacks] = useState<Record<Tab, Route[]>>({ home: [ROOT.home], bills: [ROOT.bills], khata: [ROOT.khata], items: [ROOT.items], shop: [ROOT.shop] });
  const stack = stacks[tab];
  const stackRef = useRef(stack); stackRef.current = stack;
  const tabRef = useRef(tab); tabRef.current = tab;
  const fromPop = useRef(false);

  const pop = useCallback(() => {
    setStacks((s) => (s[tabRef.current].length > 1 ? { ...s, [tabRef.current]: s[tabRef.current].slice(0, -1) } : s));
  }, []);

  const push = useCallback((r: Route) => {
    setStacks((s) => ({ ...s, [tabRef.current]: [...s[tabRef.current], r] }));
    if (Platform.OS === 'web') window.history.pushState({ pl: true }, '');
  }, []);

  const back = useCallback(() => {
    if (stackRef.current.length <= 1) return;
    if (Platform.OS === 'web') window.history.back(); // popstate does the pop
    else pop();
  }, [pop]);

  const replace = useCallback((r: Route) => {
    setStacks((s) => ({ ...s, [tabRef.current]: [...s[tabRef.current].slice(0, -1), r] }));
  }, []);

  const go = useCallback((t: Tab) => {
    if (t === tabRef.current) {
      // Tapping the current tab returns to its first screen.
      const depth = stackRef.current.length - 1;
      if (depth > 0 && Platform.OS === 'web') { fromPop.current = true; window.history.go(-depth); }
      setStacks((s) => ({ ...s, [t]: [ROOT[t]] }));
    } else setTab(t);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const onPop = () => { if (fromPop.current) { fromPop.current = false; return; } pop(); };
      window.addEventListener('popstate', onPop);
      return () => window.removeEventListener('popstate', onPop);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stackRef.current.length > 1) { pop(); return true; }
      if (tabRef.current !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [pop]);

  const value = useMemo<Nav>(() => ({ tab, stack, route: stack[stack.length - 1], go, push, replace, back, canGoBack: stack.length > 1 }), [tab, stack, go, push, replace, back]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNav() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useNav outside RouterProvider');
  return v;
}
