export const pct = (value: number, max: number) => Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));

export function Bar({ label, value, max, fill, className }: { label: string; value: number; max: number; fill: string; className: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={`relative w-full overflow-hidden rounded border border-black/70 bg-slate-900 ${className}`}
    >
      <div className={`h-full bg-gradient-to-r transition-all duration-150 ${fill}`} style={{ width: `${pct(value, max)}%` }} />
    </div>
  );
}

export function LabeledBar(props: { label: string; value: number; max: number; fill: string }) {
  return (
    <div className="relative">
      <Bar {...props} className="h-4" />
      <span className="absolute inset-0 flex items-center justify-center font-mono text-xs leading-none font-black text-white [text-shadow:0_1px_2px_#000]">
        {props.label} {props.value.toLocaleString()} / {props.max.toLocaleString()}
      </span>
    </div>
  );
}
