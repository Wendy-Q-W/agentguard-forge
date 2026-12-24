import { EvidenceReader } from "@/components/reports/evidence-reader";

export const metadata = { title: "Policy comparison" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EvidenceReader key={id} kind="compare" id={id} />;
}
