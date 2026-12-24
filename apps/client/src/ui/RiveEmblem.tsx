// Rive-ready animated HUD crest/emblem component using @rive-app/react-canvas
// with a zero-splash vector fantasy emblem fallback until production .riv files are dropped in.
import { useRive } from '@rive-app/react-canvas';

interface RiveEmblemProps {
  src?: string;
  label: string;
  accentHex?: string;
}

function LiveRiveCanvas({ src }: { src: string }) {
  const { RiveComponent } = useRive({ src, autoplay: true });
  return <RiveComponent className="h-9 w-9" />;
}

export function RiveEmblem({ src, label, accentHex = '#f2c357' }: RiveEmblemProps) {
  return (
    <div
      className="relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-400/80 bg-slate-950/90 shadow-[0_0_16px_rgba(245,196,81,0.35)]"
      title={label}
    >
      {src ? (
        <LiveRiveCanvas src={src} />
      ) : (
        <svg viewBox="0 0 40 40" className="h-7 w-7 animate-[spin_18s_linear_infinite]">
          <polygon
            points="20,3 24,14 36,14 26,21 30,33 20,25 10,33 14,21 4,14 16,14"
            fill={accentHex}
            stroke="#120f1c"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="19" r="4.5" fill="#fff7d6" stroke="#120f1c" strokeWidth="1.8" />
        </svg>
      )}
    </div>
  );
}
