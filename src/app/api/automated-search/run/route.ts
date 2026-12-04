import { NextRequest, NextResponse } from "next/server";
import { runEnabledAutomatedSearches } from "@/lib/video/automatedSearch";

export async function POST(request: NextRequest) {
    // Only allow manual testing in development
    if (process.env.NODE_ENV !== "development") {
        return NextResponse.json(
            { error: "Forbidden" },
            { status: 403 }
        );
    }

    try {
        const results = await runEnabledAutomatedSearches(
            request.nextUrl.origin
        );

        return NextResponse.json({ results });

    } catch (error) {
        return NextResponse.json(
            {
                error: error instanceof Error
                    ? error.message
                    : "Automated search failed"
            },
            { status: 500 }
        );
    }
}