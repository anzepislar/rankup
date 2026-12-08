import { createContext, ReactNode, useContext, useState } from 'react';

interface NotificationsSheetContextValue {
  visible: boolean;
  unseenCount: number;
  open: () => void;
  close: () => void;
  incrementUnseen: () => void;
}

const NotificationsSheetContext = createContext<NotificationsSheetContextValue | null>(null);

export function NotificationsSheetProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [unseenCount, setUnseenCount] = useState(0);

  return (
    <NotificationsSheetContext.Provider
      value={{
        visible,
        unseenCount,
        open: () => {
          setUnseenCount(0);
          setVisible(true);
        },
        close: () => setVisible(false),
        incrementUnseen: () => setUnseenCount((count) => count + 1),
      }}
    >
      {children}
    </NotificationsSheetContext.Provider>
  );
}

export function useNotificationsSheet() {
  const context = useContext(NotificationsSheetContext);

  if (!context) {
    throw new Error('useNotificationsSheet must be used within a NotificationsSheetProvider');
  }

  return context;
}
