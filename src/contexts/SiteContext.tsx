import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../services/api";
import { appConfig } from "../services/config";
import type { Cafe, CafeSummary, MenuCategory } from "../types";

export type SiteState = {
  cafe: Cafe | null;
  cafes: CafeSummary[];
  selectedCafeSlug: string;
  selectCafe: (slug: string) => void;
  discoveryLoading: boolean;
  discoveryError: string | null;
  publicCafeDiscovery: boolean;
  requiresCafeSelection: boolean;
  categories: MenuCategory[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export const SiteContext = createContext<SiteState | null>(null);

export function useSite(): SiteState {
  const context = useContext(SiteContext);
  if (!context) throw new Error("useSite must be used inside SiteProvider");
  return context;
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const slugMatch = location.pathname.match(/^\/order\/([^/]+)/);
  const routeCafeSlug = slugMatch ? decodeURIComponent(slugMatch[1]) : "";
  const [cafes, setCafes] = useState<CafeSummary[]>([]);
  const [selectedCafeSlug, setSelectedCafeSlug] = useState("");
  const shouldDiscoverCafes =
    !routeCafeSlug &&
    (!appConfig.defaultCafeSlug || location.pathname === "/staff/signup");
  const slug = routeCafeSlug || appConfig.defaultCafeSlug || selectedCafeSlug;
  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(shouldDiscoverCafes);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    if (!shouldDiscoverCafes) {
      setDiscoveryLoading(false);
      setDiscoveryError(null);
      setCafes([]);
      return () => { active = false; };
    }

    setDiscoveryLoading(true);
    setDiscoveryError(null);
    void api.getPublicCafes()
      .then((result) => {
        if (!active) return;
        const activeCafes = result.filter((entry) => entry.isActive);
        setCafes(activeCafes);
        setSelectedCafeSlug((current) => {
          if (current && activeCafes.some((entry) => entry.slug === current)) return current;
          return activeCafes.length === 1 ? activeCafes[0].slug : "";
        });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setCafes([]);
        setDiscoveryError(cause instanceof Error ? cause.message : "Could not discover available cafes.");
      })
      .finally(() => {
        if (active) setDiscoveryLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, shouldDiscoverCafes]);

  useEffect(() => {
    let active = true;
    if (!slug) {
      setCafe(null);
      setCategories([]);
      setLoading(false);
      setError(null);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError(null);
    Promise.all([api.getCafe(slug), api.getMenu(slug)])
      .then(([nextCafe, menu]) => {
        if (!active) return;
        setCafe(nextCafe);
        setCategories(menu.categories);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setCafe(null);
        setCategories([]);
        setError(
          cause instanceof Error
            ? cause.message
            : "The cafe menu could not be loaded.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, refreshKey]);

  const value = useMemo(
    () => ({
      cafe,
      cafes,
      selectedCafeSlug,
      selectCafe: setSelectedCafeSlug,
      discoveryLoading,
      discoveryError,
      publicCafeDiscovery: shouldDiscoverCafes,
      requiresCafeSelection:
        shouldDiscoverCafes && cafes.length > 1 && !selectedCafeSlug,
      categories,
      loading,
      error,
      reload,
    }),
    [
      cafe,
      cafes,
      selectedCafeSlug,
      discoveryLoading,
      discoveryError,
      shouldDiscoverCafes,
      categories,
      loading,
      error,
      reload,
    ],
  );
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}
