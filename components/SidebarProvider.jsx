"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { signOut, useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";

const SidebarContext = createContext(null);

export function useSidebar() {
  const context = useContext(SidebarContext);

  if (!context) {
    throw new Error("useSidebar must be used within SidebarProvider");
  }

  return context;
}

export default function SidebarProvider({ activePath, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const closeMobileSidebar = useCallback(() => {
    setIsMobileOpen(false);
  }, []);

  const toggleMobileSidebar = useCallback(() => {
    setIsMobileOpen((isOpen) => !isOpen);
  }, []);

  const toggleSearch = useCallback(() => {
    setIsSearchOpen((isOpen) => !isOpen);
  }, []);

  useEffect(() => {
    function handleAppBack(event) {
      if (isMobileOpen || isSearchOpen) {
        event.preventDefault();
        setIsMobileOpen(false);
        setIsSearchOpen(false);
      }
    }

    window.addEventListener("maxpay:back", handleAppBack);
    return () => window.removeEventListener("maxpay:back", handleAppBack);
  }, [isMobileOpen, isSearchOpen]);

  const goBack = useCallback(() => {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.replace(
      pathname === "/users-collections" ? "/" : "/users-collections",
    );
  }, [pathname, router]);

  return (
    <SidebarContext.Provider
      value={{
        activePath,
        isMobileOpen,
        isSearchOpen,
        closeMobileSidebar,
        toggleMobileSidebar,
        toggleSearch,
      }}
    >
      <div className="flex min-h-screen">
        <Sidebar />
        {isMobileOpen && (
          <button
            aria-label="Close navigation menu"
            className="fixed inset-0 z-[15] bg-slate-900/40 md:hidden"
            onClick={toggleMobileSidebar}
            type="button"
          />
        )}
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-10 flex h-[60px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-[26px]">
            <div className="flex items-center gap-1">
              <button
                aria-label="Go back"
                className="grid size-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                onClick={goBack}
                type="button"
              >
                <BackIcon />
              </button>
              <button
                aria-label={isMobileOpen ? "Close navigation menu" : "Open navigation menu"}
                className="grid size-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:hidden"
                onClick={toggleMobileSidebar}
                type="button"
              >
                <MenuIcon />
              </button>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {isSearchOpen && (
                <input
                  aria-label="Search"
                  autoFocus
                  className="h-9 w-[min(260px,42vw)] rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                  placeholder="Search"
                  type="search"
                />
              )}
              <button
                aria-label={isSearchOpen ? "Close search" : "Open search"}
                className="grid size-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                onClick={toggleSearch}
                type="button"
              >
                <SearchIcon />
              </button>
              <div className="hidden border-l border-slate-200 pl-3 sm:block">
                <p className="m-0 max-w-36 truncate text-xs font-semibold text-slate-800">
                  {session?.user?.name ?? "MaxPay"}
                </p>
                <p className="m-0 mt-0.5 text-[10px] text-slate-500">
                  {session?.user?.role?.replaceAll("_", " ") ?? ""}
                </p>
              </div>
              <button
                className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                onClick={() => signOut({ callbackUrl: "/sign-in" })}
                type="button"
              >
                Sign out
              </button>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1480px] px-5 py-7 md:px-[38px] md:py-[38px] md:pb-[54px]">
            {children}
          </main>
        </div>
      </div>
    </SidebarContext.Provider>
  );
}

function BackIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
      <path d="M19 12H5m0 0 7-7m-7 7 7 7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
      <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
      <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 16 4.2 4.2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}
