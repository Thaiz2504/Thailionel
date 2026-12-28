// Adapted from ThreeUI ModernToggle. See docs/THREEUI-LICENSE.txt.
// The enclosing button or checkbox owns semantics and keyboard interaction.
export default function ToggleMark({ checked }: { checked: boolean }) {
  return (
    <span className="modern-toggle" data-on={checked} aria-hidden="true">
      <span className="modern-toggle__track" />
      <span className="modern-toggle__thumb">
        <svg viewBox="0 0 24 24" data-mark="check">
          <path d="M5 12.8 9.6 17.4 19 8" />
        </svg>
        <svg viewBox="0 0 24 24" data-mark="dash">
          <path d="M6.5 12h11" />
        </svg>
      </span>
    </span>
  );
}
