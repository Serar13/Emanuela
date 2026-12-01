import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useApp } from '../context/AppContext';
import { campaignTheme } from '../services/seasonalCampaign';
import { SeasonalOverlay, SeasonalSplashArt } from '../components/SeasonalEffects';

const BRAND = {
  cream: '#FFF8F2',
  cocoa: '#28191D',
  pink: '#E7357F',
  gold: '#F7C878',
  blush: '#F9D8E4'
};

const SPLASH_COPY = {
  ro: {
    eyebrow: 'LABORATOR DE PRĂJITURI',
    tagline: 'Bunătate pregătită cu grijă.'
  },
  en: {
    eyebrow: 'ARTISAN DESSERT LAB',
    tagline: 'Goodness, carefully prepared.'
  },
  hu: {
    eyebrow: 'KÉZMŰVES CUKRÁSZMŰHELY',
    tagline: 'Gondosan készített finomságok.'
  }
};

export default function SplashScreen() {
  const { language, setSplashDone, seasonalCampaign } = useApp();
  const season = campaignTheme(seasonalCampaign);
  const entrance = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const copy = SPLASH_COPY[language] || SPLASH_COPY.ro;

  useEffect(() => {
    let mounted = true;
    let animation;
    let safetyTimer;

    const finish = () => {
      clearTimeout(safetyTimer);
      if (mounted) setSplashDone(true);
    };

    safetyTimer = setTimeout(finish, 3000);

    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!mounted) return;

      if (reduceMotion) {
        const timer = setTimeout(finish, 450);
        animation = { stop: () => clearTimeout(timer) };
        return;
      }

      animation = Animated.sequence([
        Animated.parallel([
          Animated.timing(entrance, {
            toValue: 1,
            duration: 720,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(progress, {
            toValue: 1,
            duration: 1250,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true
          })
        ]),
        Animated.delay(260),
        Animated.timing(exit, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true
        })
      ]);

      animation.start(({ finished }) => {
        if (finished) finish();
      });
    }).catch(finish);

    return () => {
      mounted = false;
      clearTimeout(safetyTimer);
      animation?.stop();
    };
  }, [entrance, exit, progress, setSplashDone]);

  const logoStyle = {
    opacity: entrance,
    transform: [
      { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
      { scale: entrance.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.84, 1.035, 1] }) }
    ]
  };

  const detailStyle = {
    opacity: entrance.interpolate({ inputRange: [0.38, 1], outputRange: [0, 1] }),
    transform: [
      { translateY: entrance.interpolate({ inputRange: [0.38, 1], outputRange: [10, 0] }) }
    ]
  };

  return (
    <Animated.View style={[styles.container, season && { backgroundColor: season.splashBg }, { opacity: exit }]}>
      <StatusBar barStyle="dark-content" backgroundColor={BRAND.cream} />

      {season ? <SeasonalSplashArt theme={season} /> : null}
      {season ? <SeasonalOverlay theme={season} count={season.effect === 'snow' ? 34 : 14} style={{ zIndex: 0, elevation: 0 }} /> : null}

      <View pointerEvents="none" style={styles.decorations}>
        <View style={[styles.blurShape, styles.blurShapeTop]} />
        <View style={[styles.blurShape, styles.blurShapeBottom]} />
        <View style={[styles.pastryDot, styles.dotOne]} />
        <View style={[styles.pastryDot, styles.dotTwo]} />
        <View style={[styles.pastryDot, styles.dotThree]} />
        <View style={[styles.pastryDot, styles.dotFour]} />
      </View>

      <View style={styles.content}>
        <Animated.View style={[styles.logoHalo, logoStyle]}>
          <View style={styles.haloRing} />
          <Image
            source={require('../assets/logo-emanuela.webp')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Laborator Emanuela"
          />
        </Animated.View>

        <Animated.View style={[styles.copy, detailStyle]}>
          <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
          <Text style={styles.tagline}>{copy.tagline}</Text>
          {season ? (
            <Text style={[styles.seasonLine, { color: season.accent === '#F2BF78' ? '#7B5BB5' : season.bannerBg }]}>
              {season.emoji} {season.splashLine}
            </Text>
          ) : null}
        </Animated.View>
      </View>

      <Animated.View style={[styles.footer, detailStyle]}>
        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              { transform: [{ scaleX: progress }] }
            ]}
          />
        </View>
        <Text style={styles.footerText}>TÂRGU MUREȘ · CÂMPIA TURZII</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.cream,
    overflow: 'hidden'
  },
  decorations: {
    ...StyleSheet.absoluteFillObject
  },
  blurShape: {
    position: 'absolute',
    width: 270,
    height: 270,
    borderRadius: 135,
    backgroundColor: BRAND.blush,
    opacity: 0.48
  },
  blurShapeTop: {
    top: -145,
    right: -105
  },
  blurShapeBottom: {
    bottom: -180,
    left: -95,
    backgroundColor: BRAND.gold,
    opacity: 0.2
  },
  pastryDot: {
    position: 'absolute',
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(231, 53, 127, 0.22)',
    backgroundColor: 'rgba(255, 255, 255, 0.72)'
  },
  dotOne: {
    width: 20,
    height: 20,
    top: '20%',
    left: '12%'
  },
  dotTwo: {
    width: 11,
    height: 11,
    top: '28%',
    right: '13%',
    backgroundColor: BRAND.gold,
    borderWidth: 0
  },
  dotThree: {
    width: 28,
    height: 28,
    bottom: '23%',
    right: '9%'
  },
  dotFour: {
    width: 9,
    height: 9,
    bottom: '31%',
    left: '17%',
    backgroundColor: BRAND.pink,
    borderWidth: 0,
    opacity: 0.65
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 42
  },
  logoHalo: {
    width: 258,
    height: 190,
    alignItems: 'center',
    justifyContent: 'center'
  },
  haloRing: {
    position: 'absolute',
    width: 164,
    height: 164,
    borderRadius: 82,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(247, 200, 120, 0.62)',
    shadowColor: BRAND.pink,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.11,
    shadowRadius: 25,
    elevation: 6
  },
  logo: {
    width: 250,
    height: 146
  },
  copy: {
    alignItems: 'center',
    marginTop: 24
  },
  eyebrow: {
    color: BRAND.pink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2.7
  },
  seasonLine: {
    marginTop: 14,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center'
  },
  tagline: {
    color: BRAND.cocoa,
    fontSize: 19,
    lineHeight: 27,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center'
  },
  footer: {
    alignItems: 'center',
    paddingHorizontal: 48,
    paddingBottom: 44
  },
  progressTrack: {
    width: 86,
    height: 3,
    borderRadius: 99,
    backgroundColor: 'rgba(40, 25, 29, 0.09)',
    overflow: 'hidden'
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 99,
    backgroundColor: BRAND.pink
  },
  footerText: {
    color: 'rgba(40, 25, 29, 0.48)',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginTop: 16
  }
});
