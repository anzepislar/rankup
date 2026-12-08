import { useState } from 'react';
import { Tabs } from 'expo-router';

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
