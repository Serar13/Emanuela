// Efecte vizuale de sezon, comandate din webadmin (Campanii):
//  - Crăciun: ninsoare;  - Paște: ouă pictate, lalele și pui care plutesc.
// Sunt doar decor: nu prind atingeri, se opresc la „reduce motion”.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

const EGG_COLORS = ['#F9C5D8', '#BFE3F5', '#FFE08A', '#CDEBC5', '#E3CFF5', '#FFD0A8'];
const rand = (a, b) => a + Math.random() * (b - a);

function makeParticles(effect, count) {
  return Array.from({ length: count }, (_, i) => {
    if (effect === 'snow') {
      return { id: i, kind: 'flake', size: rand(3, 8), x: rand(0, 1), dur: rand(9000, 16000), delay: rand(0, 9000), drift: rand(-40, 40), opacity: rand(0.45, 0.95) };
    }
    const kind = ['egg', 'egg', 'egg', 'tulip', 'chick'][i % 5];
    return {
      id: i, kind, size: kind === 'egg' ? rand(16, 26) : rand(18, 24), x: rand(0, 1), dur: rand(11000, 19000),
      delay: rand(0, 11000), drift: rand(-50, 50), opacity: rand(0.8, 1), color: EGG_COLORS[i % EGG_COLORS.length],
      spin: rand(-25, 25),
    };
  });
}

function PaintedEgg({ size, color }) {
  const h = size * 1.3;
  return (
    <View style={{ width: size, height: h, borderRadius: size / 2, backgroundColor: color, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' }}>
      <View style={{ position: 'absolute', top: h * 0.34, left: 0, right: 0, height: size * 0.14, backgroundColor: 'rgba(255,255,255,0.8)' }} />
      <View style={{ position: 'absolute', top: h * 0.56, left: 0, right: 0, height: size * 0.1, backgroundColor: 'rgba(233,45,121,0.35)' }} />
      <View style={{ position: 'absolute', top: h * 0.2, left: size * 0.3, width: size * 0.12, height: size * 0.12, borderRadius: size, backgroundColor: 'rgba(255,255,255,0.9)' }} />
    </View>
  );
}

function Particle({ p, height, width }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(p.delay),
        Animated.timing(t, { toValue: 1, duration: p.dur, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [t, p.delay, p.dur]);

  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-40, height + 40] });
  const translateX = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.drift, p.drift * 0.3] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(p.spin || 0) * 4}deg`] });
  const opacity = t.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, p.opacity, p.opacity, 0] });

  let body;
  if (p.kind === 'flake') {
    body = <View style={{ width: p.size, height: p.size, borderRadius: p.size, backgroundColor: '#fff', shadowColor: '#9bb', shadowOpacity: 0.5, shadowRadius: 3 }} />;
  } else if (p.kind === 'egg') {
    body = <PaintedEgg size={p.size} color={p.color} />;
  } else {
    body = <Text style={{ fontSize: p.size }}>{p.kind === 'tulip' ? '🌷' : '🐣'}</Text>;
  }
  return (
    <Animated.View style={{ position: 'absolute', top: 0, left: p.x * Math.max(0, width - 30), opacity, transform: [{ translateY }, { translateX }, { rotate }] }}>
      {body}
    </Animated.View>
  );
}

function useCalm() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => on && setReduce(Boolean(v))).catch(() => {});
    return () => { on = false; };
  }, []);
  return reduce;
}

/** Strat peste tot ecranul (pointerEvents none). */
export function SeasonalOverlay({ theme, count, style }) {
  const { width, height } = useWindowDimensions();
  const reduce = useCalm();
  const effect = theme?.effect;
  const n = count || (effect === 'snow' ? 26 : 12);
  const particles = useMemo(() => (effect ? makeParticles(effect, n) : []), [effect, n]);
  if (!effect || reduce) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 40, elevation: 40, overflow: 'hidden' }, style]}>
      {particles.map((p) => <Particle key={p.id} p={p} height={height} width={width} />)}
    </View>
  );
}

/** Decor pentru ecranul de pornire: ouă împrăștiate (Paște) sau brazi mici (Crăciun). */
export function SeasonalSplashArt({ theme }) {
  if (!theme) return null;
  if (theme.id === 'paste') {
    const eggs = [
      { top: '13%', left: '9%', size: 30, c: 0, r: '-14deg' }, { top: '22%', right: '10%', size: 36, c: 1, r: '12deg' },
      { top: '68%', left: '14%', size: 34, c: 2, r: '10deg' }, { top: '76%', right: '16%', size: 28, c: 4, r: '-12deg' },
      { top: '46%', right: '5%', size: 22, c: 3, r: '18deg' }, { top: '40%', left: '4%', size: 24, c: 5, r: '-18deg' },
    ];
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {eggs.map((e, i) => (
          <View key={i} style={{ position: 'absolute', top: e.top, left: e.left, right: e.right, transform: [{ rotate: e.r }] }}>
            <PaintedEgg size={e.size} color={EGG_COLORS[e.c]} />
          </View>
        ))}
        <Text style={{ position: 'absolute', top: '30%', left: '18%', fontSize: 26 }}>🌷</Text>
        <Text style={{ position: 'absolute', top: '58%', right: '12%', fontSize: 26 }}>🐣</Text>
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Text style={{ position: 'absolute', top: '14%', left: '10%', fontSize: 28 }}>🎄</Text>
      <Text style={{ position: 'absolute', top: '70%', right: '12%', fontSize: 28 }}>✨</Text>
      <Text style={{ position: 'absolute', top: '24%', right: '9%', fontSize: 22 }}>❄️</Text>
    </View>
  );
}
