import { useEffect, useState } from 'react';
import { Redirect, Tabs } from 'expo-router';

import { supabase } from '../../lib/supabase';

import { TabBar } from '../../components/TabBar';
import { AddGradeSheet } from '../../components/AddGradeSheet';
import { GradeShareCardProps, GradeShareModal } from '../../components/GradeShareCard';
import { RankUpCelebration, RankUpCelebrationProps } from '../../components/RankUpCelebration';
import { useAddGradeSheet } from '../../lib/addGradeSheetContext';

type RankUpData = Omit<RankUpCelebrationProps, 'onClose'>;

export default function TabsLayout() {
  const { visible, close, notifySaved } = useAddGradeSheet();
  const [shareData, setShareData] = useState<GradeShareCardProps | null>(null);
  const [rankUpData, setRankUpData] = useState<RankUpData | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  // Opening a tab URL directly (e.g. /home) without a session goes to the welcome screen.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  if (signedIn === null) {
    return null;
  }

  if (!signedIn) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
        <Tabs.Screen name="home" options={{ title: 'Home' }} />
        <Tabs.Screen name="grades" options={{ title: 'Grades' }} />
        <Tabs.Screen name="ranks" options={{ title: 'Ranks' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>

      <AddGradeSheet
        visible={visible}
        onClose={close}
        onSaved={(data, rankUp) => {
          notifySaved();
          setTimeout(() => {
            if (rankUp) {
              setRankUpData(rankUp);
            } else {
              setShareData(data);
            }
          }, 350);
        }}
      />

      {rankUpData ? (
        <RankUpCelebration {...rankUpData} onClose={() => setRankUpData(null)} />
      ) : shareData ? (
        <GradeShareModal visible onClose={() => setShareData(null)} {...shareData} />
      ) : null}
    </>
  );
}
