"use client";

import { createContext, useContext, useState } from "react";
import { BottomNav } from "@/components/BottomNav";
import { SideNavDrawer } from "@/components/SideNavDrawer";

const SideNavContext = createContext({
  openDrawer: () => {},
  closeDrawer: () => {},
  hasDrawer: false,
});

export function useSideNav() {
  return useContext(SideNavContext);
}

/**
 * MobileShell
 * Centers the mobile app cleanly (max-width 430px) with safe-area padding,
 * zero horizontal overflow, floating pill BottomNav, and slide-out SideNavDrawer.
 */
export function MobileShell({
  children,
  showNav = false,
  unreadCount = 0,
  className = "",
  contentClassName = "",
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <SideNavContext.Provider
      value={{
        openDrawer: () => setDrawerOpen(true),
        closeDrawer: () => setDrawerOpen(false),
        hasDrawer: showNav,
      }}
    >
      <div className="min-h-dvh w-full bg-canvas sm:flex sm:justify-center sm:bg-frame-backdrop">
        <div
          className={`relative flex min-h-dvh w-full max-w-107.5 flex-col overflow-x-hidden bg-canvas text-ink sm:border-x sm:border-border-subtle sm:shadow-float ${className}`}
        >
          <main className={`flex-1 ${showNav ? "pb-32" : "safe-bottom"} ${contentClassName}`}>
            {children}
          </main>

          {showNav && <BottomNav />}
          <SideNavDrawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            unreadCount={unreadCount}
          />
        </div>
      </div>
    </SideNavContext.Provider>
  );
}
