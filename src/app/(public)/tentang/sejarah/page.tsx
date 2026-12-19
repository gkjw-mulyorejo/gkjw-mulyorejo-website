import { StaticCmsPage } from "@/components/public/static-cms-page";

export const metadata = {
  title: "Sejarah",
  description: "Sejarah GKJW Jemaat Mulyorejo.",
};

export default function SejarahPage() {
  return (
    <StaticCmsPage
      slug="sejarah-jemaat"
      title="Sejarah"
      description="Sejarah GKJW Jemaat Mulyorejo."
    />
  );
}
