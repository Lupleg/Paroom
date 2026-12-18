import { Film, House, Info, Settings } from "lucide-react";

import { Mark } from "@/components/layout/Mark";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore, type Page } from "@/store/ui-store";
import { formatBytes } from "@/utils/format";
import { cn } from "@/utils/cn";

const ITEMS: Array<{ page: Page; label: string; icon: typeof House }> = [
  { page: "home", label: "Home", icon: House },
  { page: "recordings", label: "Recordings", icon: Film },
  { page: "settings", label: "Settings", icon: Settings },
  { page: "about", label: "About", icon: Info },
];

export function Sidebar() {
  const page = useUiStore((state) => state.page);
  const setPage = useUiStore((state) => state.setPage);
  const storageBytes = useLibraryStore((state) => state.dashboard?.storageBytes);

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-2.5 px-5 pt-5">
        <Mark />
        <div>
          <div className="text-sm font-medium tracking-tight">Paroom</div>
          <div className="text-xs text-muted-foreground">Offline</div>
        </div>
      </div>

      <nav className="mt-6 flex flex-1 flex-col gap-1 px-3" aria-label="Primary">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.page;
          return (
            <button
              key={item.page}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setPage(item.page)}
              className={cn(
                "flex h-9 items-center gap-2 rounded-md px-2.5 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                active && "bg-muted font-medium text-foreground",
              )}
            >
              <Icon />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="px-5 pb-5 text-xs text-muted-foreground">
        Library · {storageBytes === undefined ? "—" : formatBytes(storageBytes)}
      </div>
    </aside>
  );
}
