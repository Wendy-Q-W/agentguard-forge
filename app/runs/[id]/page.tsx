import { EvidenceReader } from "@/components/reports/evidence-reader";

export const metadata = { title: "Event trace" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EvidenceReader key={id} kind="runs" id={id} />;
}
