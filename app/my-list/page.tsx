import { MyListClient } from "./MyListClient";
export const metadata = { title: "Moja lista" };
export default function MyListPage() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-[calc(env(safe-area-inset-top)+5rem)] md:px-10 md:pt-28">
      <h1 className="mb-6 text-3xl font-black tracking-tight md:text-5xl">Moja lista</h1>
      <MyListClient />
    </div>
  );
}
