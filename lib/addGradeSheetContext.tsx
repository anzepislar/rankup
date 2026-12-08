import { createContext, ReactNode, useContext, useState } from 'react';

interface AddGradeSheetContextValue {
  visible: boolean;
  open: () => void;
  close: () => void;
  refreshKey: number;
  notifySaved: () => void;
}

const AddGradeSheetContext = createContext<AddGradeSheetContextValue | null>(null);

export function AddGradeSheetProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <AddGradeSheetContext.Provider
      value={{
        visible,
        open: () => setVisible(true),
        close: () => setVisible(false),
        refreshKey,
        notifySaved: () => setRefreshKey((key) => key + 1),
      }}
    >
      {children}
    </AddGradeSheetContext.Provider>
  );
}

export function useAddGradeSheet() {
  const context = useContext(AddGradeSheetContext);

  if (!context) {
    throw new Error('useAddGradeSheet must be used within an AddGradeSheetProvider');
  }

  return context;
}
