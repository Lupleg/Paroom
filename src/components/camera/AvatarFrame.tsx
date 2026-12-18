import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

export function AvatarFrame({
  children,
  live = false,
  className,
}: {
  children: ReactNode;
  live?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6%] rounded-full shadow-[0_0_0_1px_rgba(255,248,240,0.72),0_0_0_10px_rgba(196,112,86,0.16),0_22px_48px_rgba(32,18,12,0.28)]"
      />
      <div
        className="absolute inset-[9%] rounded-full p-[7px]"
        style={{
          background:
            "conic-gradient(from 210deg, #f6f0e6 0deg, #ead0be 70deg, #c45a4e 140deg, #f4e7d6 210deg, #c8ad93 300deg, #f6f0e6 360deg)",
        }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-full bg-[#14110f] shadow-[inset_0_0_0_1.5px_rgba(255,250,244,0.78)]">
          {children}
        </div>
      </div>
      {live ? (
        <span
          aria-hidden="true"
          className="absolute top-[12%] right-[16%] z-10 size-3 rounded-full bg-record shadow-[0_0_0_3px_rgba(255,255,255,0.92)]"
        />
      ) : null}
    </div>
  );
}
