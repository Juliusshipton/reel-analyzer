// Engagement algorithm configuration
const LIKE_WEIGHT = 1;
const COMMENT_WEIGHT = 3;
const ABSOLUTE_MIN_VIEWS = 1000;
const VIEW_THRESHOLD_FACTOR = 0.1;


export interface EngagementInput {
    views: number;
    likes: number;
    comments: number;
}

export interface EngagementResult {
    engagementRate: number;
    weightedEngagementScore: number;
}

/**
 * Calculates the basic and weighted engagement of a video.
 */
export function calculateEngagement(
    video: EngagementInput
): EngagementResult {
    const { views, likes, comments } = video;

    // Prevent division by zero
    if (views <= 0) {
        return {
            engagementRate: 0,
            weightedEngagementScore: 0
        };
    }

    // Basic engagement rate
    const engagementRate =
        ((likes + comments) / views) * 100;

    // Weighted engagement score
    const weightedEngagementScore =
        (
            (likes * LIKE_WEIGHT) +
            (comments * COMMENT_WEIGHT)
        ) / views * 100;

    return {
        engagementRate,
        weightedEngagementScore
    };
}

/**
 * Finds the Median amount views in a given list of videos
 */
export function calculateMedianViews(
    videos: EngagementInput[]
): number {
    if (videos.length === 0) {
        return 0;
    }

    const sortedViews = videos
        .map(video => video.views)
        .sort((a, b) => a - b);

    const middle = Math.floor(sortedViews.length / 2);

    // Even number of videos
    if (sortedViews.length % 2 === 0) {
        return (
            sortedViews[middle - 1] +
            sortedViews[middle]
        ) / 2;
    }

    // Odd number of videos
    return sortedViews[middle];
}

/**
 * Filters a list of videos to discard any videos with a relative low view count
 */
export function filterEligibleVideos<T extends EngagementInput>(
    videos: T[]
): T[] {
    const medianViews = calculateMedianViews(videos);

    const minViews = Math.max(
        ABSOLUTE_MIN_VIEWS,
        medianViews * VIEW_THRESHOLD_FACTOR
    );

    return videos.filter(
        video => video.views >= minViews
    );
}

/**
 * Main function that pieces all the other functions together.
 * This takes a list of videos then filters out the videos with
 * too low of view count to then calculate the engagement rate.
 */
export function analyzeVideos<T extends EngagementInput>(
    videos: T[]
) {
    const eligibleVideos = filterEligibleVideos(videos);

    return eligibleVideos
        .map(video => ({
            ...video,
            ...calculateEngagement(video)
        }));
}