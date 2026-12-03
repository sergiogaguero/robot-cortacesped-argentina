import { NotFoundContent } from "@/components/store/not-found-content";

export const metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg">
      <NotFoundContent />
    </main>
  );
}
