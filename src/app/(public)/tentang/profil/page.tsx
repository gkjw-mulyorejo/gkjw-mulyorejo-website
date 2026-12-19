import { StaticCmsPage } from "@/components/public/static-cms-page";

export const metadata = {
  title: "Profil Jemaat",
  description: "Profil GKJW Jemaat Mulyorejo.",
};

export default function ProfilPage() {
  return (
    <StaticCmsPage
      slug="profil-jemaat"
      title="Profil Jemaat"
      description="Profil GKJW Jemaat Mulyorejo."
    />
  );
}
