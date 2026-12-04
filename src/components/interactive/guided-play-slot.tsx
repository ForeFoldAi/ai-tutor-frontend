import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type GuidedPlaySlotApi = {
  setHeaderControl: (node: ReactNode | null) => void;
};

const GuidedPlaySlotContext = createContext<GuidedPlaySlotApi | null>(null);

/** Dock header hosts the Play control so it isn’t buried mid-scroll. */
export function GuidedPlaySlotProvider({
  children,
  onHeaderControl,
}: {
  children: ReactNode;
  onHeaderControl: (node: ReactNode | null) => void;
}) {
  const setHeaderControl = useCallback(
    (node: ReactNode | null) => {
      onHeaderControl(node);
    },
    [onHeaderControl],
  );
  const api = useMemo(() => ({ setHeaderControl }), [setHeaderControl]);
  return <GuidedPlaySlotContext.Provider value={api}>{children}</GuidedPlaySlotContext.Provider>;
}

export function useGuidedPlayHeaderSlot() {
  return useContext(GuidedPlaySlotContext);
}

/** Renders into the dock header while mounted; clears on unmount. */
export function useRegisterGuidedPlayHeader(control: ReactNode | null, deps: unknown[]) {
  const slot = useGuidedPlayHeaderSlot();
  // Update without clearing first — cleanup→null→set was flashing Play every frame.
  useEffect(() => {
    if (!slot) return;
    slot.setHeaderControl(control);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller passes explicit deps
  }, [slot, ...deps]);
  useEffect(() => {
    if (!slot) return;
    return () => slot.setHeaderControl(null);
  }, [slot]);
}

export function useGuidedPlayHeaderState() {
  const [headerControl, setHeaderControl] = useState<ReactNode | null>(null);
  return { headerControl, setHeaderControl };
}
