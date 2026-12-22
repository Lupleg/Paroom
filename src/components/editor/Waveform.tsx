export function Waveform({ peaks }: { peaks: number[] }) {
  if (peaks.length === 0) {
    return <div className="h-full w-full bg-foreground/10" />;
  }
  return (
    <svg className="h-full w-full" viewBox={`0 0 ${peaks.length} 32`} preserveAspectRatio="none">
      {peaks.map((peak, index) => {
        const height = Math.max(1, peak * 28);
        return (
          <rect
            key={index}
            x={index}
            y={(32 - height) / 2}
            width={0.8}
            height={height}
            fill="currentColor"
            opacity={0.7}
          />
        );
      })}
    </svg>
  );
}
