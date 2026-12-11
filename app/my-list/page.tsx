import { MyListClient } from "./MyListClient";
export const metadata = { title: "Biblioteka" };
export default function MyListPage() {
  return (
    <div className="pt-[calc(env(safe-area-inset-top)+3.5rem)] md:pt-[calc(env(safe-area-inset-top)+3rem)]">
      <MyListClient />
    </div>
  );
}
