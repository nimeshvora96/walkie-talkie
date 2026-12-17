import WalkieManager from "@/components/WalkieManager";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialData = readStore();
  return <WalkieManager initialData={initialData} />;
}
