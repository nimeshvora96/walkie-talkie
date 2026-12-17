import WalkieManager from "@/components/WalkieManager";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await readStore();
  return <WalkieManager initialData={initialData} />;
}
