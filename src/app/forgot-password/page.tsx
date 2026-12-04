import { ForgotForm } from "@/components/auth/ForgotForm";

export default async function ForgotPage() {

    return (
        <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-16 dark:bg-black">
            <ForgotForm />
        </main>
    );
}