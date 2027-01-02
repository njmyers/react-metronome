/** Disabled until it gets something to do. */
export const TapButton = ({ onTap }: { onTap?: () => void }) => (
  <button type="button" className="button" disabled={!onTap} onClick={onTap}>
    Tap
  </button>
);
