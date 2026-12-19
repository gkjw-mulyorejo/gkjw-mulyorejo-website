import { StaticCmsPage } from "@/components/public/static-cms-page";

export const metadata = {
  title: "Visi & Misi",
  description: "Visi dan misi GKJW Jemaat Mulyorejo.",
};

export default function VisiMisiPage() {
  return (
    <StaticCmsPage
      slug="visi-misi"
      title="Visi & Misi"
      description="Visi dan misi GKJW Jemaat Mulyorejo."
    />
  );
}
