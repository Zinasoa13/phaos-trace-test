/** Icône de foyer utilisée pour toutes les fiches (public/images/icons8-foyer-48.png). */
export default function FoyerIcon({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <img
      src="/images/icons8-foyer-48.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className={className ?? 'foyer-icon'}
      draggable={false}
    />
  );
}
