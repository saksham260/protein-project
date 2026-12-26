import { ScoopLoader } from "@/components/ui/ScoopLoader";

/** Shown while any page loads (route-level Suspense fallback for the whole app). */
export default function Loading() {
  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 min-h-[60vh] flex items-center justify-center">
      <ScoopLoader />
    </div>
  );
}
