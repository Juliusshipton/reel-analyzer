import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { analyzeVideos } from "@/lib/analytics/engagementAlg";

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get("q")?.trim();

    if (!query) {
        return NextResponse.json(
            { error: "Search query required" },
            { status: 400 }
        );
    }

    try {
        const supabase = await createClient();

        // Verify authentication
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        // Retrieve videos from the database
        const { data, error } = await supabase
            .from("automated_search_results")
            .select(`
                video_id,
                title,
                channel,
                thumbnail,
                views,
                likes,
                comments,
                published_at,
                stored_at
            `)
            .eq("search_query", query)
            .not("published_at", "is", null)
            .order("stored_at", { ascending: false });

        if (error) {
            throw new Error(error.message);
        }

        // Remove duplicate videos
        const uniqueVideos = Array.from(
            new Map(
                [...data].reverse().map(video => [
                    video.video_id,
                    video
                ])
            ).values()
        );

        // Prepare videos for the engagement algorithm
        const videos = uniqueVideos.map(video => ({
            id: video.video_id,
            title: video.title,
            channel: video.channel,
            thumbnail: video.thumbnail,
            views: Number(video.views),
            likes: Number(video.likes),
            comments: Number(video.comments),
            publishedOn: new Date(video.published_at)
        }));

        // Run the engagement and ranking algorithm
        const rankedVideos = analyzeVideos(videos);

        return NextResponse.json({
            query,
            totalRetrieved: data.length,
            totalUnique: uniqueVideos.length,
            totalRanked: rankedVideos.length,
            videos: rankedVideos
        });

    } catch (error) {
        console.error("Trending API error:", error);

        return NextResponse.json(
            { error: "Failed to analyze trending videos" },
            { status: 500 }
        );
    }
}