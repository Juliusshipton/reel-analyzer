import { ResetForm } from "@/components/auth/ResetForm";

export default async function ResetPage() {

    return (
        <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-16 dark:bg-black">
            <ResetForm />
        </main>
    );
}