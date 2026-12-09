import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, RefreshControlProps, StyleSheet, View } from 'react-native';

import { colors } from '../constants/colors';

// react-native-web's RefreshControl renders nothing, and the page itself can't scroll (public/index.html),
// so the browser's own pull-to-refresh is off too. This adds the gesture back for touch screens.
// ScrollView/FlatList on web pass themselves in as `children` (react-native-web clones refreshControl around them).

const TRIGGER = 70; // pull distance (after resistance) that starts a refresh
const HOLD = 56; // where the list rests while refreshing
const MAX = 120;
const RESISTANCE = 0.5;

export function RefreshControl({ refreshing, onRefresh, tintColor, style, children }: RefreshControlProps) {
  // On web a View's ref is its DOM element.
  const wrapperRef = useRef<HTMLDivElement>(null);
  const pull = useRef(new Animated.Value(0)).current;
  const onRefreshRef = useRef(onRefresh);
  const refreshingRef = useRef(refreshing);
  onRefreshRef.current = onRefresh;
  refreshingRef.current = refreshing;

  useEffect(() => {
    Animated.spring(pull, { toValue: refreshing ? HOLD : 0, useNativeDriver: false, bounciness: 4 }).start();
  }, [refreshing, pull]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const scroller = wrapper?.firstElementChild as HTMLElement | null;
    if (!wrapper || !scroller) {
      return;
    }

    let startY = 0;
    let lastY = 0;
    let distance = 0;
    let pulling = false;

    function onTouchStart(event: TouchEvent) {
      lastY = event.touches[0].clientY;
      pulling = false;
    }

    function onTouchMove(event: TouchEvent) {
      const y = event.touches[0].clientY;

      if (!pulling && !refreshingRef.current && scroller!.scrollTop <= 0 && y > lastY) {
        pulling = true;
        startY = y;
      }
      lastY = y;

      if (!pulling) {
        return;
      }

      distance = Math.min(MAX, Math.max(0, (y - startY) * RESISTANCE));
      if (distance > 0) {
        event.preventDefault(); // stop iOS rubber-banding the list while we pull it
      }
      pull.setValue(distance);
    }

    function onTouchEnd() {
      if (!pulling) {
        return;
      }
      pulling = false;

      if (distance >= TRIGGER) {
        Animated.spring(pull, { toValue: HOLD, useNativeDriver: false, bounciness: 4 }).start();
        onRefreshRef.current?.();
      } else {
        Animated.spring(pull, { toValue: 0, useNativeDriver: false, bounciness: 4 }).start();
      }
      distance = 0;
    }

    wrapper.addEventListener('touchstart', onTouchStart, { passive: true });
    wrapper.addEventListener('touchmove', onTouchMove, { passive: false });
    wrapper.addEventListener('touchend', onTouchEnd);
    wrapper.addEventListener('touchcancel', onTouchEnd);

    return () => {
      wrapper.removeEventListener('touchstart', onTouchStart);
      wrapper.removeEventListener('touchmove', onTouchMove);
      wrapper.removeEventListener('touchend', onTouchEnd);
      wrapper.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [pull]);

  const indicatorStyle = {
    opacity: pull.interpolate({ inputRange: [0, TRIGGER], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: pull.interpolate({ inputRange: [0, HOLD], outputRange: [-HOLD / 2, HOLD / 2 - 18] }) },
      { rotate: pull.interpolate({ inputRange: [0, MAX], outputRange: ['0deg', '270deg'] }) },
    ],
  };

  return (
    <View style={[style, styles.container]}>
      <Animated.View style={[styles.indicator, indicatorStyle]} pointerEvents="none">
        <ActivityIndicator color={tintColor ?? colors.primary} animating={!!refreshing} hidesWhenStopped={false} />
      </Animated.View>
      <Animated.View ref={wrapperRef as never} style={[styles.content, { transform: [{ translateY: pull }] }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
});
